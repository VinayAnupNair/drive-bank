'use client';

import { useState } from 'react';
import { auth } from '../firebase';
import { signOut } from 'firebase/auth';
import { User } from 'firebase/auth';
import Link from 'next/link';

interface NavbarProps {
  user: User | null;
  isSignedIn: boolean;
}

export default function Navbar({ user, isSignedIn }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut(auth);
    setMobileMenuOpen(false);
  };

  return (
    <nav className="bg-white shadow-lg sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2 hover:opacity-80 transition">
            <span className="text-2xl">🚗</span>
            <h1 className="text-xl font-bold text-gray-800">Auto Recommender</h1>
          </Link>

          {/* Desktop Menu */}
          <div className="hidden md:flex items-center gap-8">
            {isSignedIn && (
              <>
                <Link href="/" className="text-gray-700 hover:text-red-600 font-medium transition">
                  Recommendations
                </Link>
                <Link href="/messages" className="text-gray-700 hover:text-red-600 font-medium transition">
                  💬 Messages
                </Link>
              </>
            )}
          </div>

          {/* Right side - User info & Sign out */}
          <div className="hidden md:flex items-center gap-4">
            {isSignedIn && user ? (
              <>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center text-white text-sm font-bold">
                    {user.email?.[0].toUpperCase()}
                  </div>
                  <span className="text-sm text-gray-700">{user.email}</span>
                </div>
                <button
                  onClick={handleSignOut}
                  className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <div className="text-sm text-gray-600">Welcome</div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="md:hidden">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="text-gray-700 hover:text-red-600 focus:outline-none"
            >
              <svg
                className="w-6 h-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d={mobileMenuOpen ? 'M6 18L18 6M6 6l12 12' : 'M4 6h16M4 12h16M4 18h16'}
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden pb-4 border-t border-gray-200">
            {isSignedIn && (
              <>
                <Link
                  href="/"
                  className="block px-4 py-2 text-gray-700 hover:bg-red-50 hover:text-red-600 font-medium"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Recommendations
                </Link>
                <Link
                  href="/messages"
                  className="block px-4 py-2 text-gray-700 hover:bg-red-50 hover:text-red-600 font-medium"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  💬 Messages
                </Link>
                <div className="px-4 py-3 border-t border-gray-200 mt-2">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center text-white text-sm font-bold">
                      {user?.email?.[0].toUpperCase()}
                    </div>
                    <span className="text-sm text-gray-700">{user?.email}</span>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="w-full px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition"
                  >
                    Sign Out
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}