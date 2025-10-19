'use client';

import { useState, useEffect } from 'react';
import { auth } from '../firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import Navbar from '../components/Navbar';
import AutoRecommender from './AutoRecommender';
import SignIn from '../components/SignIn';

export default function Page() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      setUser(authUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100 flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4">🚗</div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Not signed in - show landing page
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100">
        <div className="max-w-7xl mx-auto px-6 py-16">
          {/* Header */}
          <div className="text-center mb-16">
            <h1 className="text-6xl font-bold text-gray-800 mb-4 flex items-center justify-center gap-3">
              🚗 Auto Recommender
            </h1>
            <p className="text-2xl text-gray-600 mb-8">
              Find your perfect car — lease or loan
            </p>
            <p className="text-lg text-gray-500 max-w-2xl mx-auto mb-12">
              Get personalized car recommendations based on your budget, preferences, and lifestyle. Chat with car owners, compare options, and make the best decision for your next vehicle.
            </p>
          </div>

          {/* Features Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-16">
            <div className="bg-white rounded-xl shadow-lg p-8 hover:shadow-xl transition">
              <div className="text-5xl mb-4">🎯</div>
              <h3 className="text-xl font-bold text-gray-800 mb-3">Smart Recommendations</h3>
              <p className="text-gray-600">
                Get AI-powered car recommendations tailored to your income, budget, and driving preferences.
              </p>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-8 hover:shadow-xl transition">
              <div className="text-5xl mb-4">💬</div>
              <h3 className="text-xl font-bold text-gray-800 mb-3">Talk to Owners</h3>
              <p className="text-gray-600">
                Connect with real car owners and get honest insights about the vehicles you're interested in.
              </p>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-8 hover:shadow-xl transition">
              <div className="text-5xl mb-4">💰</div>
              <h3 className="text-xl font-bold text-gray-800 mb-3">Compare Plans</h3>
              <p className="text-gray-600">
                See lease vs. loan comparisons with detailed monthly payments and total costs.
              </p>
            </div>
          </div>

          {/* How It Works */}
          <div className="bg-white rounded-xl shadow-lg p-12 mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8 text-center">How It Works</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="text-center">
                <div className="inline-block bg-red-100 text-red-600 rounded-full w-12 h-12 flex items-center justify-center text-xl font-bold mb-4">
                  1
                </div>
                <h4 className="font-semibold text-gray-800 mb-2">Sign In</h4>
                <p className="text-sm text-gray-600">Create your account with email & password</p>
              </div>

              <div className="text-center">
                <div className="inline-block bg-red-100 text-red-600 rounded-full w-12 h-12 flex items-center justify-center text-xl font-bold mb-4">
                  2
                </div>
                <h4 className="font-semibold text-gray-800 mb-2">Enter Your Info</h4>
                <p className="text-sm text-gray-600">Tell us your budget and preferences</p>
              </div>

              <div className="text-center">
                <div className="inline-block bg-red-100 text-red-600 rounded-full w-12 h-12 flex items-center justify-center text-xl font-bold mb-4">
                  3
                </div>
                <h4 className="font-semibold text-gray-800 mb-2">Get Recommendations</h4>
                <p className="text-sm text-gray-600">Discover cars matched to your needs</p>
              </div>

              <div className="text-center">
                <div className="inline-block bg-red-100 text-red-600 rounded-full w-12 h-12 flex items-center justify-center text-xl font-bold mb-4">
                  4
                </div>
                <h4 className="font-semibold text-gray-800 mb-2">Chat & Compare</h4>
                <p className="text-sm text-gray-600">Connect with owners and finalize your choice</p>
              </div>
            </div>
          </div>

          {/* Sign In Section */}
          <div className="flex flex-col items-center gap-8">
            <div className="text-center mb-4">
              <h2 className="text-3xl font-bold text-gray-800 mb-2">Ready to find your car?</h2>
              <p className="text-gray-600">Sign in to get started</p>
            </div>
            <SignIn />
          </div>
        </div>
      </div>
    );
  }

  // Signed in - show navbar + recommender page
  return (
    <>
      <Navbar user={user} isSignedIn={!!user} />
      <AutoRecommender onSelectModel={() => {}} />
    </>
  );
}