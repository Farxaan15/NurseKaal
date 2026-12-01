import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ActivityIndicator, AppState, Linking, Modal, NativeModules, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {getFunctions, httpsCallable} from '@react-native-firebase/functions';
import {SafeAreaView} from 'react-native-safe-area-context';
import {C} from './ui/theme';
const {validMinimum, parseCachedMinimum, updateRequired, nextMinimum} = require('./versionPolicy');

const CACHE = 'nursekaal.release.minimum.android.v1';
const STORE = 'market://details?id=com.nursekaal';
const WEB_STORE = 'https://play.google.com/store/apps/details?id=com.nursekaal';

function bounded(work, ms) {
  let timer;
  return Promise.race([
    Promise.resolve().then(work),
    new Promise((_, reject) => {timer = setTimeout(() => reject(Error('Timed out')), ms);}),
  ]).finally(() => clearTimeout(timer));
}

export default function UpdateGate({renderApp, alertHost}) {
  const [initialCheck, setInitialCheck] = useState(Platform.OS === 'android');
  const [required, setRequired] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState('');
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const minimum = useRef(null);
  const installed = useRef(null);

  const check = useCallback(async () => {
    if (Platform.OS !== 'android' || inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    setMessage('');
    try {
      if (installed.current === null) {
        const code = await bounded(() => NativeModules.NurseKaalNative.getInstalledVersionCode(), 2000);
        if (!validMinimum(code) || code === 0) throw Error('Version unavailable');
        installed.current = code;
      }
      if (minimum.current === null) {
        try {
          const value = await bounded(() => AsyncStorage.getItem(CACHE), 1500);
          minimum.current = parseCachedMinimum(value);
        } catch { /* No verified cached policy available. */ }
      }
      if (mounted.current) {
        const blocked = updateRequired(installed.current, minimum.current);
        setRequired(blocked);
        if (blocked) setInitialCheck(false);
      }
      const response = await bounded(() => httpsCallable(getFunctions(), 'nursekaalVersionPolicy')({}), 6000);
      if (!validMinimum(response?.data?.minimumVersionCode)) throw Error('Invalid policy');
      minimum.current = nextMinimum(minimum.current, response.data);
      if (mounted.current) setRequired(updateRequired(installed.current, minimum.current));
      try {
        await bounded(() => AsyncStorage.setItem(CACHE, String(minimum.current)), 1500);
      } catch { /* Enforce the verified policy in memory even if storage fails. */ }
    } catch {
      // Unreachable server must not override a previously verified minimum.
      if (mounted.current) {
        setRequired(updateRequired(installed.current, minimum.current));
        setMessage('Could not refresh the update status. Check your internet connection and try again.');
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) {
        setInitialCheck(false);
        setChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    check();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') check();
    });
    return () => {mounted.current = false; listener.remove();};
  }, [check]);

  const openStore = async () => {
    setMessage('');
    try { await Linking.openURL(STORE); }
    catch {
      try { await Linking.openURL(WEB_STORE); }
      catch { setMessage('Could not open Google Play. Open the Play Store and search for NurseKaal.'); }
    }
  };

  const blocked = initialCheck || required;
  return (
    <>
      <View style={styles.app} importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={blocked}>
        {renderApp(blocked)}
        {!blocked ? alertHost : null}
      </View>
      <Modal visible={blocked} animationType="none" presentationStyle="fullScreen" onRequestClose={() => {}}>
        <SafeAreaView style={styles.safe}>
          <ScrollView contentContainerStyle={styles.center}>
            <View style={styles.mark}><Text style={styles.markText}>NK</Text></View>
            <Text style={styles.brand}>NurseKaal</Text>
            {initialCheck ? (
              <>
                <ActivityIndicator size="large" color={C.primary} />
                <Text style={styles.body}>Checking for updates…</Text>
              </>
            ) : (
              <>
                <Text style={styles.heading} accessibilityRole="header">Update required</Text>
                <Text style={styles.body}>A newer version of NurseKaal is required. Update through Google Play to continue using the app.</Text>
                <Text style={styles.body}>Your saved calendar is not deleted by this update screen.</Text>
                <Pressable accessibilityRole="button" onPress={openStore} style={styles.primary}>
                  <Text style={styles.primaryText}>Update now</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{disabled: checking}} disabled={checking} onPress={check} style={styles.secondary}>
                  <Text style={styles.secondaryText}>{checking ? 'Checking…' : 'Check again'}</Text>
                </Pressable>
                {message ? <Text style={styles.body} accessibilityLiveRegion="polite">{message}</Text> : null}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  app: {flex: 1},
  safe: {flex: 1, backgroundColor: '#EDF4F1'},
  center: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 26, gap: 18},
  mark: {width: 82, height: 82, borderRadius: 24, backgroundColor: '#124B48', alignItems: 'center', justifyContent: 'center'},
  markText: {color: '#FFFFFF', fontSize: 28, fontWeight: '800'},
  brand: {color: '#087F75', fontSize: 24, fontWeight: '800'},
  heading: {color: '#173B3B', fontSize: 28, fontWeight: '800', textAlign: 'center'},
  body: {color: '#4D6765', fontSize: 16, lineHeight: 24, textAlign: 'center', maxWidth: 420},
  primary: {alignSelf: 'stretch', backgroundColor: '#087F75', borderRadius: 14, padding: 16, alignItems: 'center'},
  primaryText: {color: '#FFFFFF', fontSize: 17, fontWeight: '800'},
  secondary: {alignSelf: 'stretch', backgroundColor: '#DDEFE8', borderRadius: 14, padding: 14, alignItems: 'center'},
  secondaryText: {color: '#065F58', fontSize: 16, fontWeight: '700'},
});
