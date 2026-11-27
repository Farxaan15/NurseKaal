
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

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ShiftNotificationModule(
    private val context: ReactApplicationContext
) : ReactContextBaseJavaModule(context) {

    companion object {

        private const val CHANNEL_ID =
            "nursekaal_next_shift"

        private const val NOTIFICATION_ID = 24001

        private const val DAY_MILLIS = 86400000L
    }

init {
    Log.i(
        "NurseKaalNative",
        "ShiftNotificationModule V3 initialized"
    )
}

    override fun getName(): String =
        "NurseKaalNotifications"

    private val manager: NotificationManager
        get() = context.getSystemService(
            Context.NOTIFICATION_SERVICE
        ) as NotificationManager

    // ==========================================
    // NOTIFICATION CHANNEL
    // ==========================================

    private fun createChannel() {

        if (Build.VERSION.SDK_INT >= 26) {

            val channel = NotificationChannel(
                CHANNEL_ID,
                "Upcoming nursing shifts",
                NotificationManager.IMPORTANCE_LOW
            )

            channel.description =
                "Next shift, countdown and duty assignment"

            channel.setSound(null, null)
            channel.enableVibration(false)
            channel.setShowBadge(false)

            channel.lockscreenVisibility =
                Notification.VISIBILITY_PRIVATE

            manager.createNotificationChannel(channel)
        }
    }

    // ==========================================
    // NOTIFICATION BUILDER
    // ==========================================

    private fun builder(): Notification.Builder {

        return if (Build.VERSION.SDK_INT >= 26) {

            Notification.Builder(
                context,
                CHANNEL_ID
            )

        } else {

            Notification.Builder(context)
                .setPriority(
                    Notification.PRIORITY_LOW
                )
        }
    }

    // ==========================================
    // SAFE VALUE READING
    // ==========================================

    private fun readString(
        data: ReadableMap,
        key: String
    ): String {

        return if (
            data.hasKey(key) &&
            !data.isNull(key)
        ) {

            data.getString(key).orEmpty()

        } else {

            ""
        }
    }

    // ==========================================
    // COUNTDOWN FORMATTING
    // ==========================================

    private fun formatRemaining(
        remainingMillis: Long
    ): String {

        val totalMinutes =
            remainingMillis.coerceAtLeast(0L) /
                60000L

        val days =
            totalMinutes / 1440L

        val hours =
            (totalMinutes % 1440L) / 60L

        val minutes =
            totalMinutes % 60L

        return when {

            days > 0 ->
                "${days}d ${hours}h ${minutes}m"

            hours > 0 ->
                "${hours}h ${minutes}m"

            else ->
                "${minutes}m"
        }
    }

    // ==========================================
    // SHOW NEXT SHIFT
    // ==========================================

    @ReactMethod
    fun showNextShift(
        data: ReadableMap,
        promise: Promise
    ) {

        try {

            // Android 13+ permission.

            if (
                Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {

                promise.resolve(false)
                return
            }

            if (!manager.areNotificationsEnabled()) {

                promise.resolve(false)
                return
            }

            createChannel()

            if (
                Build.VERSION.SDK_INT >= 26 &&
                manager.getNotificationChannel(
                    CHANNEL_ID
                )?.importance ==
                    NotificationManager.IMPORTANCE_NONE
            ) {

                promise.resolve(false)
                return
            }

            val now =
                System.currentTimeMillis()

            val start =
                data.getDouble("start").toLong()

            if (start <= now) {

                manager.cancel(NOTIFICATION_ID)

                promise.resolve(false)
                return
            }

            val alarm = if (
                data.hasKey("alarm") &&
                !data.isNull("alarm")
            ) {

                data.getDouble("alarm").toLong()

            } else {

                0L
            }

            val kind =
                readString(data, "kind")

            if (kind != "day" && kind != "night") {

                manager.cancel(NOTIFICATION_ID)

                promise.resolve(false)
                return
            }

            val area =
                readString(data, "area")

            val todayStatus =
                readString(data, "todayStatus")

            val showArea =
                data.hasKey("showArea") &&
                data.getBoolean("showArea")

            val night =
                kind == "night"

            val shiftName =
                if (night) {
                    "night shift"
                } else {
                    "day shift"
                }

            // ==================================
            // DATE AND TIME FORMATTING
            // ==================================

            val dateFormatter =
                SimpleDateFormat(
                    "EEE, dd MMM · hh:mm a",
                    Locale.getDefault()
                )

            val dayFormatter =
                SimpleDateFormat(
                    "yyyy-MM-dd",
                    Locale.getDefault()
                )

            val isToday =
                dayFormatter.format(Date(now)) ==
                dayFormatter.format(Date(start))

            val isOffToday =
                todayStatus == "off"

            val title = when {

                isOffToday && !isToday ->
                    "Off today · Next $shiftName"

                isToday ->
                    if (night) {
                        "Night shift today"
                    } else {
                        "Day shift today"
                    }

                else ->
                    "Next $shiftName"
            }

            val dateText =
                dateFormatter.format(Date(start))

            // ==================================
            // HYBRID COUNTDOWN
            // ==================================

            val remainingMillis =
                start - now

            val useLiveCountdown =
                remainingMillis < DAY_MILLIS

            val remainingText =
                formatRemaining(remainingMillis)

           val notificationText =
    if (useLiveCountdown) {
        dateText
    } else {
        "$dateText · $remainingText left (last refresh)"
    }

            // Day and night notification colors.

            val color =
                if (night) {

                    Color.parseColor("#7864BC")

                } else {

                    Color.parseColor("#087F75")
                }

            // ==================================
            // EXPANDED NOTIFICATION DETAILS
            // ==================================

            val details = buildString {

                append(dateText)

                if (!useLiveCountdown) {

                    append("\n")

                    append(remainingText)

                    append(
                        " until duty (at last refresh)"
                    )
                }

                if (showArea) {

                    append("\nDuty: ")

                    append(
                        area.ifBlank {
                            "Assignment pending"
                        }
                    )
                }

                if (alarm > now) {

                    append("\nPlanned wake-up: ")

                    append(
                        dateFormatter.format(
                            Date(alarm)
                        )
                    )
                }
            }

            // ==================================
            // OPEN NURSEKAAL ON TAP
            // ==================================

            val launchIntent =
                context.packageManager
                    .getLaunchIntentForPackage(
                        context.packageName
                    )

            launchIntent?.addFlags(
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            )

            val contentIntent =
                launchIntent?.let {

                    PendingIntent.getActivity(
                        context,
                        24002,
                        it,
                        PendingIntent.FLAG_UPDATE_CURRENT or
                            PendingIntent.FLAG_IMMUTABLE
                    )
                }

            // ==================================
            // PRIVATE LOCK-SCREEN VERSION
            // ==================================

            val publicVersion = builder()

                .setSmallIcon(
                    android.R.drawable.ic_menu_today
                )

                .setContentTitle("NurseKaal")

                .setContentText(
                    "Upcoming scheduled shift"
                )

                .setWhen(start)

                .setShowWhen(useLiveCountdown)

                .setUsesChronometer(
                    useLiveCountdown
                )

                .setChronometerCountDown(
                    useLiveCountdown
                )

                .build()

            // ==================================
            // MAIN NOTIFICATION
            // ==================================

            val notification = builder()

                .setSmallIcon(
                    android.R.drawable.ic_menu_today
                )

                .setContentTitle(title)

                .setContentText(notificationText)

                .setStyle(
                    Notification.BigTextStyle()
                        .bigText(details)
                )

                .setColor(color)

                .setWhen(start)

                .setShowWhen(useLiveCountdown)

                .setUsesChronometer(
                    useLiveCountdown
                )

                .setChronometerCountDown(
                    useLiveCountdown
                )

                .setOngoing(true)

                .setOnlyAlertOnce(true)

                .setAutoCancel(false)

                .setVisibility(
                    Notification.VISIBILITY_PRIVATE
                )

                .setPublicVersion(publicVersion)

                .setCategory(
                    Notification.CATEGORY_REMINDER
                )

            if (contentIntent != null) {

                notification.setContentIntent(
                    contentIntent
                )
            }

            // Remove the notification when
            // the scheduled shift begins.

            if (Build.VERSION.SDK_INT >= 26) {

                notification.setTimeoutAfter(
                    remainingMillis
                )
            }

            manager.notify(
                NOTIFICATION_ID,
                notification.build()
            )

           Log.i(
    "NurseKaalNative",
    "Notification V3 published: " +
        "title=$title, " +
        "remaining=$remainingText, " +
        "liveCountdown=$useLiveCountdown"
)

            promise.resolve(true)

        } catch (e: Exception) {

            Log.e(
                "NurseKaalNative",
                "Notification failed",
                e
            )

            promise.reject(
                "NOTIFICATION_ERROR",
                e.message,
                e
            )
        }
    }

    // ==========================================
    // CLEAR NOTIFICATION
    // ==========================================

    @ReactMethod
    fun clear(promise: Promise) {

        try {

            manager.cancel(NOTIFICATION_ID)

            promise.resolve(true)

        } catch (e: Exception) {

            promise.reject(
                "NOTIFICATION_CLEAR_ERROR",
                e.message,
                e
            )
        }
    }
}
