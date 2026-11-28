import {AppAlert as Alert} from './NurseKaalAlert';
import React, {useRef, useState} from 'react';
import {NativeModules, StyleSheet, Text, TextInput, TouchableOpacity, View} from 'react-native';

export default function PrivacyReset() {
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const allowed = confirmation === 'ERASE' && !busy;
  function confirmReset() {
    if (!allowed || lock.current) return;
    Alert.alert('Permanently reset NurseKaal?', 'All local schedules and NurseKaal alarms will be lost. Set a backup alarm before continuing. The app will close. This cannot be undone.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Erase all app data', style: 'destructive', onPress: async () => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        try {
          const native = NativeModules.NurseKaalPrivacy;
          if (!native?.eraseLocalData) throw new Error('Install the updated Android build first.');
          const accepted = await native.eraseLocalData('ERASE');
          if (accepted !== true) throw new Error('Android did not accept the reset.');
          // Keep controls locked. Android owns process termination; do not write a new JS profile.
        } catch (error) {
          lock.current = false;
          setBusy(false);
          Alert.alert('Reset not confirmed', String(error?.message || error));
        }
      }},
    ], {cancelable: true});
  }
  return (
    <View style={S.root}>
      <Text style={S.title}>Reset this device</Text>
      <Text style={S.body}>Erases NurseKaal's saved profile, roster, imported copies and history, alarm preferences, local sign-in and app cache. Android also resets app permissions and notifications.</Text>
      <Text style={S.body}>Original files in WhatsApp or Downloads, your Google account and other apps are not deleted. This does not delete a server-side account.</Text>
      <Text style={S.warning}>All NurseKaal wake-up alarms will be removed. Keep a backup alarm and your original roster before proceeding.</Text>
      <Text style={S.label}>Type ERASE to continue</Text>
      <TextInput accessibilityLabel="Type ERASE to confirm reset" autoCapitalize="characters" autoCorrect={false} editable={!busy} value={confirmation} onChangeText={setConfirmation} placeholder="ERASE" placeholderTextColor="#647985" style={S.input} />
      <TouchableOpacity accessibilityRole="button" accessibilityState={{disabled: !allowed}} disabled={!allowed} onPress={confirmReset} style={[S.button, !allowed && S.disabled]}>
        <Text style={S.buttonText}>{busy ? 'Reset requested…' : 'Erase all NurseKaal data'}</Text>
      </TouchableOpacity>
    </View>
  );
}
const S = StyleSheet.create({
  root: {gap: 12}, title: {fontSize: 16, fontWeight: '700', color: '#173B3B', lineHeight: 22},
  body: {fontSize: 13, lineHeight: 19, color: '#4D6765'},
  warning: {fontSize: 13, lineHeight: 20, color: '#946018', backgroundColor: '#FFF1D9', borderRadius: 12, padding: 12},
  label: {fontSize: 14, fontWeight: '700', color: '#173B3B'},
  input: {borderWidth: 1, borderColor: '#B9CEC5', borderRadius: 13, minHeight: 48, paddingHorizontal: 12, color: '#173B3B', backgroundColor: '#F4F8F6', fontSize: 15},
  button: {backgroundColor: '#FDECEE', borderColor: '#F4CDD4', borderWidth: 0, borderRadius: 14, padding: 14, alignItems: 'center', minHeight: 48},
  disabled: {opacity: 0.45}, buttonText: {fontWeight: '800', color: '#B42336'},
});
