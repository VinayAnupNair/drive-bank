'use client';

const AI_URL   = process.env.NEXT_PUBLIC_AI_URL   || 'http://localhost:5050'; // Node (OpenAI) summarizer
const RECO_URL = process.env.NEXT_PUBLIC_RECO_URL || 'http://localhost:8080'; // Prolog (Next Logic)



import { useState } from 'react';

interface Recommendation {
  model: string;
  type: string;
  price: number;
  mpg: number;
  seats: number;
  drivetrain: string;
  hybrid: 'yes' | 'no';
  best_plan: 'lease' | 'loan';
  score: number;
  reasons: string[];
  lease: {
    payment: number;
    tco: number;
    mf: number;
    residual_rate: number;
  };
  loan: {
    payment: number;
    tco: number;
    apr: number;
  };
}

export default function AutoRecommender() {
  const [formData, setFormData] = useState({
    income: '',
    budget: '450',
    down_payment: '0',
    term: '60',
    type: 'all',
    awd: false,
    prefer_hybrid: false,
    credit_band: 'b',
  });

  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedExplanation, setExpandedExplanation] = useState<number | null>(null);
  const [explanations, setExplanations] = useState<Record<number, string>>({});
  const [loadingExplanation, setLoadingExplanation] = useState<number | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setRecommendations([]);

    try {
      const payload = {
        ...formData,
        income: formData.income ? parseInt(formData.income, 10) : 0,
        budget: parseInt(formData.budget, 10),
        down_payment: Math.max(0, parseInt(formData.down_payment, 10) || 0),
        term: parseInt(formData.term, 10),
      };

      const res = await fetch(`${RECO_URL}/recommend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Request failed with status ${res.status}`);
      }

      const data = await res.json().catch(() => ({} as any));
      if (data?.recommendations) {
        const sorted = [...data.recommendations].sort((a: Recommendation, b: Recommendation) => b.score - a.score);
        setRecommendations(sorted);
        setExplanations({});
        setExpandedExplanation(null);
      } else if (data?.code === 500) {
        setError(data.message || 'Server error');
      } else {
        setError('No recommendations returned. Try adjusting your inputs.');
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError('Failed to connect to Prolog API: ' + errorMessage);
    } finally {
      setLoading(false);
    }
  };


    const handleWhyClick = async (idx: number, vehicle: Recommendation) => {
    // Toggle if we already have it cached
      if (explanations[idx]) {
        setExpandedExplanation(expandedExplanation === idx ? null : idx);
        return;
      }

      setLoadingExplanation(idx);
      try {
        // Build grounded facts (no prose, no currency symbols)
        const body = {
          car: vehicle.model,
          facts: {
            price: vehicle.price,
            mpg: vehicle.mpg,
            seats: vehicle.seats,
            drivetrain: vehicle.drivetrain,            // e.g., 'awd' | 'fwd' | '4x4'
            hybrid: vehicle.hybrid === 'yes',
            user: {
              // include whatever you actually used when scoring; optional but helps the explanation stay grounded
              pref_drive: formData.awd ? 'awd' : undefined,
              wants_hybrid: formData.prefer_hybrid || undefined,
              // add max_price/min_seats if you have them in your scoring inputs
              // max_price: ..., 
              // min_seats: ...
            },
            reasons: vehicle.reasons || []
          }
        };

        const response = await fetch(`${AI_URL}/explain`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          throw new Error(await response.text());
        }

        const data = await response.json();
        setExplanations((prev) => ({
          ...prev,
          [idx]: data.explanation || 'No explanation available.',
        }));
        setExpandedExplanation(idx);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setExplanations((prev) => ({
          ...prev,
          [idx]: `Error fetching explanation: ${msg}`,
        }));
        setExpandedExplanation(idx);
      } finally {
        setLoadingExplanation(null);
      }
    };


  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2 flex items-center gap-3">
            🚗 Auto Recommender
          </h1>
          <p className="text-gray-600">
            Find the perfect car lease or loan for your budget
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Form */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-lg p-6 sticky top-6">
              <h2 className="text-xl font-semibold text-gray-800 mb-4">Your Info</h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-black mb-1">
                    Annual Income
                  </label>
                  <input
                    type="number"
                    name="income"
                    value={formData.income}
                    onChange={handleChange}
                    placeholder="e.g., 60000"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black mb-1">
                    Monthly Budget ($)
                  </label>
                  <input
                    type="number"
                    name="budget"
                    value={formData.budget}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black mb-1">
                    Down Payment ($)
                  </label>
                  <input
                    type="number"
                    name="down_payment"
                    value={formData.down_payment}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black mb-1">
                    Loan Term (months)
                  </label>
                  <input
                    type="number"
                    name="term"
                    value={formData.term}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black mb-1">
                    Vehicle Type
                  </label>
                  <select
                    name="type"
                    value={formData.type}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
                  >
                    <option value="all">All Types</option>
                    <option value="sedan">Sedan</option>
                    <option value="suv">SUV</option>
                    <option value="truck">Truck</option>
                    <option value="hatch">Hatchback</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-black mb-1">
                    Credit Band
                  </label>
                  <select
                    name="credit_band"
                    value={formData.credit_band}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
                  >
                    <option value="a">Excellent (A - 4.9%)</option>
                    <option value="b">Good (B - 7.9%)</option>
                    <option value="c">Fair (C - 12.9%)</option>
                  </select>
                </div>

                <div className="space-y-3 pt-2 border-t">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      name="awd"
                      checked={formData.awd}
                      onChange={handleChange}
                      className="w-4 h-4 text-red-600 rounded focus:ring-2 focus:ring-red-500"
                    />
                    <span className="text-sm font-semibold text-black">AWD/4x4</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      name="prefer_hybrid"
                      checked={formData.prefer_hybrid}
                      onChange={handleChange}
                      className="w-4 h-4 text-red-600 rounded focus:ring-2 focus:ring-red-500"
                    />
                    <span className="text-sm font-semibold text-black">Prefer Hybrid</span>
                  </label>
                </div>

                <button
                  onClick={handleSubmit}
                  disabled={loading}
                  className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-400 text-white font-semibold py-2 px-4 rounded-lg transition flex items-center justify-center gap-2"
                >
                  {loading ? '⏳ Finding cars...' : 'Get Recommendations'}
                </button>
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="lg:col-span-2">
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg mb-4">
                {error}
              </div>
            )}

            {recommendations.length === 0 && !loading && !error && (
              <div className="bg-white rounded-xl shadow-lg p-12 text-center">
                <div className="text-6xl mb-4">🚗</div>
                <p className="text-gray-500">
                  Fill in your details and click "Get Recommendations" to see cars
                </p>
              </div>
            )}

            <div className="space-y-4">
              {recommendations.map((vehicle, idx) => (
                <div
                  key={idx}
                  className="bg-white rounded-xl shadow-lg overflow-hidden hover:shadow-xl transition"
                >
                  <div className="bg-gradient-to-r from-red-600 to-red-700 text-white p-5">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <h3 className="text-2xl font-bold capitalize text-black">{vehicle.model}</h3>
                        <p className="text-white text-opacity-80">
                          {vehicle.type} • {vehicle.seats} seats • {vehicle.drivetrain.toUpperCase()}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-3xl font-bold text-white">${vehicle.price.toLocaleString()}</div>
                        <div className="text-white text-opacity-80">MSRP</div>
                      </div>
                    </div>
                    {vehicle.hybrid === 'yes' && (
                      <div className="inline-block bg-green-400 text-green-900 px-3 py-1 rounded-full text-sm font-semibold">
                        🌱 Hybrid
                      </div>
                    )}
                  </div>

                  <div className="p-5">
                    <div className="mb-5 pb-5 border-b flex justify-between items-center">
                      <div className="inline-block bg-green-100 text-green-800 px-3 py-1 rounded-full text-sm font-semibold">
                        ✓ Best: {vehicle.best_plan.toUpperCase()}
                      </div>
                      <button
                        onClick={() => handleWhyClick(idx, vehicle)}
                        disabled={loadingExplanation === idx}
                        className="px-4 py-1 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 text-white rounded-lg text-sm font-semibold transition flex items-center gap-2"
                      >
                        {loadingExplanation === idx ? '⏳' : '💡'} {expandedExplanation === idx ? 'Hide' : 'Why?'}
                      </button>
                    </div>

                    {expandedExplanation === idx && (
                      <div className="mb-5 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                        <p className="text-sm text-gray-800 leading-relaxed">
                          {explanations[idx] || 'Loading explanation...'}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-4 mb-5">
                      {vehicle.lease && (
                        <div className="bg-white rounded-lg p-4 border border-gray-200">
                          <h4 className="font-semibold text-black mb-3">📋 Lease</h4>
                          <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-black">Monthly</span>
                              <span className="font-bold text-lg text-black">
                                ${vehicle.lease.payment?.toFixed(2) || 'N/A'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-black">Total Cost</span>
                              <span className="font-semibold text-black">${vehicle.lease.tco?.toFixed(2) || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-black">MF: {vehicle.lease.mf || 'N/A'}</span>
                              <span className="text-black">
                                Residual: {vehicle.lease.residual_rate ? (vehicle.lease.residual_rate * 100).toFixed(0) : 'N/A'}%
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      {vehicle.loan && (
                        <div className="bg-white rounded-lg p-4 border border-gray-200">
                          <h4 className="font-semibold text-black mb-3">🏦 Loan</h4>
                          <div className="space-y-2 text-sm">
                            <div className="flex justify-between">
                              <span className="text-black">Monthly</span>
                              <span className="font-bold text-lg text-black">
                                ${vehicle.loan.payment?.toFixed(2) || 'N/A'}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-black">Total Cost</span>
                              <span className="font-semibold text-black">${vehicle.loan.tco?.toFixed(2) || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-black">APR: {vehicle.loan.apr || 'N/A'}%</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-3 mb-5 py-4 border-y">
                      <div className="text-center">
                        <div className="text-2xl mb-1">⛽</div>
                        <div className="text-sm font-semibold text-black">{vehicle.mpg} MPG</div>
                      </div>
                      <div className="text-center">
                        <div className="text-2xl mb-1">📊</div>
                        <div className="text-sm font-semibold text-black">Score: {vehicle.score.toFixed(2)}</div>
                      </div>
                      <div className="text-center">
                        <div className="text-2xl mb-1">💰</div>
                        <div className="text-sm font-semibold text-black">Best Plan</div>
                      </div>
                    </div>

                    <div>
                      <h4 className="font-semibold text-gray-800 mb-2 text-sm">Why this car:</h4>
                      <ul className="space-y-1">
                        {vehicle.reasons.map((reason, i) => (
                          <li key={i} className="text-sm text-gray-700 flex gap-2">
                            <span className="text-green-600">✓</span>
                            {reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}