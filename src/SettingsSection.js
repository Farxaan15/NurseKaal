import React, {useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {ChevronDown, ChevronUp} from 'lucide-react-native';

export default function SettingsSection({title, subtitle, icon: Icon, children}) {
  const [expanded, setExpanded] = useState(false);
  const [visited, setVisited] = useState(false);
  function toggle() {
    if (!expanded) { setVisited(true); }
    setExpanded(value => !value);
  }
  return (
    <View style={S.card}>
      <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded}}
        accessibilityLabel={title} onPress={toggle} activeOpacity={0.75} style={S.header}>
        <View style={S.icon}><Icon size={21} color="#087F75" /></View>
        <View style={S.copy}>
          <Text style={S.title}>{title}</Text>
          <Text style={S.subtitle}>{subtitle}</Text>
        </View>
        {expanded ? <ChevronUp size={20} color="#647985" /> : <ChevronDown size={20} color="#647985" />}
      </TouchableOpacity>
      {visited && <View style={[S.body, !expanded && S.hidden]}
        importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        accessibilityElementsHidden={!expanded}>
        {children}
      </View>}
    </View>
  );
}
const S = StyleSheet.create({
  card: {backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E1E8ED',borderRadius:19,overflow:'hidden'},
  header: {flexDirection:'row',alignItems:'center',gap:11,padding:14,minHeight:72},
  icon: {width:42,height:42,borderRadius:13,backgroundColor:'#E4F5F0',alignItems:'center',justifyContent:'center'},
  copy: {flex:1,gap:3},
  title: {fontSize:15,fontWeight:'800',color:'#132E38'},
  subtitle: {fontSize:12,lineHeight:17,color:'#647985'},
  body: {borderTopWidth:1,borderTopColor:'#E1E8ED',padding:13,gap:12},
  hidden: {display:'none'},
});
