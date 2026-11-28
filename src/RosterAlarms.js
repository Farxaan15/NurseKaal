import {AppAlert as Alert} from './NurseKaalAlert';
import React, {useEffect, useState} from 'react';
import {AppState, NativeModules, PermissionsAndroid, Platform, StyleSheet, Switch, Text, TouchableOpacity, View} from 'react-native';

const {buildRosterAlarmPlan} = require('./rosterAlarmPlan');

function bridge() {
  const native = NativeModules.NurseKaalAlarms;
  if (!native?.syncRosterAlarms) {
    throw new Error('Install the Mission 5 Android build first.');
  }
  return native;
}

export function useRosterAlarms(ready, shifts, profile) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!ready || Platform.OS !== 'android') {
      return undefined;
    }
    let alive = true;
    let sequence = 0;
    const refresh = async () => {
      const current = ++sequence;
      if (alive) {
        setSyncing(true);
        setError('');
      }
      try {
        const plan = buildRosterAlarmPlan(shifts, profile);
        const result = JSON.parse(await bridge().syncRosterAlarms(JSON.stringify(plan)));
        if (alive && current === sequence) {
          setStatus(result);
        }
      } catch (syncError) {
        if (alive && current === sequence) {
          setStatus(null);
          setError(String(syncError?.message || syncError));
        }
      } finally {
        if (alive && current === sequence) {
          setSyncing(false);
        }
      }
    };
    // Coalesce rapid setting edits, without a repeating JavaScript alarm timer.
    const timer = setTimeout(refresh, 350);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        clearTimeout(timer);
        refresh();
      }
    });
    return () => {
      alive = false;
      clearTimeout(timer);
      subscription.remove();
    };
  }, [ready, shifts, profile, revision]);

  return {status, error, syncing, refresh: () => setRevision(value => value + 1)};
}

async function verifyPermissions() {
  if (Platform.OS !== 'android') {
    throw new Error('Automatic roster alarms are available on Android.');
  }
  const native = bridge();
  if (Number(Platform.Version) >= 33) {
    const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
    const granted = await PermissionsAndroid.check(permission);
    if (!granted) {
      const result = await PermissionsAndroid.request(permission);
      if (result !== PermissionsAndroid.RESULTS.GRANTED) {
        throw new Error('Allow NurseKaal notifications in Android settings first.');
      }
    }
  }
  if (!(await native.canScheduleExactAlarms())) {
    await native.requestExactAlarmAccess();
    return false;
  }
  return true;
}

function localDateTime(epoch) {
  return new Date(epoch).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function RosterAlarmCard({enabled, state, onToggle}) {
  const [busy, setBusy] = useState(false);
  const {status, error, syncing, refresh} = state;
  const next = status?.next;

  async function toggle(value) {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      if (value && !(await verifyPermissions())) {
        Alert.alert('Alarms & reminders', 'Grant exact alarm access, then return and turn on automatic roster alarms again.');
        return;
      }
      const saved = await onToggle(value);
      if (saved === false) {
        throw new Error('The setting could not be saved.');
      }
    } catch (toggleError) {
      Alert.alert('Automatic alarms', String(toggleError?.message || toggleError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={S.card}>
      <View style={S.row}>
        <View style={S.flex}>
          <Text style={S.title}>Automatic roster alarms</Text>
          <Text style={S.body}>Wake up before confirmed working shifts.</Text>
        </View>
        <Switch
          value={enabled}
          disabled={busy}
          onValueChange={toggle}
          trackColor={{false: '#CBD5DC', true: '#8BC9BD'}}
          thumbColor={enabled ? '#087F75' : '#F4F7F8'}
          accessibilityLabel="Automatic roster alarms"
        />
      </View>
      <View style={S.panel}>
        <Text style={S.label}>
          {syncing ? 'Synchronizing…' : error ? 'Schedule not verified' : enabled && status?.enabled ? `${status.count} future alarm${status.count === 1 ? '' : 's'} scheduled` : enabled ? 'Waiting to synchronize' : 'Automatic alarms disabled'}
        </Text>
        {!syncing && !error && enabled && next ? (
          <View style={S.next}>
            <Text style={S.body}>Next wake-up alarm · {next.kind === 'night' ? 'Night duty' : next.kind === 'day' ? 'Day duty' : next.code}</Text>
            <Text style={S.time}>{localDateTime(next.triggerAt)}</Text>
            <Text style={S.body}>Duty starts {next.time} on {next.date} (hospital time)</Text>
            {next.state === 'snoozed' ? <Text style={S.body}>Snoozed alarm</Text> : null}
          </View>
        ) : null}
        {!syncing && !error && enabled && status?.overdue > 0 ? (
          <Text style={S.warning}>{status.overdue} upcoming shift(s) have an overdue alarm time. Check your duty schedule and set a backup alarm if needed.</Text>
        ) : null}
        {error ? <Text style={S.warning}>{error} Check permissions and synchronize again. Existing alarms may still be active.</Text> : null}
      </View>
      <Text style={S.body}>Uses your saved preparation time, ringtone, volume and snooze preferences. OFF days and unconfirmed shifts are skipped.</Text>
      <Text style={S.body}>After restarting your phone, unlock it once to restore future roster alarms. If you force-stop NurseKaal, reopen it and refresh the schedule. Alarms that became due during a restart are not replayed.</Text>
      <TouchableOpacity accessibilityRole="button" disabled={syncing || busy} style={S.button} onPress={refresh}>
        <Text style={S.buttonText}>Refresh alarm schedule</Text>
      </TouchableOpacity>
    </View>
  );
}

const S = StyleSheet.create({
  card: {backgroundColor: '#FCFEFD', borderRadius: 20, padding: 16, borderWidth: 0, borderColor: '#E1E8ED', gap: 10, elevation: 0, shadowOpacity: 0},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12},
  flex: {flex: 1, gap: 4},
  title: {fontSize: 16, fontWeight: '700', color: '#173B3B', lineHeight: 22},
  body: {fontSize: 13, lineHeight: 19, color: '#4D6765'},
  panel: {backgroundColor: '#DDEFE8', borderRadius: 13, padding: 13, gap: 8},
  label: {fontSize: 14, fontWeight: '700', color: '#065F58'},
  next: {gap: 5},
  time: {fontSize: 19, fontWeight: '800', color: '#132E38'},
  warning: {color: '#946018', fontSize: 13, lineHeight: 19},
  button: {borderWidth: 0, borderColor: '#B9D8D0', borderRadius: 12, padding: 12, alignItems: 'center', backgroundColor: '#DDEFE8', minHeight: 48},
  buttonText: {color: '#087F75', fontSize: 14, fontWeight: '700'},
});
