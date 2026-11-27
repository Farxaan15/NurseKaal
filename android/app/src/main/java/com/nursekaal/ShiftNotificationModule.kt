package com.nursekaal

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.util.Log
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import org.json.JSONObject
import java.util.SimpleTimeZone
import java.util.Calendar
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Native notification publisher. Independent of React Native and the alarm ledger. */
object NurseKaalShiftNotification {
    private const val CHANNEL_ID = "nursekaal_next_shift"
    private const val NOTIFICATION_ID = 24001
    private const val DAY_MILLIS = 86400000L
    private const val PREFS = "nursekaal_shift_notification_v1"
    private const val SNAPSHOT = "snapshot"
    private const val PLAN = "plan_v2"
    const val ACTION_REFRESH = "com.nursekaal.notification.REFRESH"
    private const val REFRESH_REQUEST = 24003
    private const val HOUR = 3600000L
    private const val TAG = "NurseKaalShiftNotice"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun manager(context: Context) =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun zone(offset: Int) = SimpleTimeZone(offset * 60000, "Hospital")

    private fun dayKey(time: Long, offset: Int = 180) =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = zone(offset)
        }.format(Date(time))

    private fun nextMidnight(now: Long, offset: Int): Long =
        Calendar.getInstance(zone(offset)).apply {
            timeInMillis = now
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            add(Calendar.DAY_OF_MONTH, 1)
        }.timeInMillis

    private fun refreshIntent(context: Context): PendingIntent =
        PendingIntent.getBroadcast(context, REFRESH_REQUEST,
            Intent(context, NurseKaalShiftRefreshReceiver::class.java).setAction(ACTION_REFRESH),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun cancelRefresh(context: Context) {
        val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        alarms.cancel(refreshIntent(context))
    }

    private fun scheduleRefresh(context: Context, at: Long) {
        val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        // One non-ringing inexact alarm, separate from the wake-up alarm ledger.
        val trigger = maxOf(at, System.currentTimeMillis() + 1000L)
        val pending = refreshIntent(context)
        if (Build.VERSION.SDK_INT >= 23) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pending)
        } else {
            alarms.set(AlarmManager.RTC_WAKEUP, trigger, pending)
        }
        Log.i(TAG, "Next silent refresh scheduled at $trigger")
    }

    @Synchronized
    fun syncPlan(context: Context, plan: JSONObject): Boolean {
        if (!plan.optBoolean("enabled", false)) {
            clear(context)
            return false
        }
        require(plan.optInt("offset", 9999) in -720..840) { "Invalid hospital offset" }
        val days = plan.getJSONArray("days")
        require(days.length() <= 5000) { "Too many notification dates" }
        val showArea = plan.optBoolean("showArea", false)
        val seen = HashSet<String>()
        for (i in 0 until days.length()) {
            val day = days.getJSONObject(i)
            val date = day.getString("date")
            require(Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}").matches(date) && seen.add(date)) {
                "Invalid or duplicate notification date"
            }
            if (!showArea) day.remove("area")
        }
        check(prefs(context).edit().putString(PLAN, plan.toString()).remove(SNAPSHOT).commit()) {
            "Could not save notification plan"
        }
        return refreshPlan(context, plan)
    }

    private fun refreshPlan(context: Context, plan: JSONObject): Boolean {
        if (!plan.optBoolean("enabled", false)) {
            clear(context)
            return false
        }
        val now = System.currentTimeMillis()
        val offset = plan.optInt("offset", 180)
        val today = dayKey(now, offset)
        val days = plan.getJSONArray("days")
        var todayStatus = "unknown"
        var next: JSONObject? = null
        var hasLaterDate = false
        for (i in 0 until days.length()) {
            val day = days.getJSONObject(i)
            val date = day.optString("date")
            val kind = day.optString("kind")
            if (date == today) todayStatus = kind
            if (date > today) hasLaterDate = true
            val start = day.optLong("start", 0L)
            if (kind in setOf("day", "night", "work") && start > now &&
                start < (next?.optLong("start", Long.MAX_VALUE) ?: Long.MAX_VALUE)) {
                next = day
            }
        }
        val nextShift = next
        val midnight = nextMidnight(now, offset)
        // Re-arm before posting so notification permission never prevents future refresh.
        if (nextShift != null) {
            val start = nextShift.getLong("start")
            val remaining = start - now
            val refreshAt = if (remaining >= DAY_MILLIS) {
                minOf(midnight, now + HOUR, start - DAY_MILLIS + 1000L)
            } else minOf(midnight, start)
            scheduleRefresh(context, refreshAt)
        } else if (hasLaterDate || todayStatus == "off") {
            scheduleRefresh(context, midnight)
        } else {
            cancelRefresh(context)
        }
        if (nextShift == null) {
            manager(context).cancel(NOTIFICATION_ID)
            if (todayStatus != "off") return false
            return publishOff(context, midnight - now)
        }
        val snapshot = JSONObject().apply {
            put("start", nextShift.getLong("start"))
            put("alarm", nextShift.optLong("alarm", 0L))
            put("kind", nextShift.optString("kind"))
            put("todayStatus", todayStatus)
            put("snapshotDay", today)
            put("offset", offset)
            put("showArea", plan.optBoolean("showArea", false))
            put("area", nextShift.optString("area"))
        }
        return publish(context, snapshot)
    }

    private fun publishOff(context: Context, remaining: Long): Boolean {
        if (!allowed(context)) return false
        val publicVersion = builder(context).setSmallIcon(android.R.drawable.ic_menu_today)
            .setContentTitle("NurseKaal").setContentText("Schedule available").build()
        val notification = builder(context).setSmallIcon(android.R.drawable.ic_menu_today)
            .setContentTitle("Day off today")
            .setContentText("No upcoming confirmed duty with a configured time")
            .setOngoing(true).setOnlyAlertOnce(true).setAutoCancel(false)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(publicVersion)
            .setCategory(Notification.CATEGORY_REMINDER)
            .setColor(Color.parseColor("#216B46"))
        launchPendingIntent(context)?.let { notification.setContentIntent(it) }
        if (Build.VERSION.SDK_INT >= 26) notification.setTimeoutAfter(remaining.coerceAtLeast(1L))
        manager(context).notify(NOTIFICATION_ID, notification.build())
        return true
    }

    private fun allowed(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(
            Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        if (!manager(context).areNotificationsEnabled()) return false
        createChannel(context)
        return Build.VERSION.SDK_INT < 26 ||
            manager(context).getNotificationChannel(CHANNEL_ID)?.importance != NotificationManager.IMPORTANCE_NONE
    }

    private fun launchPendingIntent(context: Context): PendingIntent? {
        val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(context, 24002, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private fun builder(context: Context): Notification.Builder =
        if (Build.VERSION.SDK_INT >= 26) Notification.Builder(context, CHANNEL_ID)
        else Notification.Builder(context).setPriority(Notification.PRIORITY_LOW)

    private fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= 26) {
            val channel = NotificationChannel(CHANNEL_ID, "Upcoming nursing shifts",
                NotificationManager.IMPORTANCE_LOW)
            channel.description = "Next shift, countdown and duty assignment"
            channel.setSound(null, null)
            channel.enableVibration(false)
            channel.setShowBadge(false)
            channel.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            manager(context).createNotificationChannel(channel)
        }
    }

    private fun formatRemaining(remaining: Long): String {
        val minutes = remaining.coerceAtLeast(0L) / 60000L
        val days = minutes / 1440L
        val hours = (minutes % 1440L) / 60L
        return when {
            days > 0 -> "${days}d ${hours}h ${minutes % 60L}m"
            hours > 0 -> "${hours}h ${minutes % 60L}m"
            else -> "${minutes}m"
        }
    }

    @Synchronized
    fun saveAndShow(context: Context, data: JSONObject): Boolean {
        if (prefs(context).contains(PLAN)) return restore(context)
        if (data.optLong("start", 0L) <= System.currentTimeMillis() ||
            data.optString("kind") !in setOf("day", "night", "work")) {
            clear(context)
            return false
        }
        data.put("snapshotDay", dayKey(System.currentTimeMillis()))
        check(prefs(context).edit().putString(SNAPSHOT, data.toString()).commit()) {
            "Could not save shift notification snapshot"
        }
        return publish(context, data)
    }

    @Synchronized
    fun clear(context: Context) {
        val removed = prefs(context).edit().remove(SNAPSHOT).remove(PLAN).commit()
        cancelRefresh(context)
        manager(context).cancel(NOTIFICATION_ID)
        check(removed) { "Could not clear shift notification snapshot" }
    }

    @Synchronized
    fun restore(context: Context): Boolean {
        val plan = prefs(context).getString(PLAN, null)
        if (plan != null) return refreshPlan(context, JSONObject(plan))
        val saved = prefs(context).getString(SNAPSHOT, null)
        if (saved == null) {
            Log.i(TAG, "No saved shift notification to restore")
            return false
        }
        val data = JSONObject(saved)
        if (data.optLong("start", 0L) <= System.currentTimeMillis() ||
            data.optString("kind") !in setOf("day", "night", "work")) {
            clear(context)
            Log.i(TAG, "Saved shift expired; notification not restored")
            return false
        }
        val restored = publish(context, data)
        Log.i(TAG, "Shift notification recovery: restored=$restored")
        return restored
    }

    private fun publish(context: Context, data: JSONObject): Boolean {
        val manager = manager(context)
        if (!allowed(context)) return false

        val now = System.currentTimeMillis()
        val start = data.optLong("start", 0L)
        val alarm = data.optLong("alarm", 0L)
        val kind = data.optString("kind")
        if (start <= now || kind !in setOf("day", "night", "work")) {
            manager.cancel(NOTIFICATION_ID)
            return false
        }
        val showArea = data.optBoolean("showArea", false)
        val night = kind == "night"
        val shiftName = when (kind) {
            "night" -> "night shift"
            "day" -> "day shift"
            else -> "duty"
        }
        val offset = data.optInt("offset", 180)
        val isToday = dayKey(now, offset) == dayKey(start, offset)
        val isOffToday = data.optString("snapshotDay") == dayKey(now, offset) &&
            data.optString("todayStatus") == "off"
        val title = when {
            isOffToday && !isToday -> "Off today · Next $shiftName"
            isToday -> if (night) "Night shift today" else if (kind == "day") "Day shift today" else "Duty today"
            else -> "Next $shiftName"
        }
        val dateFormatter = SimpleDateFormat("EEE, dd MMM · hh:mm a", Locale.getDefault()).apply {
            timeZone = zone(offset)
        }
        val dateText = dateFormatter.format(Date(start))
        val remaining = start - now
        val live = remaining < DAY_MILLIS
        val remainingText = formatRemaining(remaining)
        val details = buildString {
            append("$dateText (hospital time)")
            if (!live) append("\n$remainingText until duty (at last refresh)")
            if (showArea) append("\nDuty: " + data.optString("area").ifBlank { "Assignment pending" })
            if (alarm > now) append("\nPlanned wake-up: " + dateFormatter.format(Date(alarm)))
        }
        val contentIntent = launchPendingIntent(context)
        val publicVersion = builder(context)
            .setSmallIcon(android.R.drawable.ic_menu_today)
            .setContentTitle("NurseKaal")
            .setContentText("Upcoming scheduled shift")
            .setWhen(start).setShowWhen(live).setUsesChronometer(live)
            .setChronometerCountDown(live).build()
        val notification = builder(context)
            .setSmallIcon(android.R.drawable.ic_menu_today)
            .setContentTitle(title)
            .setContentText(if (live) dateText else "$remainingText left (at last refresh)")
            .setStyle(Notification.BigTextStyle().bigText(details))
            .setColor(Color.parseColor(if (night) "#7864BC" else "#087F75"))
            .setWhen(start).setShowWhen(live).setUsesChronometer(live)
            .setChronometerCountDown(live)
            .setOngoing(true).setOnlyAlertOnce(true).setAutoCancel(false)
            .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(publicVersion)
            .setCategory(Notification.CATEGORY_REMINDER)
        if (contentIntent != null) notification.setContentIntent(contentIntent)
        if (Build.VERSION.SDK_INT >= 26) notification.setTimeoutAfter(remaining)
        manager.notify(NOTIFICATION_ID, notification.build())
        Log.i(TAG, "Next shift notification published")
        return true
    }
}

/** Existing JS bridge plus full notification plan sync. */
class ShiftNotificationModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context) {
    override fun getName(): String = "NurseKaalNotifications"

    private fun readString(data: ReadableMap, key: String): String =
        if (data.hasKey(key) && !data.isNull(key)) data.getString(key).orEmpty() else ""

    @ReactMethod
    fun showNextShift(data: ReadableMap, promise: Promise) {
        try {
            val showArea = data.hasKey("showArea") && !data.isNull("showArea") && data.getBoolean("showArea")
            val snapshot = JSONObject().apply {
                put("start", data.getDouble("start").toLong())
                put("alarm", if (data.hasKey("alarm") && !data.isNull("alarm")) data.getDouble("alarm").toLong() else 0L)
                put("kind", readString(data, "kind"))
                put("todayStatus", readString(data, "todayStatus"))
                put("showArea", showArea)
                put("area", if (showArea) readString(data, "area") else "")
            }
            promise.resolve(NurseKaalShiftNotification.saveAndShow(context.applicationContext, snapshot))
        } catch (e: Exception) {
            Log.e("NurseKaalShiftNotice", "Notification failed", e)
            promise.reject("NOTIFICATION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun syncWidgetPlan(json: String, promise: Promise) {
        try {
            promise.resolve(NurseKaalWidgetStore.sync(context.applicationContext, JSONObject(json)))
        } catch (e: Exception) {
            Log.e("NurseKaalWidget", "Widget plan sync failed", e)
            promise.reject("WIDGET_PLAN_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun syncNotificationPlan(json: String, promise: Promise) {
        try {
            promise.resolve(NurseKaalShiftNotification.syncPlan(context.applicationContext, JSONObject(json)))
        } catch (e: Exception) {
            Log.e("NurseKaalShiftNotice", "Notification plan sync failed", e)
            promise.reject("NOTIFICATION_PLAN_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun clear(promise: Promise) {
        try {
            NurseKaalShiftNotification.clear(context.applicationContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("NOTIFICATION_CLEAR_ERROR", e.message, e)
        }
    }
}
