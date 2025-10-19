'use client';

import { useState, useEffect, useRef } from 'react';
import { auth, db } from '../../firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import Navbar from '../../components/Navbar';
import { collection, query, onSnapshot, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';

type ChatUser = { uid: string; displayName?: string; photoURL?: string; email?: string };
type Message = { id: string; uid: string; displayName: string; text: string; timestamp: any };

export default function MessagesPage() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageText, setMessageText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      setUser(authUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // Subscribe to global open chat messages
  useEffect(() => {
    if (!user) return;

    const unsubscribe = onSnapshot(
      collection(db, 'openChat/global/messages'),
      (snapshot) => {
        const msgs = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...doc.data(),
          } as Message))
          .sort((a, b) => a.timestamp?.toMillis() - b.timestamp?.toMillis());
        setMessages(msgs);
        scrollToBottom();
      }
    );

    return () => unsubscribe();
  }, [user]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const sendMessage = async () => {
    if (!messageText.trim() || !user) return;

    try {
      await addDoc(collection(db, 'openChat/global/messages'), {
        uid: user.uid,
        displayName: user.displayName || user.email,
        text: messageText,
        timestamp: serverTimestamp(),
      });
      setMessageText('');
    } catch (err) {
      console.error('Error sending message:', err);
    }
  };

  const filteredUsers = users.filter((u) =>
    (u.displayName || u.email || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100">
        <Navbar user={user} isSignedIn={!!user} />
        <div className="flex items-center justify-center h-96">
          <div className="text-center">
            <div className="text-4xl mb-4">💬</div>
            <p className="text-gray-600">Loading...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-red-50 to-rose-100">
      <Navbar user={user} isSignedIn={!!user} />
      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="bg-white rounded-xl shadow-lg p-6 flex flex-col h-[calc(100vh-150px)]">
          {/* Header */}
          <div className="pb-4 border-b mb-4">
            <h1 className="text-2xl font-bold text-gray-800">💬 Open Chat</h1>
            <p className="text-sm text-gray-600">Chat with everyone in real-time</p>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto space-y-3 mb-4">
            {messages.length === 0 ? (
              <div className="text-center text-gray-400 text-sm py-8">
                No messages yet. Be the first to say something!
              </div>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.uid === user.uid;
                return (
                  <div key={msg.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-md ${isOwn ? 'order-2' : 'order-1'}`}>
                      {!isOwn && (
                        <p className="text-xs font-semibold text-gray-600 mb-1">{msg.displayName}</p>
                      )}
                      <div
                        className={`px-4 py-2 rounded-lg text-sm break-words ${
                          isOwn
                            ? 'bg-red-600 text-white rounded-br-none'
                            : 'bg-gray-100 text-gray-800 rounded-bl-none'
                        }`}
                      >
                        {msg.text}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Type a message..."
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
            />
            <button
              type="submit"
              className="px-6 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}