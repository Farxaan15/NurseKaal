import {collection, doc, getFirestore, getDocFromServer, getDocsFromServer, runTransaction, serverTimestamp} from '@react-native-firebase/firestore';
import {assertConnectAccount} from './connectProfiles';
const {validateMonths,canonical,diffMonths,decideSync}=require('./connectCalendarPayload');
const {makeConnectProfile}=require('./connectProfilePayload');
const ROOT='nursekaalConnectCalendars';
function refs(uid) {
  assertConnectAccount(uid);
  const db=getFirestore();
  return {db,root:doc(db,ROOT,uid),months:collection(db,ROOT,uid,'months'),profile:doc(db,'nursekaalConnectProfiles',uid),month:m=>doc(db,ROOT,uid,'months',m)};
}
function state(snap) {return snap.exists()?{revision:snap.data().revision,active:snap.data().active}:{revision:0,active:false};}
function assertIdentity(snap,identity) {
  const p=snap.exists()?snap.data():null;
  if (!p || ['uid','employeeId','rosterName','hospital','offsetMinutes'].some(k=>p[k]!==identity[k])) throw Error('Your private cloud profile is missing or differs from your local identity, hospital or time zone. Verify it in Team.');
}
export function calendarIdentity(uid,profile) {return makeConnectProfile(profile,uid);}
export async function readCalendar(uid) {
  const r=refs(uid);
  const before=state(await getDocFromServer(r.root));
  const query=await getDocsFromServer(r.months);
  const after=state(await getDocFromServer(r.root));
  assertConnectAccount(uid);
  if (before.revision!==after.revision || before.active!==after.active) throw Error('Cloud calendar changed during reading. Retry.');
  const months={};
  query.forEach(s=>{const d=s.data();if(d.month!==s.id || !Number.isSafeInteger(d.revision) || d.revision<1 || d.revision>after.revision) throw Error('Invalid cloud calendar revision.'); months[s.id]=d.codes;});
  validateMonths(months);
  return {...after,months};
}
async function writeCalendar(uid, identity, remote, months, active, guard) {
  const r=refs(uid);
  validateMonths(months);
  const changed=diffMonths(remote.months,months);
  if (changed.length>18) throw Error('Too many changed months in one operation. Contact support.');
  const revision=remote.revision+1;
  await runTransaction(r.db,async tx=>{
    assertConnectAccount(uid); guard();
    const current=state(await tx.get(r.root));
    const p=await tx.get(r.profile);
    assertConnectAccount(uid); guard();
    if (current.revision!==remote.revision || current.active!==remote.active) throw Error('Cloud calendar changed. Retry after checking your schedule.');
    // Deletion is permitted even when the local roster identity has changed.
    if(active) assertIdentity(p,identity);
    tx.set(r.root,{revision,active,updatedAt:serverTimestamp()});
    changed.forEach(m=>{
      if(months[m]) tx.set(r.month(m),{month:m,codes:months[m],revision,updatedAt:serverTimestamp()});
      else tx.delete(r.month(m));
    });
  });
  return {revision,active,months};
}
export async function enableCalendar(uid,identity,local,guard) {
  const r=refs(uid);
  assertIdentity(await getDocFromServer(r.profile),identity);
  const remote=await readCalendar(uid); guard();
  if(Object.keys(remote.months).length && canonical(remote.months)!==canonical(local)) throw Error('Existing cloud calendar differs. Restore it on an empty device or compare calendars first; nothing was overwritten.');
  if(remote.active && canonical(remote.months)===canonical(local)) return remote;
  return writeCalendar(uid,identity,remote,local,true,guard);
}
export async function syncCalendar(uid,identity,baseline,local,guard) {
  const r=refs(uid);
  assertIdentity(await getDocFromServer(r.profile),identity);
  const remote=await readCalendar(uid); guard();
  if(decideSync(remote,baseline,local)==='same') return remote;
  return writeCalendar(uid,identity,remote,local,true,guard);
}
export async function deleteCalendar(uid,guard) {
  const remote=await readCalendar(uid); guard();
  if(remote.active || Object.keys(remote.months).length) await writeCalendar(uid,null,remote,{},false,guard);
  const check=await readCalendar(uid);
  if(check.active || Object.keys(check.months).length) throw Error('Cloud calendar was not fully deleted. Check again.');
}
export async function readRecoveryCalendar(uid,identity) {
  const r=refs(uid);
  assertIdentity(await getDocFromServer(r.profile),identity);
  return readCalendar(uid);
}
