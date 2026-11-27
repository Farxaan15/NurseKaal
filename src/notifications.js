
import {
  NativeModules,
  PermissionsAndroid,
  Platform,
} from 'react-native';

const {classify} = require('./engine');

const native =
  NativeModules.NurseKaalNotifications;

  console.log(
  '[NurseKaal] Notification module:',
  NativeModules.NurseKaalNotifications,
);

console.log(
  '[NurseKaal] Extraction module:',
  NativeModules.NurseKaalNative,
);

console.log(
  '[NurseKaal] Notification method:',
  typeof NativeModules.NurseKaalNotifications?.showNextShift,
);

export async function requestNotificationPermission() {

  if (Platform.OS !== 'android') {
    return false;
  }

  if (Number(Platform.Version) < 33) {
    return true;
  }

  const permission =
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;

  const granted =
    await PermissionsAndroid.check(permission);

  if (granted) {
    return true;
  }

  const result = await PermissionsAndroid.request(
    permission,
    {
      title: 'Never miss your next shift',

      message:
        'Allow NurseKaal to display your upcoming ' +
        'shift, duty assignment and live countdown.',

      buttonPositive: 'Allow',

      buttonNegative: 'Not now',
    },
  );

  return result ===
    PermissionsAndroid.RESULTS.GRANTED;
}

export async function syncShiftNotification(
  shift,
  profile,
  todayShift = null,
) {

  if (Platform.OS !== 'android' || !native) {
    return false;
  }

  if (
    !profile.notificationsEnabled ||
    !shift ||
    !Number.isFinite(shift.start) ||
    shift.start <= Date.now()
  ) {
    await native.clear();
    return false;
  }

  const definition = classify(
    shift.code,
    profile.codes,
  );

  const kind = definition.kind;

  if (!['day', 'night'].includes(kind)) {

    await native.clear();

    return false;
  }

  const todayStatus =
    todayShift?.confirmed
      ? classify(
          todayShift.code,
          profile.codes,
        ).kind
      : 'unknown';

  return native.showNextShift({

    start: shift.start,

    alarm: Number.isFinite(shift.alarm)
      ? shift.alarm
      : 0,

    kind,

    area: String(shift.area || ''),

    todayStatus,

    showArea:
      profile.showDutyInNotifications === true,

  });
}

export async function clearShiftNotification() {

  if (native) {
    return native.clear();
  }

  return false;
}

export function notificationModuleAvailable() {
  const module = NativeModules.NurseKaalNotifications;

  console.log(
    '[NurseKaal] Native diagnostics:',
    {
      notificationModule: typeof module,
      showNextShift: typeof module?.showNextShift,
      clear: typeof module?.clear,
      extractionModule:
        typeof NativeModules.NurseKaalNative,
    },
  );

  return Boolean(
    module &&
    typeof module.showNextShift === 'function'
  );
}
