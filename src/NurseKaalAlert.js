import React,{useSyncExternalStore} from 'react';
import {Alert as NativeAlert,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {AlertCircle,CheckCircle2,Info,ShieldAlert} from 'lucide-react-native';
const {createAlertQueue}=require('./alertQueue');
const queue=createAlertQueue();
export const AppAlert={alert:(title,message,buttons,options)=>{queue.push(title,message,buttons,options);},prompt:NativeAlert.prompt};
function invoke(callback){
 if(typeof callback!=='function')return;
 try{Promise.resolve(callback()).catch(()=>AppAlert.alert('Action unsuccessful','Please try again.'));}
 catch{AppAlert.alert('Action unsuccessful','Please try again.');}
}
export function NurseKaalAlertHost(){
 const item=useSyncExternalStore(queue.subscribe,queue.getSnapshot,queue.getSnapshot);
 if(!item)return null;
 const danger=item.buttons.some(b=>b.style==='destructive')||/^(delete|erase|remove|revoke|reset|leave|close|block)\b/i.test(item.title);
 const error=/\b(failed|error|unable|unavailable|invalid|cannot|could not)\b/i.test(item.title);
 const success=/\b(success|saved|complete[d]?|restored)\b/i.test(item.title)&&!error;
 const Icon=danger?ShieldAlert:error?AlertCircle:success?CheckCircle2:Info;
 const tone=danger||error?'#B42336':'#087F75';
 const finish=index=>{const result=queue.finish(item.id,index);if(result)invoke(result.callback);};
 return <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={()=>finish(null)}>
  <View style={S.overlay}>
   <Pressable accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={()=>finish(null)}/>
   <View accessibilityViewIsModal style={S.dialog}>
    <View style={[S.icon,danger||error?S.iconDanger:S.iconNormal]}><Icon size={29} color={tone}/></View>
    <Text accessibilityRole="header" style={S.title}>{item.title||'NurseKaal'}</Text>
    {!!item.message&&<ScrollView style={S.scroll} bounces={false} showsVerticalScrollIndicator><Text style={S.message} selectable>{item.message}</Text></ScrollView>}
    <View style={S.actions}>{item.buttons.map((b,i)=>{
      const cancel=b.style==='cancel'||/^cancel$/i.test(b.text);const red=b.style==='destructive'||(danger&&!cancel);
      return <Pressable key={`${item.id}-${i}`} accessibilityRole="button" onPress={()=>finish(i)} style={({pressed})=>[S.button,cancel?S.cancel:red?S.destructive:S.primary,pressed&&S.pressed]}><Text style={[S.buttonText,cancel&&S.cancelText]}>{b.text}</Text></Pressable>;
    })}</View>
   </View>
  </View>
 </Modal>;
}
const S=StyleSheet.create({overlay:{flex:1,backgroundColor:'rgba(18,45,43,0.52)',alignItems:'center',justifyContent:'center',padding:20},dialog:{width:'100%',maxWidth:420,maxHeight:'84%',backgroundColor:'#FCFEFD',borderRadius:24,padding:22,gap:12,elevation:8},icon:{width:54,height:54,borderRadius:18,alignItems:'center',justifyContent:'center'},iconNormal:{backgroundColor:'#DDEFE8'},iconDanger:{backgroundColor:'#FDECEE'},title:{fontSize:21,fontWeight:'800',color:'#173B3B'},message:{fontSize:15,lineHeight:23,color:'#4D6765'},scroll:{flexGrow:0,flexShrink:1},actions:{gap:8},button:{minHeight:48,padding:13,borderRadius:14,alignItems:'center',justifyContent:'center'},primary:{backgroundColor:'#087F75'},destructive:{backgroundColor:'#B42336'},cancel:{backgroundColor:'#E4EFEB'},pressed:{opacity:.74},buttonText:{color:'#FFFFFF',fontWeight:'800',fontSize:15,textAlign:'center'},cancelText:{color:'#173B3B'}});
