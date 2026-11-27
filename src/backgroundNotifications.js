import {NativeModules} from 'react-native';
const {buildShiftNotificationPlan} = require('./shiftNotificationPlan');

export async function syncBackgroundNotifications(shifts, profile) {
  const native = NativeModules.NurseKaalNotifications;
  if (!native || typeof native.syncNotificationPlan !== 'function') {
    throw new Error('Mission 7 notification module missing. Rebuild Android.');
  }
  // Widgets must stay independent of notification settings and permissions.
  try {
    if (typeof native.syncWidgetPlan === 'function') {
      const widgetPlan = buildShiftNotificationPlan(shifts, {
        ...profile,
        notificationsEnabled: true,
        showDutyInNotifications: false,
      });
      await native.syncWidgetPlan(JSON.stringify(widgetPlan));
    }
  } catch (error) {
    console.warn('[NurseKaal] Widget sync failed:', error.message);
  }
  const plan = buildShiftNotificationPlan(shifts, profile);
  return await native.syncNotificationPlan(JSON.stringify(plan));
}
