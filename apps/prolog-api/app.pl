:- use_module(library(http/http_server)).
:- use_module(library(http/http_dispatch)).
:- use_module(library(http/http_json)).
:- use_module(library(lists)).
:- initialization(main, main).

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

/* ---------- JSON normalization helpers ---------- */
to_atom_lower(V, A) :-
    ( var(V)            -> A = _
    ; V == @(null)      -> A = _
    ; string(V)         -> string_lower(V, L), atom_string(A, L)
    ; atom(V)           -> downcase_atom(V, A)
    ;                    A = V ).


/* =========================
   Data
   car(Model, Type, PriceUSD, MPG, AnnualFuelUSD, Seats, Drive, Hybrid)
   ========================= */
car(corolla, sedan, 22000, 32, 1500, 5, fwd,  no).
car(camry,   sedan, 28000, 30, 1600, 5, fwd,  no).
car(prius,   hatch, 28000, 52,  900, 5, fwd,  yes).
car(rav4,    suv,   30000, 28, 1700, 5, awd,  no).
car(rav4_h,  suv,   33000, 40, 1200, 5, awd,  yes).
car(tacoma,  truck, 34000, 21, 2100, 5, '4x4', no).

/* =========================
   Finance math
   ========================= */
monthly_payment(Price, Down, APR, N, Pmt) :-
    Principal is max(0, Price - Down),
    R is (APR/100)/12,
    ( R =:= 0 -> Pmt is Principal / N
    ; Pmt is (R*Principal) / (1 - (1+R)**(-N)) ).

tco_monthly(Pmt, FuelYear, Ins, Maint, TCO) :-
    TCO is Pmt + FuelYear/12 + Ins + Maint.

/* insurance/maintenance proxies by type */
ins_maint_est(Type, Ins, Maint) :-
    ( Type = suv   -> Ins=110, Maint=60
    ; Type = sedan -> Ins=95,  Maint=50
    ; Type = hatch -> Ins=90,  Maint=50
    ; Type = truck -> Ins=120, Maint=70
    ; Ins=100, Maint=60).

/* =========================
   Needs & scoring
   ========================= */

/* SOFT filter: only match type if provided; AWD/hybrid are preferences handled in score */
fits_needs(car(_M,T,_P,_MPG,_F,_S,_D,_H), Needs) :-
    ( get_dict(type, Needs, ReqT) -> T = ReqT ; true ).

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
    ; S = S0 ).

/* penalize over-budget TCO instead of filtering out completely (relaxed path) */
penalty_over_budget(TCO, Budget, S0, S) :-
    ( TCO =< Budget -> S = S0
    ; Over is (TCO - Budget) / max(1.0, Budget),
      Pen is min(0.4, Over),
      S is max(0.0, S0 - Pen)
    ).

/* =========================
   HTTP
   ========================= */
:- http_handler(root(health), health, []).
:- http_handler(root(recommend), recommend_handler, []).

server :- http_server(http_dispatch, [port(8080)]).

health(_Req) :- reply_json_dict(_{ok:true}).

recommend_handler(Request) :-
    http_read_json_dict(Request, Body),

    % extract with defaults (treat JSON null as "not provided")
    ( get_dict(income,        Body, Income0) -> Income = Income0 ; Income = 0 ),
    ( get_dict(budget,        Body, Budget0) -> Budget = Budget0 ; Budget = 400 ),
    ( get_dict(down_payment,  Body, Down0)   -> Down   = Down0   ; Down   = 0 ),
    ( get_dict(term,          Body, Term0)   -> Term   = Term0   ; Term   = 60 ),
    ( get_dict(apr,           Body, APR0)    -> APR    = APR0    ; APR    = 6.5 ),

    ( get_dict(type, Body, TypeIn) -> to_atom_lower(TypeIn, TypeAtom) ; TypeAtom = _ ),
    ( get_dict(awd, Body, AWD0)    -> AWD = AWD0 ; AWD = false ),
    ( get_dict(prefer_hybrid, Body, PH0) -> PH = PH0 ; PH = false ),

    Needs = _{ type:TypeAtom, awd:AWD, prefer_hybrid:PH },


    % build strict list; if empty, use relaxed list
    findall(D, one_rec(Income,Budget,Down,Term,APR,Needs,D), Recs0),
    ( Recs0 == [] ->
        findall(D2, one_rec_relaxed(Income,Budget,Down,Term,APR,Needs,D2), Recs)
    ;   Recs = Recs0
    ),

    % sort by descending score via negative-keys trick
    map_list_to_pairs(neg_score_key, Recs, Pairs),
    keysort(Pairs, SortedPairs),
    pairs_values(SortedPairs, Sorted),
    take(3, Sorted, Top3),
    reply_json_dict(_{ recommendations: Top3 }).

neg_score_key(Dict, Key) :-
    get_dict(score, Dict, S),
    Key is -S.

/* =========================
   Candidate builders
   ========================= */

/* strict: keep only if PAYMENT roughly fits budget */
one_rec(_Income,Budget,Down,Term,APR,Needs, Dict) :-
    car(M, Type, Price, MPG, FuelY, Seats, Drive, Hybrid),
    fits_needs(car(M,Type,Price,MPG,FuelY,Seats,Drive,Hybrid), Needs),
    ins_maint_est(Type, Ins, Maint),
    monthly_payment(Price, Down, APR, Term, Pmt),
    tco_monthly(Pmt, FuelY, Ins, Maint, TCO),
    Pmt =< Budget * 1.15,                             % strict guardrail
    score(TCO, Budget, Hybrid, S0),
    bonus_awd(Needs, Drive, S0, S1),
    round2(Pmt, PmtR), round2(TCO, TCOR), round2(S1, ScoreR),
    reasons(M, Pmt, Budget, FuelY, Hybrid, Reasons),
    Dict = _{ model:M, type:Type, price:Price,
              mpg:MPG, seats:Seats, drivetrain:Drive, hybrid:Hybrid,
              monthly_payment:PmtR, tco:TCOR, score:ScoreR, reasons:Reasons }.

/* relaxed: allow anything, but penalize if over-budget */
one_rec_relaxed(_Income,Budget,Down,Term,APR,Needs, Dict) :-
    car(M, Type, Price, MPG, FuelY, Seats, Drive, Hybrid),
    fits_needs(car(M,Type,Price,MPG,FuelY,Seats,Drive,Hybrid), Needs),
    ins_maint_est(Type, Ins, Maint),
    monthly_payment(Price, Down, APR, Term, Pmt),
    tco_monthly(Pmt, FuelY, Ins, Maint, TCO),
    score(TCO, Budget, Hybrid, S0),
    penalty_over_budget(TCO, Budget, S0, S1),
    bonus_awd(Needs, Drive, S1, S2),
    round2(Pmt, PmtR), round2(TCO, TCOR), round2(S2, ScoreR),
    reasons_with_budget(M, Pmt, Budget, FuelY, Hybrid, TCO, Reasons),
    Dict = _{ model:M, type:Type, price:Price,
              mpg:MPG, seats:Seats, drivetrain:Drive, hybrid:Hybrid,
              monthly_payment:PmtR, tco:TCOR, score:ScoreR, reasons:Reasons }.

/* =========================
   Reasons / helpers
   ========================= */
reasons(Model, Payment, Budget, FuelY, Hybrid, Reasons) :-
    findall(R, (
        (Payment =< Budget, format(string(S1), "~w fits your payment budget.", [Model]), R=S1);
        (Hybrid == yes, R="Hybrid reduces fuel cost");
        (FuelY =< 1200, R="Low annual fuel cost")
    ), L0),
    ( L0 == [] -> Reasons = ["Good overall fit"] ; Reasons = L0 ).

reasons_with_budget(M, Pmt, Budget, FuelY, Hybrid, TCO, Reasons) :-
    reasons(M, Pmt, Budget, FuelY, Hybrid, R0),
    ( TCO > Budget ->
        OverAmt is round((TCO - Budget)*100)/100,
        format(string(S), "Over your budget by $~w; try more down or longer term.", [OverAmt]),
        append(R0, [S], Reasons)
    ; Reasons = R0 ).

round2(X, R) :- R is round(X*100)/100.

/* take first N elements of a list (or whole list if shorter) */
take(N, L, R) :- length(Prefix, N), append(Prefix, _, L), !, R = Prefix.
take(_, L, L).