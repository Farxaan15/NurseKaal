import React from 'react';
import {Text, View, ActivityIndicator, StyleSheet} from 'react-native';
import {CalendarDays, ShieldCheck, AlarmClock, Settings, UserRound, Clock, Bell, LockKeyhole, Info} from 'lucide-react-native';
import {C, S, RADIUS, SHADOW} from '../ui/theme';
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
import RewardedAd from '../ads/RewardedAd';
// =====================================================================
// ALARM HANDLERS (logic unchanged)
// =====================================================================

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

// =====================================================================
// SMALL COMPONENTS (new, local to this screen)
// =====================================================================

// One of the three summary tiles inside the header card.
// A tile that needs attention (alarms or notifications off) turns amber.
function HeroStat({value, label, alert}) {
  return (
    <View style={[styles.heroStat, alert && styles.heroStatAlert]}>
      <Text
        style={[styles.heroStatValue, alert && styles.heroStatValueAlert]}
        numberOfLines={1}
        adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.heroStatLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

// Round badge: first letter of a name, or a person icon when there is none.
function InitialAvatar({name}) {
  const first = Array.from(String(name || '').trim())[0];
  return (
    <View
      style={styles.avatar}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {first ? (
        <Text style={styles.avatarText}>{first.toUpperCase()}</Text>
      ) : (
        <UserRound size={22} color={C.primaryDark} />
      )}
    </View>
  );
}

// Small green or grey pill for On / Off style states.
function StatePill({on, children}) {
  return (
    <View style={[styles.statePill, on ? styles.statePillOn : styles.statePillOff]}>
      <View style={[styles.stateDot, on ? styles.stateDotOn : styles.stateDotOff]} />
      <Text style={[styles.stateText, on ? styles.stateTextOn : styles.stateTextOff]}>
        {children}
      </Text>
    </View>
  );
}

// Soft panel for explanatory text, so long hints read as guidance, not clutter.
function NoteBox({children}) {
  return (
    <View style={styles.note}>
      <Info size={17} color={C.info} style={styles.noteIcon} />
      <Text style={[S.muted, styles.noteText]}>{children}</Text>
    </View>
  );
}

// =====================================================================
// SETTINGS SCREEN
// =====================================================================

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
  const alarmsOn = profile.autoRosterAlarms === true;
  const notificationsOn = !!profile.notificationsEnabled;
  const accountValue = !authReady ? '...' : account ? 'Signed in' : 'Local';

    return (
      <>
        {/* ---------- Header ---------- */}
        <View style={styles.headerCard}>
          <View style={styles.headerStrip} />

          <View style={styles.headerBody}>
            <Text style={styles.headerCaption}>Your preferences</Text>

            <View style={styles.headerMain}>
              <View style={styles.headerIcon}>
                <Settings size={30} color={C.primary} strokeWidth={2} />
              </View>

              <View style={styles.headerText}>
                <Text
                  style={styles.heroTitle}
                  accessibilityRole="header"
                  maxFontSizeMultiplier={1.3}>
                  Settings
                </Text>
                <Text style={styles.headerSub}>
                  Tap a section to manage your preferences.
                </Text>
              </View>
            </View>

            <View style={styles.heroStats}>
              <HeroStat value={alarmsOn ? 'On' : 'Off'} label="Roster alarms" alert={!alarmsOn} />
              <HeroStat value={notificationsOn ? 'On' : 'Off'} label="Notifications" alert={!notificationsOn} />
              <HeroStat value={accountValue} label="Account" />
            </View>
          </View>
        </View>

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
          <View style={styles.identityRow}>
            <InitialAvatar name={profile.name} />

            <View style={styles.identityBody}>
              <Text style={[S.label, styles.identityName]} numberOfLines={1}>
                {profile.name || 'Roster identity not set'}
              </Text>

              <View style={styles.idPill}>
                <Text style={styles.idPillText}>Employee ID: {profile.id || 'Not set'}</Text>
              </View>
            </View>
          </View>

          <Button
            secondary
            title={profile.id && profile.name ? 'Edit roster identity' : 'Set up roster identity'}
            onPress={openProfile}
          />

        </SettingsSection>


<SettingsSection title="Shift and wake-up settings" subtitle="Duty times and preparation time" icon={Clock}>

  {shiftSettings ? (

    <>

      <NoteBox>
        Customize your hospital's shift starting
        times using the 24-hour clock.
      </NoteBox>

      <View style={styles.fieldGroup}>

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

      </View>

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

      <View style={styles.statGroup}>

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

      </View>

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

  <NoteBox>
    Hospital time zone: UTC+3.
    Notification countdowns update automatically.
    Manage automatic ringing alarms in Settings.
  </NoteBox>

</SettingsSection>



<SettingsSection title="Test your alarm" subtitle="Check sound and lock-screen delivery" icon={AlarmClock}>

  <View style={[S.wakeAlarmHeader, styles.alarmHeader]}>

    <View style={[S.wakeAlarmIcon, styles.alarmIconBadge]}>
      <AlarmClock
        size={26}
        color={C.primary}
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

  <View style={[S.wakeAlarmInfo, styles.alarmInfo]}>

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

  <Text style={[S.wakeAlarmHint, styles.alarmHint]}>
    The test alarm uses your phone's alarm
    volume and works without internet.
  </Text>

</SettingsSection>




<SettingsSection title="Shift notifications" subtitle="Countdown and notification privacy" icon={Bell}>

  <NoteBox>
    See your next shift, live countdown and duty
    assignment without opening NurseKaal.
  </NoteBox>

  <View style={styles.statusRow}>

    <StatePill on={!!profile.notificationsEnabled}>
      {
        profile.notificationsEnabled
          ? 'Status: Enabled'
          : 'Status: Disabled'
      }
    </StatePill>

  </View>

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

  <NoteBox>
    Duty details are optional. Android lock-screen
    privacy settings control which information
    is visible when your phone is locked.
  </NoteBox>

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

    <View style={[S.row, styles.checking]}>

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

      <View style={styles.identityRow}>

        <InitialAvatar name={account.name || account.email} />

        <View style={styles.identityBody}>

          <View style={styles.signedPill}>
            <Text style={[S.label, styles.signedText, {color: C.success}]}>
              Signed in
            </Text>
          </View>

          {!!account.name && (

            <Text style={S.title}>
              {account.name}
            </Text>

          )}

          <Text style={S.muted} numberOfLines={1}>
            {account.email || account.uid}
          </Text>

        </View>

      </View>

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

      <NoteBox>
        You are not signed in.
        You can continue using your local
        nursing schedule without an account.
      </NoteBox>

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

  <NoteBox>
    Clinical assignments remain local. Cloud calendar sync is optional and uploads confirmed dates and codes only. Manage it in Team.
  </NoteBox>

</SettingsSection>
</ScrollAnchor>

        <SettingsSection title="Privacy" subtitle="Manage locally stored information" icon={LockKeyhole}>
          <NoteBox>Roster extraction is local. Optional cloud profiles and calendar sync use the internet. Device reset does not delete cloud data; delete the cloud calendar and profile in Team first if needed.</NoteBox>
          <PrivacyReset />
        </SettingsSection>


<RewardedAd
  title="Earn a NurseKaal Credit"
  description="Watch a short video to receive one NurseKaal credit."
  buttonText="Watch video · Earn 1 credit"
  onReward={reward => {
    console.log(
      '[NurseKaal] Reward received:',
      reward,
    );

    // FUTURE IMPLEMENTATION:
    // Save credit to user balance.
    // Unlock an optional feature.
  }}
/>


      </>



    );
}

// =====================================================================
// SCREEN STYLES (built from the shared theme tokens)
// =====================================================================

const styles = StyleSheet.create({
  // Header card
  headerCard: {
    backgroundColor: C.card,
    borderRadius: RADIUS.xxl,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
    ...SHADOW.card,
  },
  headerStrip: {
    height: 6,
    backgroundColor: C.primary,
  },
  headerBody: {
    padding: 16,
    gap: 14,
  },
  headerCaption: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
    color: C.primary,
  },
  headerMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  headerIcon: {
    width: 66,
    height: 66,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: C.primaryBorder,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  headerSub: {
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
    color: C.muted,
  },
  heroTitle: {
    flexShrink: 1,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 32,
    color: C.text,
  },
  heroStats: {
    flexDirection: 'row',
    gap: 8,
  },
  heroStat: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  heroStatAlert: {
    backgroundColor: C.warning,
    borderColor: C.warningBorder,
  },
  heroStatValue: {
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 25,
    color: C.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  heroStatValueAlert: {
    color: C.warningText,
  },
  heroStatLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: C.muted,
    textAlign: 'center',
  },

  // Avatar and identity rows (profile + account)
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  identityBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  identityName: {
    fontSize: 17,
    fontWeight: '800',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.primaryLight,
    borderWidth: 2,
    borderColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 21,
    fontWeight: '800',
    color: C.primaryDark,
  },
  idPill: {
    alignSelf: 'flex-start',
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  idPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: C.muted,
    fontVariant: ['tabular-nums'],
  },

  // Guidance notes
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: C.infoLight,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.infoBorder,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noteIcon: {
    marginTop: 1,
  },
  noteText: {
    flex: 1,
  },

  // Forms and stats
  fieldGroup: {
    gap: 11,
  },
  statGroup: {
    gap: 10,
  },

  // Alarm test
  alarmHeader: {
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  alarmIconBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alarmInfo: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.primaryBorder,
  },
  alarmHint: {
    textAlign: 'center',
  },

  // Notifications and account state
  statusRow: {
    flexDirection: 'row',
  },
  statePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statePillOn: {
    backgroundColor: C.successLight,
    borderColor: C.successBorder,
  },
  statePillOff: {
    backgroundColor: C.surfaceSoft,
    borderColor: C.border,
  },
  stateDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  stateDotOn: {
    backgroundColor: C.success,
  },
  stateDotOff: {
    backgroundColor: C.muted,
  },
  stateText: {
    fontSize: 13,
    fontWeight: '800',
  },
  stateTextOn: {
    color: C.success,
  },
  stateTextOff: {
    color: C.muted,
  },
  signedPill: {
    alignSelf: 'flex-start',
    backgroundColor: C.successLight,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: C.successBorder,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  signedText: {
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 17,
  },
  checking: {
    backgroundColor: C.surfaceSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
});