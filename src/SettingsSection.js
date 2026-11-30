import React, {useState} from 'react';
import {StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {ChevronDown, ChevronUp} from 'lucide-react-native';

export default function SettingsSection({title, subtitle, icon: Icon, children, initiallyExpanded = false}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const [visited, setVisited] = useState(initiallyExpanded);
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
  card: {backgroundColor:'#FCFEFD',borderWidth:0,borderColor:'#E1E8ED',borderRadius:18,overflow:'hidden'},
  header: {flexDirection:'row',alignItems:'center',gap:11,padding:14,minHeight:66},
  icon: {width:42,height:42,borderRadius:13,backgroundColor:'#DDEFE8',alignItems:'center',justifyContent:'center'},
  copy: {flex:1,gap:3},
  title: {fontSize:16,fontWeight:'700',color:'#173B3B'},
  subtitle: {fontSize:13,lineHeight:19,color:'#4D6765'},
  body: {borderTopWidth:1,borderTopColor:'#D5E4DE',padding:14,gap:10},
  hidden: {display:'none'},
});
