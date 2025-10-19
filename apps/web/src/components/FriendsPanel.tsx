'use client';

import { useEffect, useState } from 'react';
import {
  findOwnersByModel, sendFriendRequest,
  subscribeIncomingFriendRequests, acceptFriendRequest, rejectFriendRequest,
  listFriends, getOrCreateDM
} from '../firestoreHelpers';
import { auth } from '../firebase';

type Owner = { uid: string; displayName?: string; photoURL?: string; email?: string };

export default function FriendsPanel({
  model,
  onOpenChat,
}: {
  model: string;
  onOpenChat: (chatId: string, peer: Owner) => void;
}) {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [friends, setFriends] = useState<Owner[]>([]);
  const me = auth.currentUser;

  // load same-car owners
  useEffect(() => {
    if (!model) return;
    findOwnersByModel(model).then(setOwners).catch(() => setOwners([]));
  }, [model]);

  // subscribe incoming requests
  useEffect(() => {
    const unsub = subscribeIncomingFriendRequests(setIncoming);
    return () => unsub && unsub();
  }, []);

  // load friends list
  async function refreshFriends() {
    const f = await listFriends();
    setFriends(f);
  }
  useEffect(() => { refreshFriends(); }, []);

  async function startDM(peer: Owner) {
    const chatId = await getOrCreateDM(peer.uid, model);
    onOpenChat(chatId, peer);
  }

  if (!me) {
    return <div className="p-4 border rounded">Sign in to use Friends & Chat.</div>;
  }

  return (
    <div className="space-y-6">
      {/* Same-car owners */}
      <div className="border rounded p-4">
        <h3 className="font-semibold mb-2">Owners of “{model}”</h3>
        {owners.length === 0 ? (
          <div className="text-sm text-gray-500">No owners found yet.</div>
        ) : (
          <ul className="space-y-2">
            {owners.map(o => (
              <li key={o.uid} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {o.photoURL && <img src={o.photoURL} alt="" className="w-6 h-6 rounded-full" />}
                  <div className="text-sm">
                    <div className="font-medium">{o.displayName || o.email || o.uid}</div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => sendFriendRequest(o.uid)}
                    className="px-2 py-1 text-sm rounded bg-blue-600 text-white"
                  >Add friend</button>
                  <button
                    onClick={() => startDM(o)}
                    className="px-2 py-1 text-sm rounded border"
                  >Message</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Incoming friend requests */}
      <div className="border rounded p-4">
        <h3 className="font-semibold mb-2">Incoming requests</h3>
        {incoming.length === 0 ? (
          <div className="text-sm text-gray-500">None</div>
        ) : (
          <ul className="space-y-2">
            {incoming.map(req => (
              <li key={req.id} className="flex items-center justify-between">
                <div className="text-sm">
                  From: <span className="font-medium">{req.fromUid}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    className="px-2 py-1 text-sm rounded bg-emerald-600 text-white"
                    onClick={async () => { await acceptFriendRequest(req.id, req.fromUid, req.toUid); await refreshFriends(); }}
                  >Accept</button>
                  <button
                    className="px-2 py-1 text-sm rounded bg-gray-200"
                    onClick={() => rejectFriendRequest(req.id)}
                  >Reject</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Friends list */}
      <div className="border rounded p-4">
        <h3 className="font-semibold mb-2">Friends</h3>
        {friends.length === 0 ? (
          <div className="text-sm text-gray-500">Add some friends to start chatting.</div>
        ) : (
          <ul className="space-y-2">
            {friends.map(f => (
              <li key={f.uid} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {f.photoURL && <img src={f.photoURL} alt="" className="w-6 h-6 rounded-full" />}
                  <div className="text-sm">{f.displayName || f.email || f.uid}</div>
                </div>
                <button
                  className="px-2 py-1 text-sm rounded border"
                  onClick={() => startDM(f)}
                >Open chat</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
