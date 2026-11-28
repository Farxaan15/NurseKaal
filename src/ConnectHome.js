import React, {useRef, useState} from 'react';
import {ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {Cloud, ShieldCheck, Users} from 'lucide-react-native';
import {assertConnectAccount, createConnectProfile, readConnectProfile, removeConnectProfile} from './connectProfiles';
const {makeConnectProfile} = require('./connectProfilePayload');

function Action({title, onPress, disabled, danger, secondary}) {
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled: !!disabled}} disabled={disabled} onPress={onPress} style={[S.button, secondary && S.secondary, danger && S.danger, disabled && S.disabled]}>
    <Text style={[S.buttonText, secondary && S.secondaryText, danger && S.dangerText]}>{title}</Text>
  </TouchableOpacity>;
}
export default function ConnectHome({account, authReady, profile, rosterStorageLoaded, onOpenSettings}) {
  const [status, setStatus] = useState('unknown');
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const uid = account?.uid;
  async function perform(action) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      assertConnectAccount(uid);
      const result = await action();
      assertConnectAccount(uid);
      setSaved(result);
      setStatus(result ? 'enabled' : 'private');
    } catch (e) {
      setSaved(null);
      setStatus('unknown');
      setError(String(e?.message || e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function enable() {
    if (busy || status !== 'private' || !rosterStorageLoaded) return;
    try {
      const payload = makeConnectProfile(profile, uid);
      Alert.alert('Create private Connect profile?', `Save your roster name, employee ID, hospital and time offset to your signed-in Firebase account?\n\n${payload.rosterName}\nEmployee ID: ${payload.employeeId}\nHospital: ${payload.hospital || 'Not set'}\n\nNo calendar or document is uploaded in this version. Your profile is not discoverable by colleagues.`, [
        {text:'Cancel', style:'cancel'},
        {text:'Create profile', onPress:()=>perform(()=>createConnectProfile(uid, {id:payload.employeeId,name:payload.rosterName,hospital:payload.hospital,offset:payload.offsetMinutes}))},
      ]);
    } catch (e) {setError(String(e?.message || e));}
  }
  function remove() {
    Alert.alert('Delete cloud profile?', 'This removes your private Connect profile from Firestore. Your local roster, alarms and Google account are unchanged. This action requires internet.', [
      {text:'Cancel',style:'cancel'},
      {text:'Delete profile',style:'destructive',onPress:()=>perform(async()=>{await removeConnectProfile(uid);return null;})},
    ]);
  }
  const matches = saved && String(profile.id ?? '').trim() === saved.employeeId && String(profile.name ?? '').trim() === saved.rosterName;
  return <View style={S.root}>
    <View style={S.hero}>
      <Users size={30} color="#A5DFD4" />
      <Text style={S.heroTitle}>NurseKaal Connect</Text>
      <Text style={S.heroBody}>Your shift. Your team.</Text>
      <Text style={S.heroBody}>Private profiles are available now. Colleagues, shared calendars and swap requests will follow.</Text>
    </View>
    <View style={S.card}>
      <View style={S.row}><ShieldCheck color="#087F75" size={23}/><Text style={S.title}>Private cloud profile</Text></View>
      {!authReady ? <ActivityIndicator color="#087F75"/> : !uid ? <>
        <Text style={S.body}>Sign in with Google to use Connect. Your existing personal schedule works without an account.</Text>
        <Action title="Open Google account settings" onPress={onOpenSettings}/>
      </> : <>
        <Text style={S.body}>Account: {account.email || account.name || 'Signed in'}</Text>
        <Text style={S.title}>{status === 'enabled' ? 'Private profile active' : status === 'private' ? 'Personal mode' : 'Cloud status not checked'}</Text>
        <Text style={S.body}>Only you can read this cloud profile. Schedule upload and sharing are not enabled in this mission.</Text>
        {saved && <>
          <Text style={S.label}>{saved.rosterName}</Text>
          <Text style={S.body}>Employee ID: {saved.employeeId}</Text>
          <Text style={S.body}>Hospital: {saved.hospital || 'Not set'}</Text>
          {!matches && <Text style={S.warning}>Cloud and local identities differ. Do not replace or link this profile until you verify the account.</Text>}
          {matches && <Text style={S.body}>Your saved identity matches this device.</Text>}
          <Action title="Delete private cloud profile" danger disabled={busy} onPress={remove}/>
        </>}
        {status === 'private' && <>
          <Text style={S.body}>Creating a profile is optional and uploads only your own roster name, employee ID, hospital and time offset.</Text>
          {!rosterStorageLoaded && <Text style={S.warning}>Local roster could not be loaded. Profile creation is disabled.</Text>}
          <Action title="Create private cloud profile" disabled={busy || !rosterStorageLoaded} onPress={enable}/>
        </>}
        <Action title={busy?'Contacting Firebase…':'Check cloud profile'} secondary disabled={busy} onPress={()=>perform(()=>readConnectProfile(uid))}/>
        {!!error && <Text accessibilityLiveRegion="polite" style={S.warning}>{error}</Text>}
      </>}
    </View>
    <View style={S.card}><View style={S.row}><Cloud color="#087F75" size={22}/><Text style={S.title}>Your privacy</Text></View>
      <Text style={S.body}>Original PDFs, screenshots, extracted evidence, clinical assignments and alarms remain on your phone. Signing out or resetting this device does not delete a cloud profile. Delete it here first if you want to remove it from Firestore.</Text>
    </View>
  </View>;
}
const S=StyleSheet.create({root:{gap:16},hero:{backgroundColor:'#103E45',padding:20,borderRadius:24,gap:10},heroTitle:{fontSize:26,fontWeight:'800',color:'#FFFFFF'},heroBody:{fontSize:14,lineHeight:21,color:'#C7DFDE'},card:{backgroundColor:'#FFFFFF',borderRadius:20,borderWidth:1,borderColor:'#E1E8ED',padding:16,gap:12},row:{flexDirection:'row',alignItems:'center',gap:10},title:{fontSize:17,fontWeight:'800',color:'#132E38',flexShrink:1},label:{fontSize:14,fontWeight:'700',color:'#132E38'},body:{fontSize:13,lineHeight:21,color:'#647985'},warning:{backgroundColor:'#FFF1D9',color:'#946018',padding:10,borderRadius:10,lineHeight:20},button:{minHeight:48,backgroundColor:'#087F75',padding:12,borderRadius:13,alignItems:'center',justifyContent:'center'},buttonText:{fontSize:14,fontWeight:'700',color:'#FFFFFF',textAlign:'center'},secondary:{backgroundColor:'#E4F5F0'},secondaryText:{color:'#087F75'},danger:{backgroundColor:'#FDECEE'},dangerText:{color:'#B42336'},disabled:{opacity:0.45}});
