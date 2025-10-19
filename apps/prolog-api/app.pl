/* =========================================
   Simple Auto Recommender API (SWI-Prolog)
   ========================================= */

:- use_module(library(http/http_server)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(http/http_cors)).
:- use_module(library(lists)).
:- use_module(library(pairs)).

:- initialization(main, main).

/* Enable permissive CORS for development */
:- set_setting(http:cors, [*]).

/* Routes */
:- http_handler(root(health),    health,            [methods([get,options]),     cors_enable(true)]).
:- http_handler(root(recommend), recommend_handler, [methods([post,options]),    cors_enable(true)]).

/* =========================
   Boot
   ========================= */
main :-
    server,
    format('Server running on http://localhost:8080~n'),
    wait_forever.

wait_forever :-
    thread_get_message(_),
    wait_forever.

/* =========================
   Data (model, type, price, mpg, annual_fuel, seats, drivetrain, hybrid)
   ========================= */
car(corolla, sedan, 22000, 32, 1500, 5, fwd,  no).
car(camry,   sedan, 28000, 30, 1600, 5, fwd,  no).
car(prius,   hatch, 28000, 52,  900, 5, fwd,  yes).
car(rav4,     suv,  30000, 28, 1700, 5, awd,  no).
car(rav4_h,   suv,  33000, 40, 1200, 5, awd,  yes).
car(tacoma,  truck, 34000, 21, 2100, 5, '4x4', no).

/* =========================
   Finance math
   ========================= */
monthly_payment(Price, Down, APR, N, Pmt) :-
    Principal is max(0, Price - Down),
    R is (APR/100)/12,
    ( R =:= 0 -> Pmt is Principal / N
    ; Pmt is (R*Principal) / (1 - (1+R)**(-N))
    ).

tco_monthly(Pmt, FuelYear, Ins, Maint, TCO) :-
    TCO is Pmt + FuelYear/12 + Ins + Maint.

/* insurance/maintenance proxies by type */
ins_maint_est(Type, Ins, Maint) :-
    ( Type = suv   -> Ins=110, Maint=60
    ; Type = sedan -> Ins=95,  Maint=50
    ; Type = hatch -> Ins=90,  Maint=50
    ; Type = truck -> Ins=120, Maint=70
    ;                   Ins=100, Maint=60
    ).

/* =========================
   Needs & scoring
   ========================= */

/* SOFT filter: only match type if provided and not 'all' */
fits_needs(car(_M,T,_P,_MPG,_F,_S,_D,_H), Needs) :-
    ( get_dict(type, Needs, ReqT),
      ReqT \== all
    -> T = ReqT
    ;  true
    ).

/* base score = affordability vs budget + hybrid preference bonus */
score(TCO, Budget, Hybrid, Score) :-
    AffRaw is 1.0 - TCO / max(1.0, Budget),
    Aff is max(0.0, min(1.0, AffRaw)),
    ( Hybrid == yes -> HybridBonus = 0.1 ; HybridBonus = 0.0 ),
    Score is 0.6*Aff + 0.4*HybridBonus.

/* small AWD bonus if requested and car matches */
bonus_awd(Needs, Drive, S0, S) :-
    ( get_dict(awd, Needs, true),
      (Drive == awd ; Drive == '4x4') -> S is min(1.0, S0 + 0.05)
    ; S = S0
    ).

/* penalize over-budget (relaxed path) */
penalty_over_budget(TCO, Budget, S0, S) :-
    ( TCO =< Budget -> S = S0
    ; Over is (TCO - Budget) / max(1.0, Budget),
      Pen  is min(0.4, Over),
      S    is max(0.0, S0 - Pen)
    ).

/* =========================
   Credit band & Lease math
   ========================= */
apr_for_band(a, 4.9)  :- !.
apr_for_band(b, 7.9)  :- !.
apr_for_band(c, 12.9) :- !.
apr_for_band(_, 7.9).

money_factor(a, 0.0021) :- !.
money_factor(b, 0.0030) :- !.
money_factor(c, 0.0045) :- !.
money_factor(_, 0.0030).

residual_rate(sedan, 0.60) :- !.
residual_rate(suv,   0.58) :- !.
residual_rate(truck, 0.55) :- !.
residual_rate(hatch, 0.62) :- !.
residual_rate(_,     0.58).

lease_payment(Price, Down, ResidualRate, MF, Term, LeasePmt) :-
    CapCost       is max(0, Price - Down),
    ResidualValue is Price * ResidualRate,
    Depreciation  is (CapCost - ResidualValue) / Term,
    FinanceCharge is (CapCost + ResidualValue) * MF,
    LeasePmt      is abs(Depreciation) + FinanceCharge.

/* =========================
   HTTP
   ========================= */
server :- http_server(http_dispatch, [port(8080)]).

health(Req) :- 
    cors_enable(Req, [methods([get, post, options])]),
    reply_json_dict(_{ok:true}).

/* CORS preflight handler */
cors_preflight(Request) :-
    option(method(options), Request), !,
    cors_enable(Request, [methods([get, post, options])]),
    throw(http_reply(no_content)).

recommend_handler(Request) :-
    option(method(options), Request), !,
    cors_enable(Request, [methods([get, post, options])]),
    reply_json_dict(_{}).

recommend_handler(Request) :-
    cors_enable(Request, [methods([get, post, options])]),
    ( recommend_impl(Request)
    -> true
    ;  reply_json_dict(_{code:500, message:'Recommendation failed'}, [status(500)])
    ).

recommend_impl(Request) :-
    http_read_json_dict(Request, Body),

    % ---- coerce & default all inputs safely ----
    ( get_dict(income,        Body, I0)  -> true ; I0  = @(null) ),
    ( get_dict(budget,        Body, B0)  -> true ; B0  = @(null) ),
    ( get_dict(down_payment,  Body, D0)  -> true ; D0  = @(null) ),
    ( get_dict(term,          Body, T0)  -> true ; T0  = @(null) ),
    ( get_dict(type,          Body, TY0) -> true ; TY0 = @(null) ),
    ( get_dict(awd,           Body, AW0) -> true ; AW0 = @(null) ),
    ( get_dict(prefer_hybrid, Body, PH0) -> true ; PH0 = @(null) ),
    ( get_dict(credit_band,   Body, CB0) -> true ; CB0 = @(null) ),

    as_number(I0,  Income, 0),
    as_number(B0,  Budget, 400),
    as_number(D0,  Down,   0),
    as_number(T0,  Term,   60),

    to_atom_lower_opt(TY0, TypeAtom, all),
    as_bool(AW0, AWD, false),
    as_bool(PH0, PH,  false),
    to_atom_lower_opt(CB0, CreditBand, b),

    % basic validation (throw 400s if nonsense)
    ( number(Budget), Budget >= 0 -> true ; throw(error(bad_request('budget must be a non-negative number'))) ),
    ( number(Term),   Term   >  0 -> true ; throw(error(bad_request('term must be a positive number'))) ),

    Needs = _{ type:TypeAtom, awd:AWD, prefer_hybrid:PH, credit_band:CreditBand },

    findall(D,  one_rec(Income,Budget,Down,Term,Needs,D),  Recs0),
    ( Recs0 == [] ->
        findall(D2, one_rec_relaxed(Income,Budget,Down,Term,Needs,D2), Recs)
    ;   Recs = Recs0
    ),

    ( Recs \== [] ->
        (   uniq_by_model(Recs, Unique),
            take(3, Unique, Top3)
        )
    ;   Top3 = []
    ),

    reply_json_dict(_{ recommendations: Top3 }).

/* sort key helper: lowest best monthly first, tie-break by score */
best_payment_key(D, K) :-
    get_dict(loan, D, LoanDict),
    get_dict(payment, LoanDict, LoanP),
    number(LoanP), !,
    get_dict(lease, D, LeaseDict),
    get_dict(payment, LeaseDict, LeaseP),
    number(LeaseP), !,
    get_dict(score, D, Score),
    number(Score), !,
    BestP is min(LoanP, LeaseP),
    K is BestP - Score * 0.01.

/* Direct sort by payment, no pairing */
sort_recs(Recs, Sorted) :-
    predsort(compare_recs, Recs, Sorted).

compare_recs(Order, D1, D2) :-
    get_loan_payment(D1, P1), !,
    get_loan_payment(D2, P2), !,
    compare(Order, P1, P2).

get_loan_payment(D, P) :-
    get_dict(loan, D, L),
    get_dict(payment, L, P), !.

handle_recommend_error(error(bad_request(Msg))) :-
    reply_json_dict(_{code:400, message:Msg}, [status(400)]).
handle_recommend_error(E) :-
    % dump to stderr for debugging
    dbg('ERROR: ~w~n', [E]),
    reply_json_dict(_{code:500, message:'Server error'}, [status(500)]).

/* =========================
   Candidate builders
   ========================= */

/* strict: keep only if **loan** payment roughly fits budget */
one_rec(Income,Budget,Down,Term,Needs, Dict) :-
    car(M, Type, Price, MPG, FuelY, Seats, Drive, Hybrid),
    fits_needs(car(M,Type,Price,MPG,FuelY,Seats,Drive,Hybrid), Needs),
    ins_maint_est(Type, Ins, Maint),

    CB = Needs.credit_band,
    apr_for_band(CB, APR),
    monthly_payment(Price, Down, APR, Term, LoanPmt),

    residual_rate(Type, RR),
    money_factor(CB, MF),
    lease_payment(Price, Down, RR, MF, Term, LeasePmt),

    tco_monthly(LoanPmt,  FuelY, Ins, Maint, LoanTCO),
    tco_monthly(LeasePmt, FuelY, Ins, Maint, LeaseTCO),

    LoanPmt =< Budget * 1.15,               % strict guardrail

    MinTCO is min(LoanTCO, LeaseTCO),
    score(MinTCO, Budget, Hybrid, S0),
    bonus_awd(Needs, Drive, S0, S1),

    ( MinTCO =:= LoanTCO -> BestPlan = loan ; BestPlan = lease ),

    reasons(M, LoanPmt, Budget, FuelY, Hybrid, R0),
    plan_delta_reason(LoanTCO, LeaseTCO, R0, Reasons1),
    dti_tip(Income, LoanPmt, DtiTip),
    ( DtiTip = "" -> Reasons = Reasons1 ; append(Reasons1, [DtiTip], Reasons) ),

    round2(LoanPmt,  LoanP),
    round2(LoanTCO,  LoanT),
    round2(LeasePmt, LeaseP),
    round2(LeaseTCO, LeaseT),
    round2(S1,       ScoreR),

    Dict = _{
      model:M, type:Type, price:Price, mpg:MPG, seats:Seats,
      drivetrain:Drive, hybrid:Hybrid,
      loan:  _{ apr:APR, payment:LoanP,  tco:LoanT },
      lease: _{ mf:MF,  residual_rate:RR, payment:LeaseP, tco:LeaseT },
      best_plan:BestPlan, score:ScoreR, reasons:Reasons
    }.

/* relaxed: allow anything, but penalize if over-budget */
one_rec_relaxed(Income,Budget,Down,Term,Needs, Dict) :-
    car(M, Type, Price, MPG, FuelY, Seats, Drive, Hybrid),
    fits_needs(car(M,Type,Price,MPG,FuelY,Seats,Drive,Hybrid), Needs),
    ins_maint_est(Type, Ins, Maint),

    CB = Needs.credit_band,
    apr_for_band(CB, APR),
    monthly_payment(Price, Down, APR, Term, LoanPmt),

    residual_rate(Type, RR),
    money_factor(CB, MF),
    lease_payment(Price, Down, RR, MF, Term, LeasePmt),

    tco_monthly(LoanPmt,  FuelY, Ins, Maint, LoanTCO),
    tco_monthly(LeasePmt, FuelY, Ins, Maint, LeaseTCO),

    MinTCO is min(LoanTCO, LeaseTCO),
    score(MinTCO, Budget, Hybrid, S0),
    penalty_over_budget(MinTCO, Budget, S0, S1),
    bonus_awd(Needs, Drive, S1, S2),

    ( MinTCO =:= LoanTCO -> BestPlan = loan ; BestPlan = lease ),

    reasons(M, LoanPmt, Budget, FuelY, Hybrid, R0),
    plan_delta_reason(LoanTCO, LeaseTCO, R0, R1),
    dti_tip(Income, LoanPmt, DtiTip),
    ( DtiTip = "" -> Reasons = R1 ; append(R1, [DtiTip], Reasons) ),

    round2(LoanPmt,  LoanP),
    round2(LoanTCO,  LoanT),
    round2(LeasePmt, LeaseP),
    round2(LeaseTCO, LeaseT),
    round2(S2,       ScoreR),

    Dict = _{
      model:M, type:Type, price:Price, mpg:MPG, seats:Seats,
      drivetrain:Drive, hybrid:Hybrid,
      loan:  _{ apr:APR, payment:LoanP,  tco:LoanT },
      lease: _{ mf:MF,  residual_rate:RR, payment:LeaseP, tco:LeaseT },
      best_plan:BestPlan, score:ScoreR, reasons:Reasons
    }.

/* =========================
   Reasons / helpers
   ========================= */
reasons(Model, Payment, Budget, FuelY, Hybrid, Reasons) :-
    L0 = [],
    ( number(Payment), number(Budget), Payment =< Budget ->
        format(string(S1), "~w fits your payment budget.", [Model]),
        append(L0, [S1], L1)
    ;   L1 = L0
    ),
    ( Hybrid == yes ->
        append(L1, ["Hybrid reduces fuel cost"], L2)
    ;   L2 = L1
    ),
    ( number(FuelY), FuelY =< 1200 ->
        append(L2, ["Low annual fuel cost"], L3)
    ;   L3 = L2
    ),
    ( L3 == [] -> Reasons = ["Good overall fit"] ; Reasons = L3 ).

plan_delta_reason(LoanTCO, LeaseTCO, R0, R) :-
    Diff is abs(LoanTCO - LeaseTCO),
    round2(Diff, D),
    ( LeaseTCO < LoanTCO ->
        format(string(S), "Lease saves $~2f per month vs loan.", [D]),
        append(R0, [S], R)
    ; LoanTCO < LeaseTCO ->
        format(string(S), "Loan saves $~2f per month vs lease.", [D]),
        append(R0, [S], R)
    ; R = R0
    ).

dti_tip(Income, Pmt, Tip) :-
    ( Income =< 0 -> Tip = ""
    ; DTI is (Pmt / Income) * 100,
      ( DTI =< 15 -> Tip = "DTI looks safe (<15%)."
      ; DTI =< 25 -> Tip = "DTI moderate (~15–25%)."
      ;              Tip = "DTI high; consider lower payment or longer term."
      )
    ).

/* ---------- Coercion & debug helpers ---------- */
as_number(V, Out, Default) :-
    ( number(V) -> Out = V
    ; var(V) ; V == @(null) -> Out = Default
    ; string(V) ->
        ( number_string(N, V) -> Out = N ; Out = Default )
    ; atom(V)  ->
        ( atom_number(V, N) -> Out = N ; Out = Default )
    ; % Fallback for any other type (e.g., dict, list)
      Out = Default
    ).

as_bool(V, Out, Default) :-
    ( var(V) ; V == @(null) -> Out = Default
    ; V == true  -> Out = true
    ; V == false -> Out = false
    ; string(V)  -> ( string_lower(V,L),
                      ( L = "true"  -> Out = true
                      ; L = "false" -> Out = false
                      ; Out = Default
                      )
                    )
    ; atom(V)    -> ( downcase_atom(V,L),
                      ( L = true  -> Out = true
                      ; L = false -> Out = false
                      ; Out = Default
                      )
                    )
    ; Out = Default
    ).

to_atom_lower_opt(V, A, Default) :-
    ( var(V) ; V == @(null) -> A = Default
    ; string(V)             -> string_lower(V, L), atom_string(A, L)
    ; atom(V)               -> downcase_atom(V, A)
    ;                          A = Default
    ).

/* Optional: stderr debug */
dbg(Fmt, Args) :- format(user_error, Fmt, Args).

/* Keep only first occurrence per model */
uniq_by_model([], []) :- !.
uniq_by_model([D|Ds], [D|Tail]) :-
    get_dict(model, D, M), !,
    exclude(has_model(M), Ds, Rest),
    uniq_by_model(Rest, Tail).

has_model(M, D) :- 
    get_dict(model, D, DM),
    DM = M.

round2(X, R) :- R is round(X*100)/100.

/* take first N elements of a list (or whole list if shorter) */
take(N, L, R) :-
    length(Prefix, N),
    append(Prefix, _, L), !,
    R = Prefix.
take(_, L, L).