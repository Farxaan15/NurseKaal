
package com.nursekaal

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

// Shared state between the ringing service
// and the native alarm activity.

object NurseKaalAlarmScreenState {

    @Volatile
    var powerSnoozeArmed = false
}

class NurseKaalAlarmActivity : Activity() {

    private val handler =
        Handler(Looper.getMainLooper())

    private lateinit var clockText: TextView

    private lateinit var dateText: TextView

    private val backgroundColor =
        Color.parseColor("#102F38")

    private val accentColor =
        Color.parseColor("#9DE3D3")

    private val whiteColor =
        Color.parseColor("#FFFFFF")

    private val mutedColor =
        Color.parseColor("#B3DAD5")

    // Check whether the alarm is still ringing.
    // Close this activity after snooze, dismissal,
    // cancellation or automatic ringing timeout.

    private val refresh = object : Runnable {

        override fun run() {

            if (!NurseKaalAlarmAudio.ringing) {

                finish()

                return
            }

            val currentTime = Date()

            clockText.text =
                SimpleDateFormat(
                    "hh:mm a",
                    Locale.getDefault()
                ).format(currentTime)

            dateText.text =
                SimpleDateFormat(
                    "EEEE, d MMMM yyyy",
                    Locale.getDefault()
                ).format(currentTime)

            armPowerButtonSnooze()

            handler.postDelayed(this, 250L)
        }
    }

    override fun onCreate(
        savedInstanceState: Bundle?
    ) {

        super.onCreate(savedInstanceState)

        if (!NurseKaalAlarmAudio.ringing) {

            finish()

            return
        }

        configureWindow()

        createInterface()

        handler.post(refresh)
    }

    // ======================================
    // LOCK-SCREEN PRESENTATION
    // ======================================

    @Suppress("DEPRECATION")
    private fun configureWindow() {

        if (Build.VERSION.SDK_INT >= 27) {

            setShowWhenLocked(true)

            setTurnScreenOn(true)

        } else {

            window.addFlags(

                WindowManager.LayoutParams
                    .FLAG_SHOW_WHEN_LOCKED or

                WindowManager.LayoutParams
                    .FLAG_TURN_SCREEN_ON
            )
        }

        window.addFlags(
            WindowManager.LayoutParams
                .FLAG_KEEP_SCREEN_ON
        )

        window.statusBarColor =
            backgroundColor

        window.navigationBarColor =
            backgroundColor
    }

    // ======================================
    // NATIVE UI HELPERS
    // ======================================

    private fun dp(value: Int): Int {

        return (
            value * resources.displayMetrics.density
        ).toInt()
    }

    private fun rounded(
        color: Int,
        radius: Int
    ): GradientDrawable {

        return GradientDrawable().apply {

            setColor(color)

            cornerRadius =
                dp(radius).toFloat()
        }
    }

    private fun text(
        value: String,
        size: Float,
        color: Int,
        bold: Boolean = false
    ): TextView {

        return TextView(this).apply {

            text = value

            textSize = size

            setTextColor(color)

            gravity = Gravity.CENTER

            includeFontPadding = false

            typeface = Typeface.create(
                "sans-serif",
                if (bold) {
                    Typeface.BOLD
                } else {
                    Typeface.NORMAL
                }
            )
        }
    }

    private fun addSpace(
        parent: LinearLayout,
        height: Int
    ) {

        parent.addView(

            View(this),

            LinearLayout.LayoutParams(
                1,
                dp(height)
            )
        )
    }

    private fun actionButton(
        label: String,
        bg: Int,
        fg: Int,
        onClick: () -> Unit
    ): TextView {

        return text(
            label,
            19f,
            fg,
            true
        ).apply {

            background =
                rounded(bg, 20)

            minHeight = dp(68)

            setPadding(
                dp(14),
                dp(16),
                dp(14),
                dp(16)
            )

            isClickable = true

            isFocusable = true

            contentDescription = label

            setOnClickListener {
                onClick()
            }
        }
    }

    // ======================================
    // ALARM SCREEN DESIGN
    // ======================================

    @Suppress("DEPRECATION")
    private fun createInterface() {

        val settings =
            NurseKaalAlarmPreferences.load(this)

        val scroll = ScrollView(this).apply {

            setBackgroundColor(
                backgroundColor
            )

            isFillViewport = true

            isVerticalScrollBarEnabled = false
        }

        val root = LinearLayout(this).apply {

            orientation =
                LinearLayout.VERTICAL

            gravity =
                Gravity.CENTER

            setPadding(
                dp(24),
                dp(24),
                dp(24),
                dp(24)
            )
        }

        // Respect Android system bars and
        // edge-to-edge display requirements.

        root.setOnApplyWindowInsetsListener {
            view,
            insets ->

            if (Build.VERSION.SDK_INT >= 30) {

                val safeInsets = insets.getInsets(

                    WindowInsets.Type.systemBars() or

                    WindowInsets.Type.displayCutout()
                )

                view.setPadding(

                    dp(24) + safeInsets.left,

                    dp(24) + safeInsets.top,

                    dp(24) + safeInsets.right,

                    dp(24) + safeInsets.bottom
                )

            } else {

                view.setPadding(

                    dp(24) +
                        insets.systemWindowInsetLeft,

                    dp(24) +
                        insets.systemWindowInsetTop,

                    dp(24) +
                        insets.systemWindowInsetRight,

                    dp(24) +
                        insets.systemWindowInsetBottom
                )
            }

            insets
        }

        val alarmSymbol = text(
            "⏰",
            49f,
            accentColor
        )

        root.addView(alarmSymbol)

        addSpace(root, 18)

        val brand = text(
            "N U R S E K A A L",
            14f,
            accentColor,
            true
        )

        root.addView(brand)

        addSpace(root, 16)

        root.addView(
            text(
                "Time to wake up",
                25f,
                whiteColor,
                true
            )
        )

        addSpace(root, 25)

        clockText = text(
            "",
            46f,
            whiteColor,
            true
        )

        clockText.isSingleLine = true

        if (Build.VERSION.SDK_INT >= 26) {

            clockText
                .setAutoSizeTextTypeUniformWithConfiguration(
                    26,
                    46,
                    1,
                    android.util.TypedValue
                        .COMPLEX_UNIT_SP
                )
        }

        root.addView(
            clockText,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(72)
            )
        )

        addSpace(root, 8)

        dateText = text(
            "",
            15f,
            mutedColor
        )

        root.addView(dateText)

        addSpace(root, 30)

        // Information card.

        val infoCard = LinearLayout(this).apply {

            orientation =
                LinearLayout.VERTICAL

            gravity = Gravity.CENTER

            background = rounded(
                Color.parseColor("#254651"),
                23
            )

            setPadding(
                dp(18),
                dp(23),
                dp(18),
                dp(23)
            )
        }

       infoCard.addView(
            text(
                NurseKaalRosterAlarms.displayTitle
                    ?: "Wake-up alarm",
                23f,
                whiteColor,
                true
            )
        )

        addSpace(infoCard, 10)

       infoCard.addView(
            text(
                listOfNotNull(
                    NurseKaalRosterAlarms.displaySubtitle,
                    settings.toneName
                ).joinToString("\n"),
                15f,
                mutedColor
            )
        )

        addSpace(infoCard, 8)

        infoCard.addView(
            text(
                if (settings.vibration) {
                    "Sound and vibration"
                } else {
                    "Sound only"
                },
                13f,
                accentColor
            )
        )

        root.addView(
            infoCard,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        addSpace(root, 30)

        // Large snooze button.

        root.addView(

            actionButton(

                "Snooze · ${settings.snoozeMinutes} min",

                Color.parseColor("#35606A"),

                whiteColor

            ) {

                sendAlarmAction(
                    NurseKaalAlarmService.ACTION_SNOOZE
                )
            },

            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        addSpace(root, 13)

        // Large dismiss button.

        root.addView(

            actionButton(

                "Dismiss alarm",

                Color.parseColor("#E9F5F1"),

                backgroundColor

            ) {

                sendAlarmAction(
                    NurseKaalAlarmService.ACTION_DISMISS
                )
            },

            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        addSpace(root, 25)

        root.addView(
            text(
                "Volume + / −  ·  Power",
                14f,
                accentColor,
                true
            )
        )

        addSpace(root, 10)

        root.addView(
            text(
                "Press a volume button or turn off " +
                    "the alarm screen to snooze.",
                13f,
                mutedColor
            )
        )

        addSpace(root, 25)

        root.addView(
            text(
                "Your schedule. Your rest. Your care.",
                12f,
                mutedColor
            )
        )

        scroll.addView(
            root,
            android.widget.FrameLayout.LayoutParams(
                android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                android.view.ViewGroup.LayoutParams.WRAP_CONTENT
            )
        )

        setContentView(scroll)

        root.requestApplyInsets()
    }

    // ======================================
    // HARDWARE VOLUME BUTTONS
    // ======================================

    override fun dispatchKeyEvent(
        event: KeyEvent
    ): Boolean {

        val volumeButton =

            event.keyCode ==
                KeyEvent.KEYCODE_VOLUME_UP ||

            event.keyCode ==
                KeyEvent.KEYCODE_VOLUME_DOWN

        if (
            volumeButton &&
            NurseKaalAlarmAudio.ringing
        ) {

            if (event.action == KeyEvent.ACTION_UP) {

                sendAlarmAction(
                    NurseKaalAlarmService.ACTION_SNOOZE
                )
            }

            // Consume the button press instead
            // of changing the system volume.

            return true
        }

        return super.dispatchKeyEvent(event)
    }

    // ======================================
    // POWER BUTTON SNOOZE ARMING
    // ======================================

    private fun armPowerButtonSnooze() {

        val powerManager =
            getSystemService(
                Context.POWER_SERVICE
            ) as PowerManager

        if (
            NurseKaalAlarmAudio.ringing &&
            hasWindowFocus() &&
            powerManager.isInteractive
        ) {

            NurseKaalAlarmScreenState
                .powerSnoozeArmed = true
        }
    }

    override fun onWindowFocusChanged(
        hasFocus: Boolean
    ) {

        super.onWindowFocusChanged(hasFocus)

        if (hasFocus) {

            armPowerButtonSnooze()
        }
    }

    // ======================================
    // NATIVE ALARM ACTIONS
    // ======================================

    private fun sendAlarmAction(
        actionName: String
    ) {

        if (!NurseKaalAlarmAudio.ringing) {

            finish()

            return
        }

        val intent = Intent(
            this,
            NurseKaalAlarmService::class.java
        ).apply {

            action = actionName
        }

        startService(intent)
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {

        // Back must not accidentally
        // dismiss a wake-up alarm.

        if (!NurseKaalAlarmAudio.ringing) {

            super.onBackPressed()
        }
    }

    override fun onDestroy() {

        handler.removeCallbacksAndMessages(null)

        super.onDestroy()
    }



    override fun onNewIntent(intent: Intent) {

    super.onNewIntent(intent)

    setIntent(intent)

    if (NurseKaalAlarmAudio.ringing) {

        createInterface()

    } else {

        finish()
    }
}


}
