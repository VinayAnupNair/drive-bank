'use client';

import { useEffect, useRef, useState } from 'react';
import { subscribeGlobalChat, sendGlobalMessage } from '../firestoreHelpers';
import { auth } from '../firebase';

export default function ChatPanel() {
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState('');
  const me = auth.currentUser?.uid;
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = subscribeGlobalChat(setMsgs);
    return () => unsub?.();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length]);

  async function onSend(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await sendGlobalMessage(text);
    setText('');
  }

  return (
    <div className="border rounded-xl overflow-hidden flex flex-col h-96 bg-white shadow-lg">
      {/* Header */}
      <div className="px-4 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white flex items-center justify-between">
        <div>
          <p className="font-semibold text-sm">💬 Open Chat</p>
          <p className="text-xs text-white text-opacity-80">Everyone can see this</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 px-4 py-3 overflow-y-auto bg-gray-50">
        {msgs.length === 0 ? (
          <div className="text-center text-gray-400 text-sm py-8">
            No messages yet. Start the conversation!
          </div>
        ) : (
          msgs.map((m) => {
            const isOwn = m.uid === me;
            return (
              <div key={m.id} className={`mb-3 flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-xs ${isOwn ? 'order-2' : 'order-1'}`}>
                  <p className="text-xs font-semibold text-gray-600 mb-1">{m.displayName || 'User'}</p>
                  <div
                    className={`px-3 py-2 rounded-lg text-sm break-words ${
                      isOwn
                        ? 'bg-red-600 text-white rounded-br-none'
                        : 'bg-white border border-gray-200 text-gray-800 rounded-bl-none'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={onSend} className="p-3 bg-white border-t flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message…"
          className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent text-black"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm transition"
        >
          Send
        </button>
      </form>
    </div>
  );
}