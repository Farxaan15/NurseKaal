import {AppAlert as Alert} from './NurseKaalAlert';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, NativeModules, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {CheckCircle, AlertCircle, Info} from 'lucide-react-native';

function Action({title,onPress,disabled}) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} disabled={disabled} style={S.button}>
    <Text style={S.buttonText}>{title}</Text>
  </TouchableOpacity>;
}
function Row({title,value,level='info',target,onSettings}) {
  const Icon = level === 'ok' ? CheckCircle : level === 'warn' ? AlertCircle : Info;
  const color = level === 'ok' ? '#18794E' : level === 'warn' ? '#946018' : '#647985';
  return <View style={S.row}>
    <Icon size={19} color={color} />
    <View style={S.copy}>
      <Text style={S.label}>{title}</Text>
      <Text style={[S.value,{color}]}>{value}</Text>
    </View>
    {target && <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Open settings for '+title} onPress={()=>onSettings(target)} style={S.link}>
      <Text style={S.buttonText}>Settings</Text>
    </TouchableOpacity>}
  </View>;
}
export default function AlarmHealth({enabled,roster,onTest}) {
  const [health,setHealth] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const sequence = useRef(0);
  const refresh = useCallback(async()=>{
    const current = ++sequence.current;
    setBusy(true);
    setError('');
    try {
      const native = NativeModules.NurseKaalAlarmHealth;
      if (!native?.getHealth) { throw new Error('Native health module unavailable. Rebuild Android.'); }
      const result = await native.getHealth();
      if (current === sequence.current) { setHealth(result); }
    } catch (e) {
      if (current === sequence.current) { setHealth(null); setError(String(e?.message || e)); }
    } finally {
      if (current === sequence.current) { setBusy(false); }
    }
  },[]);


 const invalidateRequests = useCallback(() => {
  sequence.current += 1;
}, []);

useEffect(() => {
  refresh();

  const sub = AppState.addEventListener(
    'change',
    state => {
      if (state === 'active') {
        refresh();
      }
    },
  );

  return () => {
    sub.remove();
    invalidateRequests();
  };
}, [refresh, invalidateRequests]);

  async function openSettings(target) {
    try { await NativeModules.NurseKaalAlarmHealth.openSettings(target); }
    catch(e) { Alert.alert('Settings unavailable',String(e?.message || e)); }
  }
  const rows = health ? [
    {title:'Exact alarm access',value:health.exact?'Allowed':'Not allowed',level:health.exact?'ok':'warn',target:!health.exact?'exact':null},
    {title:'Full-screen alarms',value:health.fullScreen?'Allowed':'Not allowed',level:health.fullScreen?'ok':'warn',target:!health.fullScreen?'fullScreen':null},
    {title:'Notification access',value:health.notifications?'Granted':'Blocked',level:health.notifications?'ok':'warn',target:!health.notifications?'notifications':null},
    {title:'Wake-up notification channel',value:({enabled:'High importance',legacy:'Not required',not_created:'Not created yet; run a test alarm',blocked:'Blocked',low:'Reduced importance'})[health.channel] || 'Unknown',level:['enabled','legacy'].includes(health.channel)?'ok':health.channel==='not_created'?'info':'warn',target:['blocked','low'].includes(health.channel)?'channel':null},
    {title:'System alarm volume',value:health.maxVolume>0?`${Math.round(100*health.volume/health.maxVolume)}% (${health.volume}/${health.maxVolume})`:'Unavailable',level:health.volume>0?'ok':'warn',target:'sound'},
    {title:'Reboot recovery',value:health.bootConfigured?'Receiver configured; unlock required':'Not configured',level:health.bootConfigured?'ok':'warn'},
    {title:'Background execution',value:health.backgroundRestricted?'Restricted by Android':'No Android background restriction reported',level:health.backgroundRestricted?'warn':'ok',target:'battery'},
    {title:'Battery optimization',value:health.batteryExempt?'Exempt':'Standard optimization (not necessarily a problem)',level:'info',target:'battery'},
    {title:'Power saving mode',value:health.powerSaver?'On':'Off',level:health.powerSaver?'info':'ok'},
    {title:'Do Not Disturb',value:({0:'Unknown',1:'Off',2:'Priority only',3:'Total silence',4:'Alarms only'})[health.interruptionFilter] || 'Unknown',level:health.interruptionFilter===1?'ok':'info',target:'sound'},
  ] : [];
  const attention=rows.filter(row=>row.level==='warn').length;
  const status=roster?.status;
  const countKnown=enabled && !roster?.syncing && !roster?.error && status?.enabled === true && Number.isInteger(status?.count);
  const next=countKnown && status.next?.triggerAt>Date.now()?status.next:null;
  return <View style={S.container}>
    {busy && <ActivityIndicator color="#087F75" />}
    {!!error && <Text style={S.warning}>{error}</Text>}
    {health && <>
      <View style={S.summary}>
        <Text style={S.heading}>{attention ? `${attention} system check(s) need attention` : 'No blocking settings detected'}</Text>
        <Text style={S.value}>Checked {new Date(health.checkedAt).toLocaleTimeString()}. This does not guarantee alarm delivery.</Text>
      </View>
      {rows.map(row=><Row key={row.title} {...row} onSettings={openSettings} />)}
    </>}
    <Row title="Automatic roster alarms" value={!enabled?'Disabled':roster?.syncing?'Synchronizing…':roster?.error?'Schedule not verified':countKnown?`${status.count} reported by last native sync`:'Not verified'} level={!enabled?'info':countKnown && status.count>0?'ok':'warn'} />
    {!!roster?.error && <Text style={S.warning}>{roster.error}</Text>}
    {enabled && !roster?.syncing && !roster?.error && status?.overdue>0 && <Text style={S.warning}>{status.overdue} overdue wake-up time(s). Verify the roster and use a backup alarm.</Text>}
    {next && <View style={S.summary}><Text style={S.value}>Next reported wake-up (device time)</Text><Text style={S.heading}>{new Date(next.triggerAt).toLocaleString()}</Text></View>}
    <Text style={S.value}>The schedule count is the app's last native synchronization result, not a live Android AlarmManager inventory. Test sound and lock-screen delivery separately.</Text>
    <Action title="Run system health check" onPress={refresh} disabled={busy} />
    <Action title="Test alarm in 30 seconds" onPress={onTest} />
    <Text style={S.value}>After restarting, unlock your phone once. Force-stopping the app or leaving the phone powered off can prevent alarms. Keep a backup for critical duties.</Text>
  </View>;
}
const S=StyleSheet.create({
  container:{gap:10},row:{flexDirection:'row',alignItems:'center',gap:9,paddingVertical:6},copy:{flex:1,gap:2},
  label:{fontSize:14,fontWeight:'700',color:'#173B3B'},value:{fontSize:13,lineHeight:19,color:'#4D6765'},
  summary:{padding:12,borderRadius:13,backgroundColor:'#DDEFE8',gap:5},heading:{fontSize:15,fontWeight:'800',color:'#065F58'},
  button:{borderWidth:0,borderColor:'#B9D8D0',borderRadius:12,padding:12,alignItems:'center', backgroundColor: '#DDEFE8', minHeight: 48},
  link:{paddingVertical:10,paddingHorizontal:4},buttonText:{fontSize:14,fontWeight:'700',color:'#087F75'},warning:{fontSize:13,lineHeight:19,color:'#946018'},
});
