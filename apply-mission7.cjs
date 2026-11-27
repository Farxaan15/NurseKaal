const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const app = path.join(root, 'App.js');
const manifest = path.join(root, 'android/app/src/main/AndroidManifest.xml');
const replaceOne = (text, re, replacement, label) => {
  const matches = [...text.matchAll(new RegExp(re.source, re.flags.replace('g', '') + 'g'))];
  if (matches.length !== 1) throw new Error(`${label}: expected 1 match, found ${matches.length}. No files changed.`);
  return text.replace(re, replacement);
};
let js = fs.readFileSync(app, 'utf8');
let xml = fs.readFileSync(manifest, 'utf8');
if (js.includes('syncBackgroundNotifications') || xml.includes('NurseKaalShiftRefreshReceiver')) {
  throw new Error('Mission 7 may already be installed. Inspect App.js and AndroidManifest.xml before retrying.');
}
if (!js.includes('rosterStorageLoaded') || !xml.includes('NurseKaalAlarmRecoveryReceiver')) {
  throw new Error('Mission 6 baseline not found. No files changed.');
}
js = replaceOne(js, /\bimport\s*\{\s*requestNotificationPermission,\s*syncShiftNotification,\s*notificationModuleAvailable,\s*\}\s*from\s*['"]\.\/src\/notifications['"];?/, `import {\n  requestNotificationPermission,\n  notificationModuleAvailable,\n} from './src/notifications';\nimport {syncBackgroundNotifications} from './src/backgroundNotifications';`, 'Notification imports');
js = replaceOne(js, /useEffect\(\(\) => \{\s*if \(!ready\) \{\s*return;\s*\}\s*const refresh = \(\) => \{[\s\S]*?syncShiftNotification\([\s\S]*?\}, \[\s*ready,\s*data\.shifts,\s*profile,\s*notificationStart,\s*notificationAlarm,\s*notificationCode,\s*notificationArea,\s*notificationTodayKey,\s*\]\);/, `useEffect(() => {\n  if (!rosterStorageLoaded) {\n    return;\n  }\n  const refresh = () => {\n    syncBackgroundNotifications(data.shifts, profile).catch(error => {\n      if (__DEV__) {\n        console.warn('[NurseKaal] Notification sync failed:', error.message);\n      }\n    });\n  };\n  refresh();\n  const subscription = AppState.addEventListener('change', state => {\n    if (state === 'active') {\n      refresh();\n    }\n  });\n  return () => subscription.remove();\n}, [\n  rosterStorageLoaded,\n  data.shifts,\n  profile,\n  notificationStart,\n  notificationAlarm,\n  notificationCode,\n  notificationArea,\n  notificationTodayKey,\n]);`, 'Foreground notification effect');
js = replaceOne(js, /const notificationNow = new Date\(\);[\s\S]*?const success\s*=\s*await syncShiftNotification\(\s*shift,\s*profile,\s*data\.shifts\[todayKey\],\s*\);/, `if (!rosterStorageLoaded) {\n          Alert.alert('Schedule unavailable', 'Your saved roster could not be loaded.');\n          return;\n        }\n        const success = await syncBackgroundNotifications(data.shifts, profile);`, 'Manual refresh');
// Preserve the Mission 6.1 disable correction, even if it was not applied locally.
js = replaceOne(js, /if \(profile\.notificationsEnabled\) \{\s*await editProfile\(\s*'notificationsEnabled',\s*(?:true|false),\s*\);\s*return;\s*\}/, `if (profile.notificationsEnabled) {\n          await editProfile('notificationsEnabled', false);\n          return;\n        }`, 'Disable notifications');
if (/\bsyncShiftNotification\b/.test(js)) throw new Error('Unexpected legacy notification reference. No files changed.');
xml = replaceOne(xml, /<\/application>/, `    <!-- Mission 7: silent notification refresh (not a ringing alarm) -->\n    <receiver\n        android:name=".NurseKaalShiftRefreshReceiver"\n        android:enabled="true"\n        android:exported="false"\n        android:directBootAware="false">\n        <intent-filter>\n            <action android:name="android.intent.action.TIME_SET" />\n            <action android:name="android.intent.action.TIMEZONE_CHANGED" />\n        </intent-filter>\n    </receiver>\n\n    </application>`, 'Manifest application');
// Write only after all anchors are checked. Git remains the rollback mechanism.
fs.writeFileSync(app, js, 'utf8');
fs.writeFileSync(manifest, xml, 'utf8');
console.log('Mission 7 App.js and manifest integration applied. Review git diff, then build.');
