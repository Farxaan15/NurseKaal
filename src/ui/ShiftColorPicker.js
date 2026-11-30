import React, {useState} from 'react';
import {View, Text, TouchableOpacity, StyleSheet} from 'react-native';
import {Check, Palette, ChevronDown, ChevronUp} from 'lucide-react-native';
import {C, S} from './theme';
import {Button, Field} from './components';
const {validColor, contrast} = require('../calendarColors');
const PALETTE = ['#087E89','#57449B','#216B46','#295DA8','#946116','#AC4B19','#536273','#B42336','#DC6B9D','#D8B4FE','#FACC15','#A7F3D0','#111827','#F1F5F9'];

export default function ShiftColorPicker({color, defaultColor, onChange}) {
  const [open, setOpen] = useState(false);
  const [hex, setHex] = useState('');
  const custom = validColor(color);
  const current = custom ? color.toUpperCase() : defaultColor;
  const choose = value => {
    if (!validColor(value)) return;
    onChange(value.toUpperCase());
    setHex('');
  };
  return <View style={P.root}>
    <TouchableOpacity accessibilityRole="button" accessibilityState={{expanded: open}} onPress={() => setOpen(value => !value)} style={P.header}>
      <Palette size={21} color={C.primary}/>
      <View style={S.flexOne}><Text style={S.label}>Personal color</Text><Text style={S.muted}>{custom ? 'Custom color for this date' : 'Use calendar default'}</Text></View>
      <View style={[P.dot, {backgroundColor: current}]}/>
      {open ? <ChevronUp size={18} color={C.muted}/> : <ChevronDown size={18} color={C.muted}/>}
    </TouchableOpacity>
    {open && <>
      <Text style={S.muted}>Only this date changes. Save the shift to keep your color. Alarms and shared calendars are unchanged.</Text>
      <View style={[P.preview, {backgroundColor: current}]}><Text style={[S.label, {color: contrast(current)}]}>Color preview</Text></View>
      <View style={S.wrap}>{PALETTE.map(value => <TouchableOpacity key={value} accessibilityRole="button" accessibilityLabel={`Color ${value}`} accessibilityState={{selected: custom && current === value}} onPress={() => choose(value)} style={[P.swatch,{backgroundColor: value}]}>{custom && current === value && <Check size={22} color={contrast(value)}/>}</TouchableOpacity>)}</View>
      <Field label="Custom color" value={hex} onChangeText={setHex} placeholder="#RRGGBB" autoCapitalize="characters" autoCorrect={false} maxLength={7}/>
      <Button secondary title="Apply custom color" disabled={!validColor(hex)} onPress={() => choose(hex)}/>
      <Button secondary title="Restore calendar default" disabled={!custom} onPress={() => {onChange('');setHex('');}}/>
    </>}
  </View>;
}
const P = StyleSheet.create({
  root: {gap: 10, padding: 12, borderRadius: 14, backgroundColor: C.background},
  header: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48},
  dot: {width: 25, height: 25, borderRadius: 8, borderWidth: 1, borderColor: C.borderStrong},
  preview: {padding: 12, borderRadius: 12, alignItems: 'center'},
  swatch: {width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.borderStrong, alignItems: 'center', justifyContent: 'center'},
});
