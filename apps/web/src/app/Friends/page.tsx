'use client';

import { useState, useEffect } from 'react';
import { auth } from '../../firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import Navbar from '../../components/Navbar';
import { listFriends, subscribeIncomingFriendRequests, acceptFriendRequest, rejectFriendRequest, findOwnersByModel, sendFriendRequest, getOrCreateDM } from '../../firestoreHelpers';

type Owner = { uid: string; displayName?: string; photoURL?: string; email?: string };

export default function FriendsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [friends, setFriends] = useState<Owner[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [model, setModel] = useState('');
  const [owners, setOwners] = useState<Owner[]>([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      setUser(authUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Load friends list
  useEffect(() => {
    if (!user) return;
    const loadFriends = async () => {
      const f = await listFriends();
      setFriends(f);
    };
    loadFriends();
  }, [user]);

  // Subscribe to incoming requests
  useEffect(() => {
    const unsub = subscribeIncomingFriendRequests(setIncoming);
    return () => unsub?.();
  }, []);

  // Load owners when model changes
  useEffect(() => {
    if (!model) {
      setOwners([]);
      return;
    }
    findOwnersByModel(model).then(setOwners).catch(() => setOwners([]));
  }, [model]);

  const refreshFriends = async () => {
    const f = await listFriends();
    setFriends(f);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100">
        <Navbar user={user} isSignedIn={!!user} />
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="text-4xl mb-4">🚗</div>
            <p className="text-gray-600">Loading...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100">
        <Navbar user={user} isSignedIn={false} />
        <div className="max-w-7xl mx-auto px-6 py-16 text-center">
          <p className="text-gray-600 text-lg">Please sign in to view friends</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100">
      <Navbar user={user} isSignedIn={!!user} />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">👥 Friends & Connections</h1>
          <p className="text-gray-600">Manage your friends and connect with car owners</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Search Owners */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-lg font-bold text-gray-800 mb-4">🔍 Find Owners</h3>
              <input
                type="text"
                placeholder="Enter car model (e.g., Toyota Camry)"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black mb-4"
              />
              {owners.length > 0 && (
                <div className="text-sm text-gray-600 mb-2">{owners.length} owner(s) found</div>
              )}
            </div>
          </div>

          {/* Friends List */}
          <div className="lg:col-span-2 space-y-6">
            {/* Incoming Requests */}
            {incoming.length > 0 && (
              <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">📬 Incoming Requests ({incoming.length})</h3>
                <div className="space-y-3">
                  {incoming.map((req) => (
                    <div key={req.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div className="text-sm">
                        <p className="font-semibold text-gray-800">{req.fromUid}</p>
                        <p className="text-gray-500 text-xs">Wants to connect</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={async () => {
                            await acceptFriendRequest(req.id, req.fromUid, req.toUid);
                            await refreshFriends();
                          }}
                          className="px-3 py-1 text-sm rounded bg-green-600 hover:bg-green-700 text-white font-semibold transition"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => rejectFriendRequest(req.id)}
                          className="px-3 py-1 text-sm rounded bg-gray-300 hover:bg-gray-400 text-gray-800 font-semibold transition"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friends List */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-lg font-bold text-gray-800 mb-4">⭐ My Friends ({friends.length})</h3>
              {friends.length === 0 ? (
                <p className="text-gray-500">No friends yet. Add friends from the owners list!</p>
              ) : (
                <div className="space-y-3">
                  {friends.map((friend) => (
                    <div key={friend.uid} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-red-50 transition">
                      <div className="flex items-center gap-3">
                        {friend.photoURL ? (
                          <img src={friend.photoURL} alt="" className="w-10 h-10 rounded-full" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-red-600 flex items-center justify-center text-white font-bold text-sm">
                            {friend.email?.[0].toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-gray-800">{friend.displayName || friend.email}</p>
                          <p className="text-xs text-gray-500">{friend.uid}</p>
                        </div>
                      </div>
                      <button
                        onClick={async () => {
                          const chatId = await getOrCreateDM(friend.uid, '');
                          window.location.href = '/messages';
                        }}
                        className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition"
                      >
                        💬 Message
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Owners List */}
            {owners.length > 0 && (
              <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-lg font-bold text-gray-800 mb-4">🚗 Owners of "{model}"</h3>
                <div className="space-y-3">
                  {owners.map((owner) => (
                    <div key={owner.uid} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-blue-50 transition">
                      <div className="flex items-center gap-3">
                        {owner.photoURL ? (
                          <img src={owner.photoURL} alt="" className="w-10 h-10 rounded-full" />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-sm">
                            {owner.email?.[0].toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-gray-800">{owner.displayName || owner.email}</p>
                          <p className="text-xs text-gray-500">{owner.uid}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => sendFriendRequest(owner.uid)}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition"
                      >
                        ➕ Add Friend
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}