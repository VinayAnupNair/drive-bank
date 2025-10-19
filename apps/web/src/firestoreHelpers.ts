import { auth, db } from './firebase';
import {
  doc, setDoc, updateDoc, getDoc, getDocs,
  addDoc, collection, serverTimestamp,
  arrayUnion, arrayRemove,
  query, where, orderBy, onSnapshot, limit
} from 'firebase/firestore';

export async function upsertUserProfile() {
  const u = auth.currentUser!;
  await setDoc(doc(db, 'users', u.uid), {
    displayName: u.displayName ?? '',
    photoURL: u.photoURL ?? '',
    email: u.email ?? '',
    publicProfile: true,
    ownedModels: [],
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function addOwnedModel(model: string) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  await updateDoc(doc(db, 'users', uid), { ownedModels: arrayUnion(model) });
}

export async function removeOwnedModel(model: string) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  await updateDoc(doc(db, 'users', uid), { ownedModels: arrayRemove(model) });
}

export async function findOwnersByModel(model: string) {
  const q = query(collection(db, 'users'), where('ownedModels', 'array-contains', model));
  const snap = await getDocs(q);
  return snap.docs
    .filter(d => d.id !== auth.currentUser?.uid)
    .map(d => ({ uid: d.id, ...(d.data() as any) }));
}

export async function sendFriendRequest(toUid: string) {
  const fromUid = auth.currentUser?.uid;
  if (!fromUid) throw new Error('Not signed in');
  if (fromUid === toUid) return;

  await addDoc(collection(db, 'friendRequests'), {
    fromUid,
    toUid,
    status: 'pending',
    createdAt: serverTimestamp(),
  });
}

export function subscribeIncomingFriendRequests(cb: (reqs: any[]) => void) {
  const me = auth.currentUser?.uid;
  if (!me) return () => {};
  const q = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', me),
    where('status', '==', 'pending')
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
  });
}

export async function acceptFriendRequest(reqId: string, fromUid: string, toUid: string) {
  await updateDoc(doc(db, 'friendRequests', reqId), { status: 'accepted' });
  const [a, b] = [fromUid, toUid].sort();
  await setDoc(doc(db, 'friends', `${a}_${b}`), {
    uids: [a, b],
    since: serverTimestamp(),
  }, { merge: true });
}

export async function rejectFriendRequest(reqId: string) {
  await updateDoc(doc(db, 'friendRequests', reqId), { status: 'rejected' });
}

export async function listFriends() {
  const me = auth.currentUser?.uid;
  if (!me) return [];
  const q = query(collection(db, 'friends'), where('uids', 'array-contains', me));
  const snap = await getDocs(q);
  const friendUids: string[] = [];

  snap.forEach(d => {
    const uids = (d.data() as any).uids as string[];
    const other = uids.find(u => u !== me);
    if (other) friendUids.push(other);
  });

  if (!friendUids.length) return [];

  const results: any[] = [];
  await Promise.all(friendUids.map(async (uid) => {
    const u = await getDoc(doc(db, 'users', uid));
    if (u.exists()) results.push({ uid, ...(u.data() as any) });
  }));
  return results;
}

export async function getOrCreateDM(otherUid: string, carModel?: string) {
  const me = auth.currentUser?.uid!;
  if (me === otherUid) throw new Error('Cannot DM yourself');

  const q = query(
    collection(db, 'chats'),
    where('memberUids', 'array-contains', me),
    limit(25)
  );
  const snap = await getDocs(q);
  const existing = snap.docs.find(docSnap => {
    const members = (docSnap.data() as any).memberUids as string[];
    return members.length === 2 && members.includes(otherUid);
  });
  if (existing) return existing.id;

  const ref = await addDoc(collection(db, 'chats'), {
    memberUids: [me, otherUid],
    carModel: carModel || null,
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export function subscribeMessages(chatId: string, cb: (msgs: any[]) => void) {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc')
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
  });
}

export async function sendMessage(chatId: string, text: string) {
  const me = auth.currentUser?.uid!;
  if (!text.trim()) return;
  await addDoc(collection(db, 'chats', chatId, 'messages'), {
    fromUid: me,
    text: text.trim(),
    createdAt: serverTimestamp(),
  });
}

export function subscribeGlobalChat(cb: (msgs: any[]) => void) {
  const q = query(
    collection(db, 'openChat/global/messages'),
    orderBy('timestamp', 'asc')
  );
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })));
  });
}

export async function sendGlobalMessage(text: string) {
  const me = auth.currentUser;
  if (!me || !text.trim()) return;
  await addDoc(collection(db, 'openChat/global/messages'), {
    uid: me.uid,
    displayName: me.displayName || me.email,
    text: text.trim(),
    timestamp: serverTimestamp(),
  });
}