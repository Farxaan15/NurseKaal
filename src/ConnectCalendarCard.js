import {AppAlert as Alert} from './NurseKaalAlert';
import React,{useState} from 'react';
import {StyleSheet,Text,TouchableOpacity,View} from 'react-native';
const S=StyleSheet.create({card:{gap:8},title:{fontSize:16,fontWeight:'700',color:'#173B3B', lineHeight: 22},body:{fontSize:13,color:'#4D6765', lineHeight: 19},button:{backgroundColor:'#DDEFE8',padding:12,borderRadius:14,alignItems:'center', minHeight: 48, paddingVertical: 12, elevation: 0, shadowOpacity: 0},label:{fontWeight:'700',color:'#065F58', fontSize: 14},danger:{backgroundColor:'#FDECEE'},red:{color:'#B42336'},disabled:{opacity:.45}});
function Action({title,onPress,disabled,danger}){return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={[S.button,danger&&S.danger,disabled&&S.disabled]}><Text style={[S.label,danger&&S.red]}>{title}</Text></TouchableOpacity>;}
export default function ConnectCalendarCard({sync}){
 const [advanced,setAdvanced]=useState(false);
 const [reviewOpen,setReviewOpen]=useState(false);
 const closeReview=()=>setReviewOpen(false);
 const disabled=!sync.loaded||sync.busy;
 const confirm=(title,message,action)=>Alert.alert(title,message,[{text:'Cancel',style:'cancel'},{text:'Continue',onPress:()=>sync.run(action,sync.consentKey)}]);
 return <View style={S.card}><Text style={S.title}>{sync.busy?'Updating…':sync.hospitalChanged?'Hospital changed':sync.blocked?'Review needed':sync.enabled?'Automatic sync on':'Automatic sync off'}</Text><Text style={S.body}>{sync.localCount} local dates · {sync.cloudCount??'—'} last synchronized</Text>
 {sync.invalid&&<Text style={S.body}>Check your custom shift codes.</Text>}
 {sync.message&&!sync.invalid&&!sync.busy&&<Text style={S.body}>{sync.blocked?'Your schedules differ. Review before continuing.':sync.message.includes('synchronized')?'Calendar up to date.':'See your calendar or try again.'}</Text>}
 {sync.hospitalChanged?<Action title="Resume after hospital update" disabled={disabled||sync.invalid} onPress={()=>confirm('Resume calendar sync?','Keep your existing calendar revision and review any changes. Your schedule is not replaced.','resumeHospital')}/>:sync.enabled?<><Action title="Sync now" disabled={disabled} onPress={()=>sync.run('manual')}/><Action title="Pause sync" disabled={disabled} onPress={()=>sync.run('pause')}/></>:<Action title="Enable sync" disabled={disabled||sync.invalid} onPress={()=>confirm('Enable calendar sync?','Save your confirmed dates and codes online. Original documents, duty areas and private labels stay on this device. Do not enter patient details in codes.','enable')}/>}
 <Action title={advanced?"Hide calendar tools":"More calendar tools"} onPress={()=>{setAdvanced(v=>!v);closeReview();}}/>
 {advanced&&<>
 <Action title={reviewOpen?"Close online calendar review":"Review online calendar"} disabled={!reviewOpen&&disabled} onPress={()=>{if(reviewOpen){closeReview();return;}setReviewOpen(true);sync.run('preview');}}/>
 {reviewOpen&&!sync.busy&&sync.preview&&Object.entries(sync.preview).sort().map(([m,c])=><View key={m}><Text style={S.title}>{m}</Text><Text style={S.body}>{c.map((v,i)=>v?`${i+1}: ${v}`:null).filter(Boolean).join(' · ')}</Text></View>)}
 {reviewOpen&&!sync.busy&&!!sync.preview&&<Action title="Apply reviewed online changes" disabled={disabled||!sync.configured||sync.invalid||sync.hospitalChanged} onPress={()=>sync.run('reconcile',sync.consentKey)}/>}
 <Action title="Restore empty calendar" disabled={disabled||sync.configured||sync.invalid||sync.localCount!==0} onPress={()=>sync.run('restore')}/>
 {!sync.enabled&&sync.configured&&<Action title="Pause sync" disabled={disabled} onPress={()=>sync.run('pause')}/>}
 <Action title="Delete online calendar" danger disabled={disabled} onPress={()=>confirm('Delete online calendar?','Your local schedule stays on this device. Shared calendars will no longer show these dates.','delete')}/></>}</View>;
}
