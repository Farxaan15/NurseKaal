import React,{useEffect,useState} from 'react';
import {Share,Text,View,TouchableOpacity,StyleSheet} from 'react-native';
import {AppAlert as Alert} from '../NurseKaalAlert';
export default function InvitationShare({code,expiresAt,busy,message,onRenew}){
 const [clock,setClock]=useState(Date.now());
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[]);
 const valid=typeof code==='string'&&/^\d{6}$/.test(code)&&expiresAt>clock;
 const share=async value=>{try{if(!valid||Date.now()>=expiresAt){Alert.alert('Code expired','Generate a new code first.');return;}await Share.share({message:value});}catch{Alert.alert('Sharing unavailable','Try again or copy the code from this screen.');}};
 return <View style={S.root}>{valid?<><Text selectable style={S.code}>{code}</Text><Text style={S.hint}>Expires in {Math.ceil((expiresAt-clock)/60000)} min. Send the instructions first, then share the code separately.</Text><TouchableOpacity accessibilityRole="button" style={S.button} disabled={busy} onPress={()=>share(message)}><Text style={S.label}>Share invitation message</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" style={S.button} disabled={busy} onPress={()=>share(code)}><Text style={S.label}>Share code only</Text></TouchableOpacity></>:<Text style={S.hint}>Generate a new six-digit invitation code.</Text>}<TouchableOpacity accessibilityRole="button" disabled={busy} style={S.button} onPress={onRenew}><Text style={S.label}>{valid?'Renew code':'Generate code'}</Text></TouchableOpacity></View>;
}
const S=StyleSheet.create({root:{gap:9},code:{fontSize:30,fontWeight:'800',letterSpacing:4,textAlign:'center',color:'#124B48'},hint:{fontSize:13,color:'#4D6765',lineHeight:19},button:{backgroundColor:'#DDEFE8',minHeight:48,borderRadius:13,alignItems:'center',justifyContent:'center',padding:10},label:{fontWeight:'700',color:'#065F58'}});
