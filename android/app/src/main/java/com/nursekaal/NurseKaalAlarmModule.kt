package com.nursekaal

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Log

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import android.content.IntentFilter

// ==========================================
// NATIVE ALARM SCHEDULER
// ==========================================

object NurseKaalAlarmScheduler {

    const val ACTION_RING =
        "com.nursekaal.alarm.RING"

    private const val REQUEST_CODE = 25001

    fun canSchedule(context: Context): Boolean {

        val manager = context.getSystemService(
            Context.ALARM_SERVICE
        ) as AlarmManager

        return if (Build.VERSION.SDK_INT >= 31) {
            manager.canScheduleExactAlarms()
        } else {
            true
        }
    }

    private fun alarmIntent(
        context: Context
    ): PendingIntent {

        val intent = Intent(
            context,
            NurseKaalAlarmReceiver::class.java
        ).apply {
            action = ACTION_RING
        }

        return PendingIntent.getBroadcast(
            context,
            REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or
                PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun scheduleTest(
        context: Context,
        triggerAt: Long
    ) {

        val manager = context.getSystemService(
            Context.ALARM_SERVICE
        ) as AlarmManager

        val showIntent = Intent(
            context,
            MainActivity::class.java
        ).apply {

            addFlags(
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }

        val showPendingIntent =
            PendingIntent.getActivity(
                context,
                REQUEST_CODE + 1,
                showIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or
                    PendingIntent.FLAG_IMMUTABLE
            )

        manager.setAlarmClock(

            AlarmManager.AlarmClockInfo(
                triggerAt,
                showPendingIntent
            ),

            alarmIntent(context)
        )

        Log.i(
            "NurseKaalAlarm",
            "Test alarm scheduled for $triggerAt"
        )
    }

    fun cancelTest(context: Context) {

        val manager = context.getSystemService(
            Context.ALARM_SERVICE
        ) as AlarmManager

        val pendingIntent =
            alarmIntent(context)

        manager.cancel(pendingIntent)

        pendingIntent.cancel()

        // Cancelling a test must never stop a real roster alarm.
        Handler(Looper.getMainLooper()).post {
            if (!NurseKaalAlarmService.isRosterRinging) {
                context.stopService(Intent(context, NurseKaalAlarmService::class.java))
            }
        }

        Log.i(
            "NurseKaalAlarm",
            "Test alarm cancelled"
        )
    }
}

// ==========================================
// ALARM BROADCAST RECEIVER
// ==========================================

class NurseKaalAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(
        context: Context,
        intent: Intent
    ) {

        if (
            intent.action !=
            NurseKaalAlarmScheduler.ACTION_RING
        ) {
            return
        }

        Log.i(
            "NurseKaalAlarm",
            "Alarm receiver triggered"
        )

        val rosterDate = intent.getStringExtra(NurseKaalRosterAlarms.EXTRA_DATE)
        val rosterTrigger = intent.getLongExtra(NurseKaalRosterAlarms.EXTRA_TRIGGER, 0L)
        if (rosterDate != null) {
            try {
                if (NurseKaalRosterAlarms.peek(context, rosterDate, rosterTrigger) == null) {
                    Log.i("NurseKaalAlarm", "Ignoring obsolete roster alarm: $rosterDate")
                    return
                }
            } catch (e: Exception) {
                Log.e("NurseKaalAlarm", "Could not validate roster alarm", e)
                return
            }
        }

        val serviceIntent = Intent(
            context,
            NurseKaalAlarmService::class.java
        ).apply {
            action = NurseKaalAlarmScheduler.ACTION_RING
            if (rosterDate != null) {
                putExtra(NurseKaalRosterAlarms.EXTRA_DATE, rosterDate)
                putExtra(NurseKaalRosterAlarms.EXTRA_TRIGGER, rosterTrigger)
            }
        }

        try {

            if (Build.VERSION.SDK_INT >= 26) {

                context.startForegroundService(
                    serviceIntent
                )

            } else {

                context.startService(
                    serviceIntent
                )
            }

        } catch (e: Exception) {

            Log.e(
                "NurseKaalAlarm",
                "Could not start ringing service",
                e
            )
        }
    }
}

// ==========================================
// NATIVE RINGING SERVICE
// ==========================================

class NurseKaalAlarmService : Service() {

companion object {

    const val CHANNEL_ID =
        "nursekaal_wakeup_alarm"

    private const val NOTIFICATION_ID = 25002

    @Volatile var isRosterRinging = false
        private set

   const val ACTION_DISMISS =
    "com.nursekaal.alarm.DISMISS"

const val ACTION_SNOOZE =
    "com.nursekaal.alarm.SNOOZE"

    private const val SNOOZE_REQUEST_CODE = 25005

    fun createChannel(context: Context) {

        if (Build.VERSION.SDK_INT >= 26) {

            val manager =
                context.getSystemService(
                    Context.NOTIFICATION_SERVICE
                ) as NotificationManager

            val channel = NotificationChannel(
                CHANNEL_ID,
                "Wake-up alarms",
                NotificationManager.IMPORTANCE_HIGH
            )

            channel.description =
                "Active NurseKaal wake-up alarms"

            channel.setSound(null, null)
            channel.enableVibration(false)
            channel.setShowBadge(false)

            channel.lockscreenVisibility =
                Notification.VISIBILITY_PUBLIC

            manager.createNotificationChannel(channel)
        }
    }
}

    private var player: MediaPlayer? = null

    private var activeSettings = NurseKaalAlarmSettings()
    private var activeRoster: NurseKaalRosterAlarms.Record? = null

    private var screenReceiverRegistered = false

    private val screenOffReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (
                intent.action == Intent.ACTION_SCREEN_OFF &&
                NurseKaalAlarmAudio.ringing &&
                NurseKaalAlarmScreenState.powerSnoozeArmed
            ) {
                Log.i("NurseKaalAlarm", "Screen switched off: snoozing alarm")
                snoozeActiveAlarm()
            }
        }
    }

    private var vibrator: Vibrator? = null

    private var wakeLock: PowerManager.WakeLock? =
        null

    private val handler =
        Handler(Looper.getMainLooper())

    private val timeout = Runnable {

        Log.i(
            "NurseKaalAlarm",
            "Alarm safety timeout reached"
        )

        stopSelf()
    }

    override fun onBind(
        intent: Intent?
    ): IBinder? = null



@Suppress("DEPRECATION")
private fun startScreenOffMonitoring() {

    if (screenReceiverRegistered) {
        return
    }

    NurseKaalAlarmScreenState
        .powerSnoozeArmed = false

    try {

        val filter = IntentFilter(
            Intent.ACTION_SCREEN_OFF
        )

        if (Build.VERSION.SDK_INT >= 33) {

            registerReceiver(

                screenOffReceiver,

                filter,

                Context.RECEIVER_NOT_EXPORTED
            )

        } else {

            registerReceiver(
                screenOffReceiver,
                filter
            )
        }

        screenReceiverRegistered = true

        Log.i(
            "NurseKaalAlarm",
            "Power button snooze monitoring enabled"
        )

    } catch (e: Exception) {

        Log.e(
            "NurseKaalAlarm",
            "Could not monitor screen state",
            e
        )
    }
}

private fun stopScreenOffMonitoring() {

    NurseKaalAlarmScreenState
        .powerSnoozeArmed = false

    if (!screenReceiverRegistered) {
        return
    }

    try {

        unregisterReceiver(
            screenOffReceiver
        )

    } catch (e: Exception) {

        Log.w(
            "NurseKaalAlarm",
            "Screen receiver already unregistered",
            e
        )

    } finally {

        screenReceiverRegistered = false
    }
}




private fun snoozeActiveAlarm() {

    if (!NurseKaalAlarmAudio.ringing) {
        return
    }

    try {

        val snoozeAt =
            System.currentTimeMillis() +

                activeSettings.snoozeMinutes *
                    60000L

        val roster = activeRoster
        if (roster != null) {
            check(NurseKaalRosterAlarms.snooze(this, roster, snoozeAt)) {
                "Roster alarm was changed or automatic alarms were disabled. Dismiss instead."
            }
        } else {
            NurseKaalAlarmScheduler.scheduleTest(this, snoozeAt)
        }

        Log.i(
            "NurseKaalAlarm",
            "Alarm snoozed for " +
                "${activeSettings.snoozeMinutes} minute(s)"
        )

        stopRinging()

        stopSelf()

    } catch (e: Exception) {

        Log.e(
            "NurseKaalAlarm",
            "Could not snooze alarm",
            e
        )

        // Keep ringing if scheduling fails.
        // Never silently lose a wake-up alarm.
    }
}


    override fun onStartCommand(
        intent: Intent?,
        flags: Int,
        startId: Int
    ): Int {
        if (intent?.action == ACTION_SNOOZE) {
            if (NurseKaalAlarmAudio.ringing) {
                snoozeActiveAlarm()
            } else {
                stopSelf()
            }
            return START_NOT_STICKY
        }

        if (intent?.action == ACTION_DISMISS) {
            Log.i("NurseKaalAlarm", "Alarm dismissed")
            stopRinging()
            stopSelf()
            return START_NOT_STICKY
        }

        if (intent?.action != NurseKaalAlarmScheduler.ACTION_RING) {
            stopSelf()
            return START_NOT_STICKY
        }

        val rosterDate = intent?.getStringExtra(NurseKaalRosterAlarms.EXTRA_DATE)
        val rosterTrigger = intent?.getLongExtra(NurseKaalRosterAlarms.EXTRA_TRIGGER, 0L) ?: 0L
        val incomingRoster: NurseKaalRosterAlarms.Record?
        if (rosterDate != null) {
            try {
                if (isRosterRinging) {
                    // Never cut off a currently ringing real shift alarm.
                    NurseKaalRosterAlarms.defer(this, rosterDate, rosterTrigger)
                    return START_NOT_STICKY
                }
                incomingRoster = NurseKaalRosterAlarms.claim(this, rosterDate, rosterTrigger)
                if (incomingRoster == null) {
                    finishIgnoredDelivery()
                    return START_NOT_STICKY
                }
            } catch (e: Exception) {
                Log.e("NurseKaalAlarm", "Roster delivery failed", e)
                finishIgnoredDelivery()
                return START_NOT_STICKY
            }
        } else {
            if (isRosterRinging) {
                Log.i("NurseKaalAlarm", "Test alarm skipped because a roster alarm is ringing")
                return START_NOT_STICKY
            }
            incomingRoster = null
        }

        stopRinging()
        activeRoster = incomingRoster
        isRosterRinging = incomingRoster != null
        NurseKaalRosterAlarms.show(incomingRoster)
        activeSettings = NurseKaalAlarmPreferences.load(this)
        NurseKaalAlarmPreview.stop()
        createChannel(this)

        // Set the ringing state before publishing the full-screen intent.
        // The alarm activity checks this state in onCreate().
        NurseKaalAlarmAudio.ringing = true
        startScreenOffMonitoring()

        startForeground(NOTIFICATION_ID, buildNotification())

        acquireWakeLock()
        startSound()

        if (activeSettings.vibration) {
            startVibration()
        }

        handler.postDelayed(timeout, activeSettings.ringMinutes * 60000L)

        Log.i("NurseKaalAlarm", "Ringing service started")
        return START_NOT_STICKY
    }

    // ======================================
    // ACTIVE ALARM NOTIFICATION
    // ======================================

    @Suppress("DEPRECATION")
    private fun finishIgnoredDelivery() {
        if (NurseKaalAlarmAudio.ringing) return
        // A delivery can become obsolete between receiver and service. Fulfil the
        // foreground-service start contract without presenting a ringing screen.
        createChannel(this)
        val builder = if (Build.VERSION.SDK_INT >= 26) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            Notification.Builder(this)
        }
        val notification = builder.setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("NurseKaal")
            .setContentText("Updating alarms")
            .setOnlyAlertOnce(true)
            .build()
        startForeground(NOTIFICATION_ID, notification)
        stopSelf()
    }

    private fun buildNotification(): Notification {

            val snoozeIntent = Intent(
        this,
        NurseKaalAlarmService::class.java
    ).apply {
        action = ACTION_SNOOZE
    }

    val snoozePendingIntent =
        PendingIntent.getService(
            this,
            SNOOZE_REQUEST_CODE,
            snoozeIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or
                PendingIntent.FLAG_IMMUTABLE
        )

        val dismissIntent = Intent(
            this,
            NurseKaalAlarmService::class.java
        ).apply {
            action = ACTION_DISMISS
        }

        val dismissPendingIntent =
            PendingIntent.getService(
                this,
                25003,
                dismissIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or
                    PendingIntent.FLAG_IMMUTABLE
            )

      val openIntent = Intent(
            this,
            NurseKaalAlarmActivity::class.java
        ).apply {

            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or

                Intent.FLAG_ACTIVITY_CLEAR_TOP or

                Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }

        val openPendingIntent =
            PendingIntent.getActivity(
                this,
                25004,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or
                    PendingIntent.FLAG_IMMUTABLE
            )

        val builder =
            if (Build.VERSION.SDK_INT >= 26) {

                Notification.Builder(
                    this,
                    CHANNEL_ID
                )

            } else {

                Notification.Builder(this)
                    .setPriority(
                        Notification.PRIORITY_HIGH
                    )
            }

        builder
            .setSmallIcon(
                android.R.drawable.ic_lock_idle_alarm
            )
            .setContentTitle(
                NurseKaalRosterAlarms.displayTitle?.let { "NurseKaal · $it" }
                    ?: "NurseKaal · Test alarm"
            )
            .setContentText(
                NurseKaalRosterAlarms.displaySubtitle ?: "Your wake-up alarm is ringing"
            )
            .setCategory(
                Notification.CATEGORY_ALARM
            )
            .setColor(
                Color.parseColor("#087F75")
            )
            .setVisibility(
                Notification.VISIBILITY_PUBLIC
            )
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(true)
            .setContentIntent(openPendingIntent)
            
            
            .addAction(
                android.R.drawable.ic_lock_idle_alarm,
                "Snooze ${activeSettings.snoozeMinutes}m",
                snoozePendingIntent
            )
            .addAction(
                android.R.drawable.ic_menu_close_clear_cancel,
                "Dismiss",
                dismissPendingIntent
            )


        val notificationManager =
            getSystemService(
                Context.NOTIFICATION_SERVICE
            ) as NotificationManager

        val fullScreenAllowed =
            if (Build.VERSION.SDK_INT >= 34) {

                notificationManager
                    .canUseFullScreenIntent()

            } else {

                true
            }

        if (fullScreenAllowed) {

            builder.setFullScreenIntent(
                openPendingIntent,
                true
            )

            Log.i(
                "NurseKaalAlarm",
                "Full-screen alarm intent attached"
            )

        } else {

            Log.w(
                "NurseKaalAlarm",
                "Full-screen alarm permission unavailable"
            )
        }


        if (Build.VERSION.SDK_INT >= 31) {

            builder.setForegroundServiceBehavior(
                Notification.FOREGROUND_SERVICE_IMMEDIATE
            )
        }

        return builder.build()
    }

    // ======================================
    // ALARM SOUND
    // ======================================

    
private fun startSound() {

    val targetVolume =
        activeSettings.volume / 100f

    val initialVolume =
        if (activeSettings.gradual) {
            targetVolume * 0.15f
        } else {
            targetVolume
        }

    try {

        val currentPlayer =
            NurseKaalAlarmAudio.createPlayer(

                context = this,

                settings = activeSettings,

                initialVolume = initialVolume,

                allowFallback = true
            )

        player = currentPlayer

        if (activeSettings.gradual) {

            val startedAt =
                android.os.SystemClock.elapsedRealtime()

            val ramp = object : Runnable {

                override fun run() {

                    if (player !== currentPlayer) {
                        return
                    }

                    try {

                        val elapsed =
                            android.os.SystemClock
                                .elapsedRealtime() -
                                startedAt

                        val progress =
                            (elapsed / 30000f)
                                .coerceIn(0f, 1f)

                        val gain =
                            initialVolume +
                                (
                                    targetVolume -
                                        initialVolume
                                ) * progress

                        currentPlayer.setVolume(
                            gain,
                            gain
                        )

                        if (progress < 1f) {

                            handler.postDelayed(
                                this,
                                500L
                            )
                        }

                    } catch (e: Exception) {

                        Log.w(
                            "NurseKaalAlarm",
                            "Volume ramp stopped",
                            e
                        )
                    }
                }
            }

            handler.postDelayed(
                ramp,
                500L
            )
        }

    } catch (e: Exception) {

        Log.e(
            "NurseKaalAlarm",
            "Alarm audio could not start",
            e
        )
    }
}


    // ======================================
    // REPEATING VIBRATION
    // ======================================

    @Suppress("DEPRECATION")
    private fun startVibration() {

        try {

            vibrator =
                if (Build.VERSION.SDK_INT >= 31) {

                    val manager =
                        getSystemService(
                            Context.VIBRATOR_MANAGER_SERVICE
                        ) as VibratorManager

                    manager.defaultVibrator

                } else {

                    getSystemService(
                        Context.VIBRATOR_SERVICE
                    ) as Vibrator
                }

            if (vibrator?.hasVibrator() != true) {
                return
            }

            val pattern = longArrayOf(
                0L,
                800L,
                400L,
                800L,
                900L
            )

            if (Build.VERSION.SDK_INT >= 26) {

                vibrator?.vibrate(
                    VibrationEffect.createWaveform(
                        pattern,
                        0
                    ),
                    AudioAttributes.Builder()
                        .setUsage(
                            AudioAttributes.USAGE_ALARM
                        )
                        .build()
                )

            } else {

                vibrator?.vibrate(
                    pattern,
                    0
                )
            }

            Log.i(
                "NurseKaalAlarm",
                "Repeating vibration started"
            )

        } catch (e: Exception) {

            Log.e(
                "NurseKaalAlarm",
                "Vibration failed",
                e
            )
        }
    }

    // ======================================
    // KEEP CPU AWAKE WHILE RINGING
    // ======================================

    private fun acquireWakeLock() {

        try {

            val manager =
                getSystemService(
                    Context.POWER_SERVICE
                ) as PowerManager

            wakeLock = manager.newWakeLock(

                PowerManager.PARTIAL_WAKE_LOCK,

                "NurseKaal:WakeUpAlarm"
            )

            wakeLock?.setReferenceCounted(false)

           wakeLock?.acquire(
                activeSettings.ringMinutes * 60000L +
                    10000L
            )

        } catch (e: Exception) {

            Log.e(
                "NurseKaalAlarm",
                "Wake lock failed",
                e
            )
        }
    }

    // ======================================
    // STOP SOUND AND VIBRATION
    // ======================================

    private fun stopRinging() {

        NurseKaalAlarmAudio.ringing = false
        isRosterRinging = false
        activeRoster = null
        NurseKaalRosterAlarms.show(null)

        stopScreenOffMonitoring()

       handler.removeCallbacksAndMessages(null)

        try {
            player?.stop()
        } catch (_: Exception) {
        }

        try {
            player?.release()
        } catch (_: Exception) {
        }

        player = null

        vibrator?.cancel()

        vibrator = null

        if (wakeLock?.isHeld == true) {
            wakeLock?.release()
        }

        wakeLock = null
    }

    override fun onDestroy() {

        stopRinging()

        NurseKaalAlarmAudio.ringing = false

        stopForeground(
            STOP_FOREGROUND_REMOVE
        )

        Log.i(
            "NurseKaalAlarm",
            "Ringing service stopped"
        )

        super.onDestroy()
    }
}

// ==========================================
// REACT NATIVE BRIDGE
// ==========================================

class NurseKaalAlarmModule(
    private val context: ReactApplicationContext

) : ReactContextBaseJavaModule(context) {

    override fun getName(): String =
        "NurseKaalAlarms"

    @ReactMethod
    fun syncRosterAlarms(json: String, promise: Promise) {
        try {
            promise.resolve(NurseKaalRosterAlarms.sync(context, json))
        } catch (e: Exception) {
            Log.e("NurseKaalAlarm", "Roster alarm sync failed", e)
            promise.reject("ROSTER_ALARM_SYNC_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun requestFullScreenAlarmAccess(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT < 34) {
                promise.resolve(true)
                return
            }

            val manager = context.getSystemService(
                Context.NOTIFICATION_SERVICE
            ) as NotificationManager

            if (manager.canUseFullScreenIntent()) {
                promise.resolve(true)
                return
            }

            val intent = Intent(
                Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                Uri.parse("package:${context.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }

            context.startActivity(intent)
            promise.resolve(false)
        } catch (e: Exception) {
            promise.reject("FULL_SCREEN_PERMISSION_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun canScheduleExactAlarms(
        promise: Promise
    ) {

        promise.resolve(
            NurseKaalAlarmScheduler.canSchedule(
                context
            )
        )
    }

    @ReactMethod
    fun requestExactAlarmAccess(
        promise: Promise
    ) {

        try {

            if (
                NurseKaalAlarmScheduler.canSchedule(
                    context
                )
            ) {

                promise.resolve(true)

                return
            }

            if (Build.VERSION.SDK_INT >= 31) {

                val intent = Intent(

                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,

                    Uri.parse(
                        "package:${context.packageName}"
                    )

                ).apply {

                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK
                    )
                }

                context.startActivity(intent)

                // The user still needs to grant access.
                promise.resolve(false)

            } else {

                promise.resolve(true)
            }

        } catch (e: Exception) {

            promise.reject(
                "ALARM_PERMISSION_ERROR",
                e.message,
                e
            )
        }
    }

    @ReactMethod
    fun scheduleTestAlarm(
        delaySeconds: Double,
        promise: Promise
    ) {

        try {

            if (
                !NurseKaalAlarmScheduler.canSchedule(
                    context
                )
            ) {

                promise.reject(
                    "EXACT_ALARM_PERMISSION",
                    "Allow Alarms & reminders first."
                )

                return
            }

            if (
                Build.VERSION.SDK_INT >= 33 &&
                context.checkSelfPermission(
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {

                promise.reject(
                    "NOTIFICATION_PERMISSION",
                    "Allow notifications first."
                )

                return
            }

            val notificationManager =
                context.getSystemService(
                    Context.NOTIFICATION_SERVICE
                ) as NotificationManager

            if (
                !notificationManager
                    .areNotificationsEnabled()
            ) {

                promise.reject(
                    "NOTIFICATIONS_DISABLED",
                    "Enable NurseKaal notifications."
                )

                return
            }

            NurseKaalAlarmService.createChannel(
                context
            )

            if (Build.VERSION.SDK_INT >= 26) {

                val channel =
                    notificationManager
                        .getNotificationChannel(
                            NurseKaalAlarmService.CHANNEL_ID
                        )

                if (
                    channel?.importance ==
                    NotificationManager.IMPORTANCE_NONE
                ) {

                    promise.reject(
                        "ALARM_CHANNEL_DISABLED",
                        "Enable the Wake-up alarms notification category."
                    )

                    return
                }
            }

            require(delaySeconds.isFinite()) {
                "Invalid alarm delay"
            }

            val delay =
                delaySeconds
                    .coerceIn(5.0, 300.0)
                    .toLong()

            NurseKaalAlarmScheduler.cancelTest(
                context
            )

            val triggerAt =
                System.currentTimeMillis() +
                    delay * 1000L

            NurseKaalAlarmScheduler.scheduleTest(
                context,
                triggerAt
            )

            promise.resolve(
                triggerAt.toDouble()
            )

        } catch (e: Exception) {

            promise.reject(
                "ALARM_SCHEDULE_ERROR",
                e.message,
                e
            )
        }
    }

    @ReactMethod
    fun cancelTestAlarm(
        promise: Promise
    ) {

        try {

            NurseKaalAlarmScheduler.cancelTest(
                context
            )

            promise.resolve(true)

        } catch (e: Exception) {

            promise.reject(
                "ALARM_CANCEL_ERROR",
                e.message,
                e
            )
        }
    }
}
