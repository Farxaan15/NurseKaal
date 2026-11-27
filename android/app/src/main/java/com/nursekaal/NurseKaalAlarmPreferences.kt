
package com.nursekaal

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap

// ==========================================
// ALARM PREFERENCES MODEL
// ==========================================

data class NurseKaalAlarmSettings(
    val toneUri: String = "",
    val toneName: String = "System default",
    val volume: Int = 85,
    val vibration: Boolean = true,
    val gradual: Boolean = true,
    val snoozeMinutes: Int = 1,
    val ringMinutes: Int = 2
)

// ==========================================
// PERSISTENT NATIVE STORAGE
// ==========================================

object NurseKaalAlarmPreferences {

    private const val PREFS =
        "nursekaal_alarm_preferences"

    fun load(
        context: Context
    ): NurseKaalAlarmSettings {

        val prefs = context.getSharedPreferences(
            PREFS,
            Context.MODE_PRIVATE
        )

        return NurseKaalAlarmSettings(

            toneUri = prefs.getString(
                "toneUri", ""
            ).orEmpty(),

            toneName = prefs.getString(
                "toneName", "System default"
            ) ?: "System default",

            volume = prefs.getInt(
                "volume", 85
            ).coerceIn(10, 100),

            vibration = prefs.getBoolean(
                "vibration", true
            ),

            gradual = prefs.getBoolean(
                "gradual", true
            ),

            snoozeMinutes = prefs.getInt(
                "snoozeMinutes", 1
            ).coerceIn(1, 15),

            ringMinutes = prefs.getInt(
                "ringMinutes", 2
            ).coerceIn(2, 15)
        )
    }

    fun save(
        context: Context,
        settings: NurseKaalAlarmSettings
    ) {

        val saved = context.getSharedPreferences(
            PREFS,
            Context.MODE_PRIVATE
        ).edit()

            .putString("toneUri", settings.toneUri)
            .putString("toneName", settings.toneName)
            .putInt("volume", settings.volume)
            .putBoolean("vibration", settings.vibration)
            .putBoolean("gradual", settings.gradual)

            .putInt(
                "snoozeMinutes",
                settings.snoozeMinutes
            )

            .putInt(
                "ringMinutes",
                settings.ringMinutes
            )

            .commit()

        check(saved) {
            "Could not save alarm preferences"
        }
    }

    fun fromMap(
        data: ReadableMap
    ): NurseKaalAlarmSettings {

        val toneUri =
            data.getString("toneUri").orEmpty()

        require(
            toneUri.isEmpty() ||
                Uri.parse(toneUri).scheme == "content"
        ) {
            "Unsupported alarm tone URI"
        }

        return NurseKaalAlarmSettings(

            toneUri = toneUri,

            toneName = data.getString(
                "toneName"
            ) ?: "System default",

            volume = data.getInt(
                "volume"
            ).coerceIn(10, 100),

            vibration =
                data.getBoolean("vibration"),

            gradual =
                data.getBoolean("gradual"),

            snoozeMinutes =
                data.getInt("snoozeMinutes")
                    .coerceIn(1, 15),

            ringMinutes =
                data.getInt("ringMinutes")
                    .coerceIn(2, 15)
        )
    }
}

// ==========================================
// SHARED ALARM AUDIO ENGINE
// ==========================================

object NurseKaalAlarmAudio {

    @Volatile
    var ringing: Boolean = false

    fun createPlayer(
        context: Context,
        settings: NurseKaalAlarmSettings,
        initialVolume: Float,
        allowFallback: Boolean = true
    ): MediaPlayer {

        val defaultUri =
            RingtoneManager.getDefaultUri(
                RingtoneManager.TYPE_ALARM
            )

        val selectedUri =
            if (settings.toneUri.isBlank()) {
                defaultUri
            } else {
                Uri.parse(settings.toneUri)
            }

        val candidates =
            if (allowFallback) {

                listOfNotNull(
                    selectedUri,
                    defaultUri,

                    RingtoneManager.getDefaultUri(
                        RingtoneManager.TYPE_RINGTONE
                    )
                ).distinct()

            } else {

                listOfNotNull(selectedUri)
            }

        var lastError: Exception? = null

        for (uri in candidates) {

            val media = MediaPlayer()

            try {

                val attributes =
                    AudioAttributes.Builder()

                        .setUsage(
                            AudioAttributes.USAGE_ALARM
                        )

                        .setContentType(
                            AudioAttributes.CONTENT_TYPE_MUSIC
                        )

                        .build()

                media.setAudioAttributes(
                    attributes
                )

                media.setDataSource(
                    context,
                    uri
                )

                media.isLooping = true

                val gain =
                    initialVolume.coerceIn(0f, 1f)

                media.setVolume(gain, gain)

                media.prepare()

                media.start()

                Log.i(
                    "NurseKaalAlarm",
                    "Alarm audio started: $uri"
                )

                return media

            } catch (e: Exception) {

                lastError = e

                media.release()

                Log.w(
                    "NurseKaalAlarm",
                    "Unable to play selected tone",
                    e
                )
            }
        }

        throw IllegalStateException(
            "No playable alarm tone available",
            lastError
        )
    }
}

// ==========================================
// TEMPORARY SOUND PREVIEW
// ==========================================

object NurseKaalAlarmPreview {

    private val handler =
        Handler(Looper.getMainLooper())

    private var player: MediaPlayer? = null

    private val timeout = Runnable {
        stop()
    }

    fun play(
        context: Context,
        settings: NurseKaalAlarmSettings
    ) {

        stop()

        check(!NurseKaalAlarmAudio.ringing) {
            "Dismiss the active alarm first."
        }

        player = NurseKaalAlarmAudio.createPlayer(

            context = context,

            settings = settings,

            initialVolume =
                settings.volume / 100f,

            allowFallback = false
        )

        handler.postDelayed(
            timeout,
            8000L
        )
    }

    fun stop() {

        handler.removeCallbacks(timeout)

        try {
            player?.stop()
        } catch (_: Exception) {
        }

        try {
            player?.release()
        } catch (_: Exception) {
        }

        player = null
    }
}

// ==========================================
// REACT NATIVE PREFERENCES BRIDGE
// ==========================================

class NurseKaalAlarmPreferencesModule(
    private val context: ReactApplicationContext
) : ReactContextBaseJavaModule(context),
    LifecycleEventListener {

    private val mainHandler =
        Handler(Looper.getMainLooper())

    init {
        context.addLifecycleEventListener(this)
    }

    override fun getName(): String =
        "NurseKaalAlarmPreferences"

    @ReactMethod
    fun getSettings(promise: Promise) {

        try {

            val settings =
                NurseKaalAlarmPreferences.load(
                    context
                )

            val result = Arguments.createMap()

            result.putString(
                "toneUri",
                settings.toneUri
            )

            result.putString(
                "toneName",
                settings.toneName
            )

            result.putInt(
                "volume",
                settings.volume
            )

            result.putBoolean(
                "vibration",
                settings.vibration
            )

            result.putBoolean(
                "gradual",
                settings.gradual
            )

            result.putInt(
                "snoozeMinutes",
                settings.snoozeMinutes
            )

            result.putInt(
                "ringMinutes",
                settings.ringMinutes
            )

            promise.resolve(result)

        } catch (e: Exception) {

            promise.reject(
                "ALARM_SETTINGS_ERROR",
                e.message,
                e
            )
        }
    }

    @ReactMethod
    fun saveSettings(
        data: ReadableMap,
        promise: Promise
    ) {

        try {

            val settings =
                NurseKaalAlarmPreferences.fromMap(
                    data
                )

            NurseKaalAlarmPreferences.save(
                context,
                settings
            )

            promise.resolve(true)

        } catch (e: Exception) {

            promise.reject(
                "ALARM_SETTINGS_SAVE_ERROR",
                e.message,
                e
            )
        }
    }

    @ReactMethod
    fun getAlarmTones(promise: Promise) {

        val result = Arguments.createArray()

        val defaultTone = Arguments.createMap()

        defaultTone.putString("uri", "")

        defaultTone.putString(
            "name",
            "System default"
        )

        result.pushMap(defaultTone)

        try {

            val ringtoneManager =
                RingtoneManager(context)

            ringtoneManager.setType(
                RingtoneManager.TYPE_ALARM
            )

            val seen = mutableSetOf<String>()

            ringtoneManager.cursor?.use { cursor ->

                for (index in 0 until cursor.count) {

                    if (!cursor.moveToPosition(index)) {
                        continue
                    }

                    val name = cursor.getString(
                        RingtoneManager.TITLE_COLUMN_INDEX
                    ) ?: "Alarm tone"

                    val uri =
                        ringtoneManager.getRingtoneUri(
                            index
                        )?.toString() ?: continue

                    if (!seen.add(uri)) {
                        continue
                    }

                    val item =
                        Arguments.createMap()

                    item.putString("uri", uri)

                    item.putString("name", name)

                    result.pushMap(item)
                }
            }

        } catch (e: Exception) {

            Log.w(
                "NurseKaalAlarm",
                "Could not enumerate all alarm tones",
                e
            )
        }

        promise.resolve(result)
    }

    @ReactMethod
    fun previewTone(
        data: ReadableMap,
        promise: Promise
    ) {

        try {

            val settings =
                NurseKaalAlarmPreferences.fromMap(
                    data
                )

            mainHandler.post {

                try {

                    NurseKaalAlarmPreview.play(
                        context,
                        settings
                    )

                    promise.resolve(true)

                } catch (e: Exception) {

                    promise.reject(
                        "ALARM_PREVIEW_ERROR",
                        e.message,
                        e
                    )
                }
            }

        } catch (e: Exception) {

            promise.reject(
                "ALARM_PREVIEW_ERROR",
                e.message,
                e
            )
        }
    }

    @ReactMethod
    fun stopPreview(promise: Promise) {

        mainHandler.post {

            NurseKaalAlarmPreview.stop()

            promise.resolve(true)
        }
    }

    override fun onHostResume() {
    }

    override fun onHostPause() {

        mainHandler.post {
            NurseKaalAlarmPreview.stop()
        }
    }

    override fun onHostDestroy() {

        mainHandler.post {
            NurseKaalAlarmPreview.stop()
        }
    }

    override fun invalidate() {

        context.removeLifecycleEventListener(this)

        mainHandler.post {
            NurseKaalAlarmPreview.stop()
        }

        super.invalidate()
    }
}
