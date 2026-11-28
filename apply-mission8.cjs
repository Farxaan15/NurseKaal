const fs = require('node:fs');
const path = require('node:path');
const base = __dirname;
const names = [
  'android/app/src/main/AndroidManifest.xml',
  'android/app/src/main/java/com/nursekaal/ShiftNotificationModule.kt',
  'src/backgroundNotifications.js',
];
const files = names.map(name => path.join(base, name));
const originals = files.map(f => fs.readFileSync(f, 'utf8'));
let [xml, kt, js] = originals;
const markers = [xml.includes('.NurseKaalWidgetProvider'), kt.includes('fun syncWidgetPlan('), js.includes('native.syncWidgetPlan(')];
if (markers.every(Boolean)) { console.log('Mission 8 already applied. No changes.'); process.exit(0); }
if (markers.some(Boolean)) throw new Error('Partial Mission 8 integration detected. No files changed.');
if (!xml.includes('NurseKaalShiftRefreshReceiver') || !xml.includes('RECEIVE_BOOT_COMPLETED') ||
    !kt.includes('fun syncNotificationPlan(') || !js.includes('native.syncNotificationPlan(JSON.stringify(plan))')) {
  throw new Error('Expected Mission 7 baseline not found. No files changed.');
}
function replaceOne(text, re, replacement) {
  const matches = [...text.matchAll(new RegExp(re.source, 'g'))];
  if (matches.length !== 1) throw new Error('Expected exactly one integration anchor: ' + re);
  return text.replace(re, replacement);
}
xml = replaceOne(xml, /<\/application>/, `    <!-- Mission 8: native home-screen schedule widget -->
    <receiver android:name=".NurseKaalWidgetProvider" android:label="NurseKaal - Next duty"
        android:exported="false" android:directBootAware="false">
        <intent-filter>
            <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            <action android:name="android.intent.action.BOOT_COMPLETED" />
            <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            <action android:name="android.intent.action.TIME_SET" />
            <action android:name="android.intent.action.TIMEZONE_CHANGED" />
        </intent-filter>
        <meta-data android:name="android.appwidget.provider" android:resource="@xml/nursekaal_widget_info" />
    </receiver>
    </application>`);
kt = replaceOne(kt, /    @ReactMethod\s+fun syncNotificationPlan\(/, `    @ReactMethod
    fun syncWidgetPlan(json: String, promise: Promise) {
        try {
            promise.resolve(NurseKaalWidgetStore.sync(context.applicationContext, JSONObject(json)))
        } catch (e: Exception) {
            Log.e("NurseKaalWidget", "Widget plan sync failed", e)
            promise.reject("WIDGET_PLAN_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun syncNotificationPlan(`);
js = replaceOne(js, /  const plan = buildShiftNotificationPlan\(shifts, profile\);/, `  // Widgets must stay independent of notification settings and permissions.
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
  const plan = buildShiftNotificationPlan(shifts, profile);`);
[xml, kt, js].forEach((value, i) => fs.writeFileSync(files[i], value, 'utf8'));
console.log('Mission 8 integration applied. Review git diff, then build.');
