import {AppAlert as Alert} from './NurseKaalAlert';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {AppState} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {assertConnectAccount} from './connectProfiles';
import {calendarIdentity,enableCalendar,syncCalendar,deleteCalendar,readRecoveryCalendar} from './connectCalendar';
const {makeMonths,canonical,countDays,restoreShifts,validateMonths}=require('./connectCalendarPayload');
const {reconcileChanges}=require('./teamReconcile');
const {sessionHospitalChange}=require('./connectHospital');
const key=uid=>'nursekaal.connect.calendar.v1:'+uid;
const identityKey=p=>JSON.stringify(p);
const blank=uid=>({uid,ready:true,baseline:null,identity:null,lastSync:null});
function readSession(raw,uid) {
  if(!raw) return blank(uid);
  const s=JSON.parse(raw);
  if(s.uid!==uid || !s.identity || !s.baseline || !Number.isSafeInteger(s.baseline.revision) || s.baseline.revision<1 || s.baseline.active!==true) throw Error('Invalid saved sync configuration. Pause and enable again.');
  validateMonths(s.baseline.months);
  return {...s,ready:true};
}
export function useConnectCalendar({uid,ready,profile,shifts,onRestore,onReconcile}) {
  const [session,setSession]=useState(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [blocked,setBlocked]=useState(false);
  const [preview,setPreview]=useState(null);
  const [retry,setRetry]=useState(0);
  const lock=useRef(false);
  const latest=useRef(null);
  const payload=useMemo(()=>{
    if(!uid || !ready) return {identity:null,months:null,error:''};
    try {return {identity:calendarIdentity(uid,profile),months:makeMonths(shifts),error:''};}
    catch(e){return {identity:null,months:null,error:String(e.message||e)};}
  },[uid,ready,profile,shifts]);
  useEffect(()=>{latest.current={uid,ready,payload,session,onRestore,onReconcile,shifts};},[uid,ready,payload,session,onRestore,onReconcile,shifts]);
  useEffect(()=>{
    let alive=true;
    setSession(null);setMessage('');setBlocked(false);setPreview(null);
    if(!uid) return undefined;
    AsyncStorage.getItem(key(uid)).then(raw=>{
      if(alive) setSession(readSession(raw,uid));
    }).catch(e=>{if(alive){setSession(blank(uid));setMessage(String(e.message||e));}});
    return ()=>{alive=false;};
  },[uid]);
  const persist=useCallback(async (id,next)=>{
    assertConnectAccount(id);
    if(next.baseline) await AsyncStorage.setItem(key(id),JSON.stringify(next));
    else await AsyncStorage.removeItem(key(id));
    if(latest.current?.uid===id){setSession(next);latest.current={...latest.current,session:next};}
  },[]);
  const run=useCallback(async (action,expected)=>{
    const initial=latest.current;
    if(lock.current || !initial?.uid || !initial.ready || initial.session?.uid!==initial.uid) return;
    const id=initial.uid;
    if(expected && expected!==JSON.stringify([id,initial.payload.identity])) {setMessage('Account or profile changed. Review and confirm again.');return;}
    const {identity,months}=initial.payload;
    const guard=()=>{
      assertConnectAccount(id);
      const now=latest.current;
      if(now?.uid!==id || !now.ready) throw Error('Account or local roster changed. Retry.');
      if(action!=='delete' && action!=='pause' && (!identity || identityKey(now.payload.identity)!==identityKey(identity))) throw Error('Local roster identity changed. Verify your cloud profile.');
    };
    lock.current=true;setBusy(true);setMessage('');
    try {
      guard();
      if(action==='pause' || action==='delete') {
        setBlocked(false);setPreview(null);
        await persist(id,blank(id));
        if(action==='delete') {await deleteCalendar(id,guard);setMessage('Cloud calendar deleted. Sync paused. Local calendar unchanged.');}
        else setMessage('Automatic sync paused on this device. Cloud calendar retained.');
        return;
      }
      if(!identity || !months) throw Error(initial.payload.error || 'Local calendar unavailable.');
      if(action==='resumeHospital') {
        const prior=initial.session;
        if(!prior.baseline||!sessionHospitalChange(prior.identity,identity)) throw Error('No hospital change to review.');
        const remote=await readRecoveryCalendar(id,identity);guard();
        if(!remote.active) throw Error('Online calendar is inactive. Enable sync again after reviewing it.');
        const differs=remote.revision!==prior.baseline.revision||canonical(remote.months)!==canonical(prior.baseline.months);
        setBlocked(differs);setPreview(differs?remote.months:null);
        // Retain the old baseline, never adopt unseen calendar changes or write the server here.
        await persist(id,{...prior,identity:identityKey(identity)});
        setMessage(differs?'Cloud calendar differs. Review before continuing.':'Calendar synchronized.');
        return;
      }
      if(action==='preview') {
        setPreview(null);
        const remote=await readRecoveryCalendar(id,identity);guard();
        setPreview(remote.months);setMessage(remote.active?'Cloud calendar loaded for comparison.':'Cloud calendar is not active.');return;
      }
      if(action==='reconcile') {
        const prior=initial.session;
        if(!prior.baseline || prior.identity!==identityKey(identity)) throw Error('Enable sync and verify your identity first.');
        const remote=await readRecoveryCalendar(id,identity);guard();
        if(!remote.active) throw Error('Online calendar is inactive.');
        const delta=reconcileChanges(initial.shifts,prior.baseline.months,remote.months);
        if(!delta.changes.length) {await persist(id,{...prior,baseline:remote,lastSync:Date.now()});setBlocked(false);setMessage('Calendar synchronized.');return;}
        const details=delta.changes.slice(0,12).map(x=>`${x.date}: ${x.before||'—'} → ${x.after||'—'}`).join('\n');
        Alert.alert('Apply online changes?',`${details}${delta.changes.length>12?'\n…and '+(delta.changes.length-12)+' more':''}\n\nCheck these changes against your approved roster. Changed dates lose old personal labels and duty areas. Your phone will recalculate alarms using its saved settings.`,[
          {text:'Cancel',style:'cancel'},
          {text:'Apply',onPress:async()=>{
            if(lock.current)return;
            lock.current=true;setBusy(true);
            try{
              guard();
              const fresh=await readRecoveryCalendar(id,identity);guard();
              const current=latest.current;
              if(!fresh.active||fresh.revision!==remote.revision||canonical(fresh.months)!==canonical(remote.months)||current.session?.baseline?.revision!==prior.baseline.revision)throw Error('Calendar changed. Review again.');
              const updated=reconcileChanges(current.shifts,prior.baseline.months,fresh.months);
              const ok=await current.onReconcile(updated.shifts,canonical(current.payload.months));
              if(!ok)throw Error('Local changes were not saved.');
              await persist(id,{...prior,baseline:fresh,lastSync:Date.now()});setBlocked(false);setPreview(null);setMessage('Calendar synchronized. Check your next alarm.');
            }catch(e){setMessage(String(e.message||e));}finally{lock.current=false;setBusy(false);}
          }},
        ]);return;
      }
      if(action==='restore') {
        const remote=await readRecoveryCalendar(id,identity);guard();
        if(!remote.active || !countDays(remote.months)) throw Error('No active cloud calendar to restore.');
        if(countDays(months)) throw Error('Recovery is only available on an empty local calendar. Existing local duties will never be replaced automatically.');
        // Keep the cloud data in memory only. Confirm immediately before committing locally.
        Alert.alert('Restore confirmed shift codes?',`Restore ${countDays(remote.months)} dates? Only codes are restored. Automatic roster alarms will be disabled until you verify shift times, custom codes and wake-up preferences.`,[
          {text:'Cancel',style:'cancel'},
          {text:'Restore',onPress:async()=>{
            if(lock.current) return;
            lock.current=true;setBusy(true);
            try {
              guard();
              const fresh=await readRecoveryCalendar(id,identity);guard();
              if(!fresh.active || fresh.revision!==remote.revision || canonical(fresh.months)!==canonical(remote.months)) throw Error('Cloud calendar changed. Review again.');
              if(countDays(latest.current.payload.months)) throw Error('Local calendar is no longer empty.');
              const ok=await latest.current.onRestore(restoreShifts(fresh.months));
              if(!ok) throw Error('Local restore was not saved.');
              // Do not opt in to upload automatically after recovery.
              await persist(id,blank(id));
              setMessage('Restored locally. Review your shift times, then enable automatic sync if desired.');
            } catch(e){setMessage(String(e.message||e));}
            finally{lock.current=false;setBusy(false);}
          }},
        ]);
        return;
      }
      const prior=initial.session;
      if(action!=='enable' && (!prior.baseline || prior.identity!==identityKey(identity))) throw Error('Sync is paused or the local identity changed. Enable again explicitly.');
      const result=action==='enable'?await enableCalendar(id,identity,months,guard):await syncCalendar(id,identity,prior.baseline,months,guard);
      guard();
      await persist(id,{uid:id,ready:true,identity:identityKey(identity),baseline:result,lastSync:Date.now()});
      setBlocked(false);setPreview(null);setMessage('Calendar synchronized.');
    } catch(e){if(latest.current?.uid===id) {
      const text=String(e.message||e);
      if(/Cloud calendar differs|Cloud synchronization was disabled|Cloud calendar changed|private cloud profile is missing/i.test(text)) setBlocked(true);
      setMessage(text);
    }}
    finally{lock.current=false;setBusy(false);}
  },[persist]);
  const enabled=!!(uid && session?.uid===uid && session.baseline && payload.identity && session.identity===identityKey(payload.identity));
  const dirty=enabled && canonical(session.baseline.months)!==canonical(payload.months);
  // Debounce local edits. Retry dirty uploads while foregrounded; no background write queue.
  useEffect(()=>{
    if(!dirty || !ready || blocked) return undefined;
    const timer=setTimeout(()=>{if(AppState.currentState==='active') run('auto');},700);
    return ()=>clearTimeout(timer);
  },[dirty,payload,ready,retry,run,blocked]);
  useEffect(()=>{
    if(!enabled || blocked) return undefined;
    run('auto');
    const sub=AppState.addEventListener('change',s=>{if(s==='active') run('auto');});
    const timer=setInterval(()=>{if(AppState.currentState==='active') setRetry(n=>n+1);},60000);
    return ()=>{sub.remove();clearInterval(timer);};
  },[enabled,run,blocked]);
  const activeSession = uid && session?.uid === uid ? session : null;
  const localCount = Object.values(shifts || {}).filter(row => row?.confirmed === true).length;
  return {
    blocked, preview, configured: !!activeSession?.baseline,
    consentKey: JSON.stringify([uid, payload.identity]),
    hospitalChanged: !!(activeSession?.baseline && payload.identity && sessionHospitalChange(activeSession.identity,payload.identity)),
    enabled, dirty, busy, loaded: !!activeSession?.ready,
    message: payload.error || message, localCount,
    invalid: !!payload.error,
    cloudCount: activeSession?.baseline ? countDays(activeSession.baseline.months) : null,
    lastSync: activeSession?.lastSync ?? null, run,
  };
}
