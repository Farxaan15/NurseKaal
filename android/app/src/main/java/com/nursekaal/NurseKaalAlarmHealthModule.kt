package com.nursekaal

import android.Manifest
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Read-only diagnostics. Does not schedule, cancel or change alarms. */
class NurseKaalAlarmHealthModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "NurseKaalAlarmHealth"

    @ReactMethod
    fun getHealth(promise: Promise) {
        try {
            val alarms = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val notices = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
            val activity = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            val channel = if (Build.VERSION.SDK_INT >= 26) notices.getNotificationChannel(NurseKaalAlarmService.CHANNEL_ID) else null
            val permission = Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            val bootConfigured = try {
                @Suppress("DEPRECATION")
                val info = context.packageManager.getReceiverInfo(ComponentName(context, NurseKaalAlarmRecoveryReceiver::class.java), 0)
                info.enabled && info.applicationInfo.enabled &&
                    context.checkSelfPermission(Manifest.permission.RECEIVE_BOOT_COMPLETED) == PackageManager.PERMISSION_GRANTED
            } catch (_: PackageManager.NameNotFoundException) { false }
            val volume = audio.getStreamVolume(AudioManager.STREAM_ALARM)
            val maximum = audio.getStreamMaxVolume(AudioManager.STREAM_ALARM)
            val result = Arguments.createMap().apply {
                putBoolean("exact", Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms())
                putBoolean("fullScreen", Build.VERSION.SDK_INT < 34 || notices.canUseFullScreenIntent())
                putBoolean("notifications", permission && notices.areNotificationsEnabled())
                putString("channel", when {
                    Build.VERSION.SDK_INT < 26 -> "legacy"
                    channel == null -> "not_created"
                    channel.importance == NotificationManager.IMPORTANCE_NONE -> "blocked"
                    channel.importance < NotificationManager.IMPORTANCE_HIGH -> "low"
                    else -> "enabled"
                })
                putInt("volume", volume)
                putInt("maxVolume", maximum)
                putBoolean("bootConfigured", bootConfigured)
                putBoolean("backgroundRestricted", Build.VERSION.SDK_INT >= 28 && activity.isBackgroundRestricted)
                putBoolean("batteryExempt", power.isIgnoringBatteryOptimizations(context.packageName))
                putBoolean("powerSaver", power.isPowerSaveMode)
                putInt("interruptionFilter", notices.currentInterruptionFilter)
                putDouble("checkedAt", System.currentTimeMillis().toDouble())
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("HEALTH_CHECK_FAILED", e)
        }
    }

    @ReactMethod
    fun openSettings(target: String, promise: Promise) {
        try {
            val uri = Uri.parse("package:${context.packageName}")
            val fallback = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, uri)
            val intent = when (target) {
                "exact" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, uri) else fallback
                "fullScreen" -> if (Build.VERSION.SDK_INT >= 34) Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, uri) else fallback
                "notifications" -> if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName) else fallback
                "channel" -> if (Build.VERSION.SDK_INT >= 26) Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName).putExtra(Settings.EXTRA_CHANNEL_ID, NurseKaalAlarmService.CHANNEL_ID) else fallback
                "sound" -> Intent(Settings.ACTION_SOUND_SETTINGS)
                "battery" -> fallback
                else -> fallback
            }
            try {
                context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (_: android.content.ActivityNotFoundException) {
                context.startActivity(fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("HEALTH_SETTINGS_FAILED", e)
        }
    }
}
