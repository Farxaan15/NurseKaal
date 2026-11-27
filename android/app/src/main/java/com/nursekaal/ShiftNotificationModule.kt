package com.nursekaal

import android.Manifest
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
    private const val TAG = "NurseKaalShiftNotice"

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun manager(context: Context) =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private fun dayKey(time: Long) =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(time))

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
        if (data.optLong("start", 0L) <= System.currentTimeMillis() ||
            data.optString("kind") !in setOf("day", "night")) {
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
        val removed = prefs(context).edit().remove(SNAPSHOT).commit()
        manager(context).cancel(NOTIFICATION_ID)
        check(removed) { "Could not clear shift notification snapshot" }
    }

    @Synchronized
    fun restore(context: Context): Boolean {
        val saved = prefs(context).getString(SNAPSHOT, null)
        if (saved == null) {
            Log.i(TAG, "No saved shift notification to restore")
            return false
        }
        val data = JSONObject(saved)
        if (data.optLong("start", 0L) <= System.currentTimeMillis() ||
            data.optString("kind") !in setOf("day", "night")) {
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
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(
                Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        if (!manager.areNotificationsEnabled()) return false
        createChannel(context)
        if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(CHANNEL_ID)?.importance ==
            NotificationManager.IMPORTANCE_NONE) return false

        val now = System.currentTimeMillis()
        val start = data.optLong("start", 0L)
        val alarm = data.optLong("alarm", 0L)
        val kind = data.optString("kind")
        if (start <= now || kind !in setOf("day", "night")) {
            manager.cancel(NOTIFICATION_ID)
            return false
        }
        val showArea = data.optBoolean("showArea", false)
        val night = kind == "night"
        val shiftName = if (night) "night shift" else "day shift"
        val isToday = dayKey(now) == dayKey(start)
        val isOffToday = data.optString("snapshotDay") == dayKey(now) &&
            data.optString("todayStatus") == "off"
        val title = when {
            isOffToday && !isToday -> "Off today · Next $shiftName"
            isToday -> if (night) "Night shift today" else "Day shift today"
            else -> "Next $shiftName"
        }
        val dateFormatter = SimpleDateFormat("EEE, dd MMM · hh:mm a", Locale.getDefault())
        val dateText = dateFormatter.format(Date(start))
        val remaining = start - now
        val live = remaining < DAY_MILLIS
        val remainingText = formatRemaining(remaining)
        val details = buildString {
            append(dateText)
            if (!live) append("\n$remainingText until duty (at last refresh)")
            if (showArea) append("\nDuty: " + data.optString("area").ifBlank { "Assignment pending" })
            if (alarm > now) append("\nPlanned wake-up: " + dateFormatter.format(Date(alarm)))
        }
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        launchIntent?.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        val contentIntent = launchIntent?.let {
            PendingIntent.getActivity(context, 24002, it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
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

/** Existing JS bridge API, unchanged. */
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
    fun clear(promise: Promise) {
        try {
            NurseKaalShiftNotification.clear(context.applicationContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("NOTIFICATION_CLEAR_ERROR", e.message, e)
        }
    }
}
