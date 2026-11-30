import React from 'react';
import {Text, View, ActivityIndicator} from 'react-native';
import {CalendarDays, ShieldCheck, AlarmClock, Settings, UserRound, Clock, Bell, LockKeyhole} from 'lucide-react-native';
import {C, S} from '../ui/theme';
import {Button, Field, Stat} from '../ui/components';
import {QUICK_CODES} from '../ui/rosterConstants';
import {normalizeCode} from '../ui/rosterPresentation';
import CalendarColorSettings from '../CalendarColorSettings';
import AlarmHealth from '../AlarmHealth';
import {RosterAlarmCard} from '../RosterAlarms';
import AlarmPreferences from '../AlarmPreferences';
import SettingsSection from '../SettingsSection';
import ScrollAnchor from '../ui/ScrollAnchor';
import PrivacyReset from '../PrivacyReset';
import {AppAlert as Alert} from '../NurseKaalAlert';
import {login, logout} from '../auth';
import {clearTeamAlertsOnLogout} from '../teamApi';
import {requestNotificationPermission, notificationModuleAvailable} from '../notifications';
import {syncBackgroundNotifications} from '../backgroundNotifications';
import {alarmModuleAvailable, canScheduleAlarms, requestAlarmAccess, scheduleTestAlarm, cancelTestAlarm, requestFullScreenAlarmAccess} from '../alarms';

async function handleFullScreenAlarmAccess() {
  try {
    const allowed =
      await requestFullScreenAlarmAccess();

    if (allowed) {
      Alert.alert(
        'Full-screen alarms enabled',
        'NurseKaal has permission to display alarms over the lock screen.',
      );
    }
  } catch (fullScreenError) {
    Alert.alert(
      'Alarm permission',
      String(
        fullScreenError?.message ||
          fullScreenError,
      ),
    );
  }
}


async function handleTestAlarm() {
  try {
    if (!alarmModuleAvailable()) {
      Alert.alert(
        'Alarm module unavailable',
        'Rebuild the Android application first.',
      );

      return;
    }

    const allowed =
      await canScheduleAlarms();

    if (!allowed) {
      Alert.alert(
        'Allow wake-up alarms',

        'NurseKaal needs Android Alarms & reminders access to ring at the correct time. Enable access, return to NurseKaal and press Test alarm again.',

        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Open settings',

            onPress: async () => {
              try {
                await requestAlarmAccess();
              } catch (permissionError) {
                Alert.alert(
                  'Permission error',
                  String(permissionError),
                );
              }
            },
          },
        ],
      );

      return;
    }

    const triggerAt =
      await scheduleTestAlarm(30);

    const timeText =
      new Date(triggerAt)
        .toLocaleTimeString(
          'en-US',
          {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          },
        );

    Alert.alert(
      'Test alarm scheduled',

      `Your alarm will ring at ${timeText}.\n\nLock your phone now to test the sound and vibration.`,
    );

  } catch (alarmError) {
    Alert.alert(
      'Alarm error',
      String(
        alarmError?.message ||
        alarmError,
      ),
    );
  }
}

async function handleCancelTestAlarm() {
  try {
    await cancelTestAlarm();

    Alert.alert(
      'Alarm cancelled',
      'The test alarm has been stopped.',
    );

  } catch (cancelError) {
    Alert.alert(
      'Alarm error',
      String(cancelError),
    );
  }
}

export default function SettingsScreen({
  scrollRef,
  openGoogleAccount,
  profile,
  data,
  editProfile,
  rosterAlarms,
  commit,
  openProfile,
  shiftSettings,
  setShiftSettings,
  shiftSettingsSaving,
  saveShiftSettings,
  rosterStorageLoaded,
  authReady,
  account,
  authBusy,
  setAuthBusy,
}) {
    return (
      <>
        <Text style={S.heading}>Settings</Text>
        <Text style={S.muted}>Tap a section to manage your preferences.</Text>
        <SettingsSection title="Calendar colors" subtitle="Personalize duties and shift codes" icon={CalendarDays}>
          <CalendarColorSettings colors={profile.calendarColors||{}} codes={[...new Set([...QUICK_CODES,...Object.keys(profile.codes||{}),...Object.values(data.shifts).map(r=>normalizeCode(r.code)).filter(Boolean)])]} onSave={colors=>editProfile('calendarColors',colors)} />
        </SettingsSection>
        <SettingsSection title="Alarm health" subtitle="Check permissions and alarm readiness" icon={ShieldCheck}>
          <AlarmHealth enabled={profile.autoRosterAlarms === true} roster={rosterAlarms} onTest={handleTestAlarm} />
        </SettingsSection>

        <SettingsSection title="Automatic roster alarms" subtitle={profile.autoRosterAlarms === true ? "Enabled · Manage wake-up alarms" : "Disabled · Manage wake-up alarms"} icon={AlarmClock}>
        <RosterAlarmCard
          enabled={profile.autoRosterAlarms === true}
          state={rosterAlarms}
          onToggle={enabled =>
            commit({
              ...data,
              profile: {
                ...profile,
                autoRosterAlarms: enabled,
              },
            })
          }
        />

        </SettingsSection>

        <SettingsSection title="Alarm preferences" subtitle="Ringtone, volume, vibration and snooze" icon={Settings}>
          <AlarmPreferences />
        </SettingsSection>

        <SettingsSection title="Your profile" subtitle="Document imports only" icon={UserRound}>
          <Text style={S.label}>{profile.name || 'Roster identity not set'}</Text>

          <Text style={S.muted}>Employee ID: {profile.id || 'Not set'}</Text>

          <Button
            secondary
            title={profile.id && profile.name ? 'Edit roster identity' : 'Set up roster identity'}
            onPress={openProfile}
          />

        </SettingsSection>

       
<SettingsSection title="Shift and wake-up settings" subtitle="Duty times and preparation time" icon={Clock}>

  {shiftSettings ? (

    <>

      <Text style={S.muted}>
        Customize your hospital's shift starting
        times using the 24-hour clock.
      </Text>

      <Field
        label="Day shift starts"
        value={shiftSettings.dayStart}
        onChangeText={dayStart =>
          setShiftSettings(previous => ({
            ...previous,
            dayStart,
          }))
        }
        placeholder="07:00"
        maxLength={5}
        editable={!shiftSettingsSaving}
      />

      <Field
        label="Night shift starts"
        value={shiftSettings.nightStart}
        onChangeText={nightStart =>
          setShiftSettings(previous => ({
            ...previous,
            nightStart,
          }))
        }
        placeholder="19:00"
        maxLength={5}
        editable={!shiftSettingsSaving}
      />

      <Field
        label="Wake-up lead time (minutes)"
        value={shiftSettings.lead}
        onChangeText={lead =>
          setShiftSettings(previous => ({
            ...previous,
            lead,
          }))
        }
        keyboardType="number-pad"
        editable={!shiftSettingsSaving}
      />

      <Button
        title={
          shiftSettingsSaving
            ? 'Saving...'
            : 'Save shift preferences'
        }
        disabled={shiftSettingsSaving}
        onPress={saveShiftSettings}
      />

      <Button
        secondary
        title="Restore defaults"
        disabled={shiftSettingsSaving}
        onPress={() =>
          setShiftSettings({
            dayStart: '07:00',
            nightStart: '19:00',
            lead: '90',
          })
        }
      />

      <Button
        secondary
        title="Cancel"
        disabled={shiftSettingsSaving}
        onPress={() => setShiftSettings(null)}
      />

    </>

  ) : (

    <>

      <View style={S.row}>

        <Stat
          label="Day starts"
          value={profile.dayStart || '07:00'}
        />

        <Stat
          label="Night starts"
          value={profile.nightStart || '19:00'}
        />

      </View>

      <Stat
        label="Wake-up preparation"
        value={`${profile.lead ?? 90} min`}
      />

      <Button
        secondary
        title="Edit shift preferences"
        onPress={() =>
          setShiftSettings({
            dayStart:
              profile.dayStart || '07:00',

            nightStart:
              profile.nightStart || '19:00',

            lead:
              String(profile.lead ?? 90),
          })
        }
      />

    </>

  )}

  <Text style={S.muted}>
    Hospital time zone: UTC+3.
    Notification countdowns update automatically.
    Manage automatic ringing alarms in Settings.
  </Text>

</SettingsSection>



<SettingsSection title="Test your alarm" subtitle="Check sound and lock-screen delivery" icon={AlarmClock}>

  <View style={S.wakeAlarmHeader}>

    <View style={S.wakeAlarmIcon}>
      <AlarmClock
        size={26}
        color="#087F75"
        strokeWidth={2}
      />
    </View>

    <View style={S.flexOne}>

     <Text style={S.title}>
      Native alarm test
    </Text>

      <Text style={S.muted}>
        Native Android alarm system
      </Text>

    </View>

  </View>

  <View style={S.wakeAlarmInfo}>

    <Text style={S.wakeAlarmInfoText}>
      Test your alarm sound and vibration
      before enabling automatic roster alarms.
    </Text>

  </View>




  <Button
    title="Enable full-screen alarms"
    secondary
    onPress={handleFullScreenAlarmAccess}
  />


  <Button
    title="Test alarm in 30 seconds"
    onPress={handleTestAlarm}
  />

  <Button
    title="Cancel or stop test alarm"
    secondary
    onPress={handleCancelTestAlarm}
  />

  <Text style={S.wakeAlarmHint}>
    The test alarm uses your phone's alarm
    volume and works without internet.
  </Text>

</SettingsSection>

     


<SettingsSection title="Shift notifications" subtitle="Countdown and notification privacy" icon={Bell}>

  <Text style={S.muted}>
    See your next shift, live countdown and duty
    assignment without opening NurseKaal.
  </Text>

  <Text style={S.label}>
    {
      profile.notificationsEnabled
        ? 'Status: Enabled'
        : 'Status: Disabled'
    }
  </Text>

  <Button
    title={
      profile.notificationsEnabled
        ? 'Disable shift notifications'
        : 'Enable shift notifications'
    }
    secondary={profile.notificationsEnabled}
    onPress={async () => {

      try {
          if (profile.notificationsEnabled) {
          await editProfile('notificationsEnabled', false);
          return;
        }

        if (!notificationModuleAvailable()) {

          Alert.alert(
            'Notification module unavailable',
            'Rebuild the Android application.',
          );

          return;
        }

        const allowed =
          await requestNotificationPermission();

        if (!allowed) {

          Alert.alert(
            'Permission required',
            'Enable NurseKaal notifications ' +
            'in Android settings.',
          );

          return;
        }

        editProfile(
          'notificationsEnabled',
          true,
        );

      } catch (error) {

        Alert.alert(
          'Notification error',
          String(error),
        );
      }
    }}
  />

  <Button
    secondary
    title={
      profile.showDutyInNotifications
        ? 'Hide duty assignment'
        : 'Show duty assignment'
    }
    onPress={() =>

      editProfile(
        'showDutyInNotifications',
        !profile.showDutyInNotifications,
      )

    }
  />

  <Text style={S.muted}>
    Duty details are optional. Android lock-screen
    privacy settings control which information
    is visible when your phone is locked.
  </Text>

  <Button
    secondary
    title="Refresh next shift notification"
    onPress={async () => {

      try {

        if (!notificationModuleAvailable()) {

          Alert.alert(
            'Module unavailable',
            'Install the updated Android build.',
          );

          return;
        }

       if (!rosterStorageLoaded) {
          Alert.alert('Schedule unavailable', 'Your saved roster could not be loaded.');
          return;
        }
        const success = await syncBackgroundNotifications(data.shifts, profile);

        Alert.alert(
          success
            ? 'Notification updated'
            : 'No notification displayed',

          success
            ? 'Check your notification panel.'
            : 'Check notification permissions, ' +
              'settings and your upcoming schedule.',
        );

      } catch (error) {

        Alert.alert(
          'Notification error',
          String(error),
        );
      }
    }}
  />

</SettingsSection>


          
<ScrollAnchor scrollRef={scrollRef} enabled={openGoogleAccount}>
<SettingsSection title="Google account" subtitle="Manage your sign-in" icon={UserRound} initiallyExpanded={openGoogleAccount}>

  {!authReady ? (

    <View style={S.row}>

      <ActivityIndicator
        size="small"
        color={C.primary}
      />

      <Text style={S.muted}>
        Checking your account...
      </Text>

    </View>

  ) : account ? (

    <>

      <Text style={{
        ...S.label,
        color: C.success,
      }}>
        Signed in
      </Text>

      {!!account.name && (

        <Text style={S.title}>
          {account.name}
        </Text>

      )}

      <Text style={S.muted}>
        {account.email || account.uid}
      </Text>

      <Button
        secondary
        danger
        disabled={authBusy}
        title={
          authBusy
            ? 'Signing out...'
            : 'Sign out'
        }
        onPress={async () => {

          setAuthBusy(true);

          try {

            await clearTeamAlertsOnLogout(account?.uid);
            await logout();

          } catch (error) {

            Alert.alert(
              'Sign-out failed',
              error.message || String(error),
            );

          } finally {

            setAuthBusy(false);
          }
        }}
      />

    </>

  ) : (

    <>

      <Text style={S.muted}>
        You are not signed in.
        You can continue using your local
        nursing schedule without an account.
      </Text>

      <Button
        disabled={authBusy}
        title={
          authBusy
            ? 'Signing in...'
            : 'Sign in with Google'
        }
        onPress={async () => {

          setAuthBusy(true);

          try {

            await login();

          } catch (error) {

            Alert.alert(
              'Sign-in failed',
              error.message || String(error),
            );

          } finally {

            setAuthBusy(false);
          }
        }}
      />

    </>

  )}

  <Text style={S.muted}>
    Clinical assignments remain local. Cloud calendar sync is optional and uploads confirmed dates and codes only. Manage it in Team.
  </Text>

</SettingsSection>
</ScrollAnchor>

        <SettingsSection title="Privacy" subtitle="Manage locally stored information" icon={LockKeyhole}>
          <Text style={S.muted}>Roster extraction is local. Optional cloud profiles and calendar sync use the internet. Device reset does not delete cloud data; delete the cloud calendar and profile in Team first if needed.</Text>
          <PrivacyReset />
        </SettingsSection>
      </>
    );
}
