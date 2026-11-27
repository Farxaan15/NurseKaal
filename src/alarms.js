
import {
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

function getAlarmModule() {
  return NativeModules.NurseKaalAlarms;
}

function requireAlarmModule() {
  const module = getAlarmModule();

  if (
    !module ||
    typeof module.scheduleTestAlarm !== 'function'
  ) {
    throw new Error(
      'Native alarm module unavailable. Rebuild the Android application.',
    );
  }

  return module;
}

export function alarmModuleAvailable() {
  const module = getAlarmModule();

  return Boolean(
    module &&
      typeof module.scheduleTestAlarm === 'function',
  );
}

export async function canScheduleAlarms() {
  if (Platform.OS !== 'android') {
    return false;
  }

  return requireAlarmModule()
    .canScheduleExactAlarms();
}

export async function requestAlarmAccess() {
  if (Platform.OS !== 'android') {
    return false;
  }

  return requireAlarmModule()
    .requestExactAlarmAccess();
}

export async function scheduleTestAlarm(
  seconds = 30,
) {
  const module = requireAlarmModule();

  if (
    Platform.OS === 'android' &&
    Number(Platform.Version) >= 33
  ) {
    const permission =
      PermissionsAndroid.PERMISSIONS
        .POST_NOTIFICATIONS;

    const granted =
      await PermissionsAndroid.check(
        permission,
      );

    if (!granted) {
      const result =
        await PermissionsAndroid.request(
          permission,
        );

      if (
        result !==
        PermissionsAndroid.RESULTS.GRANTED
      ) {
        throw new Error(
          'Notification permission is required.',
        );
      }
    }
  }

  return module.scheduleTestAlarm(
    Number(seconds),
  );
}

export async function cancelTestAlarm() {
  return requireAlarmModule()
    .cancelTestAlarm();
}


export async function requestFullScreenAlarmAccess() {
  if (Platform.OS !== 'android') {
    return false;
  }

  return requireAlarmModule()
    .requestFullScreenAlarmAccess();
}