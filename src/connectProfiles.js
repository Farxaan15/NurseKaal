import {getAuth} from '@react-native-firebase/auth';
import {doc, getFirestore, getDocFromServer, runTransaction, serverTimestamp} from '@react-native-firebase/firestore';
const {makeConnectProfile} = require('./connectProfilePayload');

export function assertConnectAccount(uid) {
  if (!uid || getAuth().currentUser?.uid !== uid) {
    throw new Error('Your Google account changed. Sign in and try again.');
  }
}
function profileRef(uid) {
  assertConnectAccount(uid);
  return doc(getFirestore(), 'nursekaalConnectProfiles', uid);
}
export async function readConnectProfile(uid) {
  const snap = await getDocFromServer(profileRef(uid));
  assertConnectAccount(uid);
  return snap.exists() ? snap.data() : null;
}
export async function createConnectProfile(uid, profile) {
  const payload = makeConnectProfile(profile, uid);
  const ref = profileRef(uid);
  // Transactions require a connection, so consent writes are not queued offline.
  await runTransaction(getFirestore(), async tx => {
    assertConnectAccount(uid);
    const existing = await tx.get(ref);
    assertConnectAccount(uid);
    if (existing.exists()) throw new Error('A cloud profile already exists. Check it first.');
    tx.set(ref, {...payload, createdAt: serverTimestamp()});
  });
  return readConnectProfile(uid);
}
export async function removeConnectProfile(uid) {
  const ref = profileRef(uid);
  await runTransaction(getFirestore(), async tx => {
    assertConnectAccount(uid);
    const existing = await tx.get(ref);
    assertConnectAccount(uid);
    if (existing.exists()) tx.delete(ref);
  });
  const result = await readConnectProfile(uid);
  if (result !== null) throw new Error('Cloud profile still exists. Check again.');
}
