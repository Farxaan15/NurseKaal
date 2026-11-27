import {NativeModules} from 'react-native';
const {buildShiftNotificationPlan} = require('./shiftNotificationPlan');

export async function syncBackgroundNotifications(shifts, profile) {
  const native = NativeModules.NurseKaalNotifications;
  if (!native || typeof native.syncNotificationPlan !== 'function') {
    throw new Error('Mission 7 notification module missing. Rebuild Android.');
  }
  const plan = buildShiftNotificationPlan(shifts, profile);
  return await native.syncNotificationPlan(JSON.stringify(plan));
}
