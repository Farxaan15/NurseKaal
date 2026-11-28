
package com.nursekaal

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.SimpleTimeZone

/** Home screen only. No alarm or notification permission required. */
class NurseKaalWidgetProvider : AppWidgetProvider() {

    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED ->
                NurseKaalWidgetStore.refresh(context)

            else -> super.onReceive(context, intent)
        }
    }

    override fun onUpdate(
        context: Context,
        manager: AppWidgetManager,
        ids: IntArray
    ) {
        NurseKaalWidgetStore.refresh(context)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        manager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        NurseKaalWidgetStore.refresh(context)
    }
}

/** Separate, minimal native copy of the roster. Never changes ringing alarms. */
object NurseKaalWidgetStore {

    private const val PREFS = "nursekaal_widget_v1"
    private const val PLAN = "plan"
    private const val TAG = "NurseKaalWidget"

    private val working = setOf("day", "night", "work")

    private fun prefs(context: Context) =
        context.getSharedPreferences(
            PREFS,
            Context.MODE_PRIVATE
        )

    // --------------------------------------------------
    // SAVE WIDGET SCHEDULE
    // --------------------------------------------------

    @Synchronized
    fun sync(context: Context, incoming: JSONObject): Boolean {

        val offset = incoming.optInt("offset", 9999)

        require(offset in -720..840) {
            "Invalid widget hospital offset"
        }

        val days = incoming.getJSONArray("days")

        require(days.length() <= 5000) {
            "Too many widget dates"
        }

        val sanitized = org.json.JSONArray()
        val seen = HashSet<String>()

        for (i in 0 until days.length()) {

            val day = days.getJSONObject(i)
            val date = day.getString("date")

            require(
                Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}")
                    .matches(date) && seen.add(date)
            ) {
                "Invalid or duplicate widget date"
            }

            val kind = day.optString("kind", "unknown")

            val row = JSONObject()
                .put("date", date)
                .put("kind", kind)

            if (
                kind in working &&
                day.optLong("start", 0L) > 0L
            ) {
                row.put("start", day.getLong("start"))
                row.put("alarm", day.optLong("alarm", 0L))
            }

            sanitized.put(row)
        }

        val plan = JSONObject()
            .put("offset", offset)
            .put("days", sanitized)

        check(
            prefs(context)
                .edit()
                .putString(PLAN, plan.toString())
                .commit()
        ) {
            "Could not save widget schedule"
        }

        refresh(context)

        return true
    }

    // --------------------------------------------------
    // HOSPITAL DATE AND TIME
    // --------------------------------------------------

    private fun formatter(
        pattern: String,
        offset: Int
    ): SimpleDateFormat {

        return SimpleDateFormat(pattern, Locale.US).apply {
            timeZone = SimpleTimeZone(
                offset * 60000,
                "Hospital"
            )
        }
    }

    private fun zoneLabel(offset: Int): String {

        val abs = kotlin.math.abs(offset)

        return String.format(
            Locale.US,
            "UTC%s%02d:%02d",
            if (offset < 0) "-" else "+",
            abs / 60,
            abs % 60
        )
    }

    // --------------------------------------------------
    // SHIFT COUNTDOWN
    // --------------------------------------------------

    private fun formatCountdown(
        target: Long,
        now: Long
    ): String {

        val remaining =
            (target - now).coerceAtLeast(0L)

        val totalMinutes =
            remaining / 60_000L

        val days =
            totalMinutes / 1440L

        val hours =
            (totalMinutes % 1440L) / 60L

        val minutes =
            totalMinutes % 60L

        val dayLabel =
            if (days == 1L) "day" else "days"

        val hourLabel =
            if (hours == 1L) "hr" else "hrs"

        val minuteLabel =
            if (minutes == 1L) "min" else "mins"

        return when {

            remaining == 0L ->
                "Duty starting now"

            totalMinutes == 0L ->
                "Less than 1 min"

            days > 0L ->
                "$days $dayLabel, $hours $hourLabel and $minutes $minuteLabel"

            hours > 0L ->
                "$hours $hourLabel and $minutes $minuteLabel"

            else ->
                "$minutes $minuteLabel"
        }
    }

    // --------------------------------------------------
    // REFRESH HOME SCREEN WIDGET
    // --------------------------------------------------

    @Synchronized
    fun refresh(context: Context) {

        try {

            val manager =
                AppWidgetManager.getInstance(context)

            val component = ComponentName(
                context,
                NurseKaalWidgetProvider::class.java
            )

            val ids =
                manager.getAppWidgetIds(component)

            if (ids.isEmpty()) return

            val raw =
                prefs(context).getString(PLAN, null)

            val plan =
                raw?.let { JSONObject(it) }

            val offset =
                plan?.optInt("offset", 180) ?: 180

            val now =
                System.currentTimeMillis()

            val today =
                formatter("yyyy-MM-dd", offset)
                    .format(Date(now))

            val days =
                plan?.optJSONArray("days")

            var status = ""
            var next: JSONObject? = null

            // ------------------------------------------
            // FIND NEXT CONFIRMED WORKING SHIFT
            // ------------------------------------------

            if (days != null) {

                for (i in 0 until days.length()) {

                    val row = days.getJSONObject(i)

                    val kind = row.optString("kind")

                    if (row.optString("date") == today) {
                        status = kind
                    }

                    val start =
                        row.optLong("start", 0L)

                    if (
                        kind in working &&
                        start > now &&
                        start < (
                            next?.optLong(
                                "start",
                                Long.MAX_VALUE
                            ) ?: Long.MAX_VALUE
                        )
                    ) {
                        next = row
                    }
                }
            }

            val selected = next

            // ------------------------------------------
            // WIDGET HEADING
            // ------------------------------------------

            val heading = when {

                status == "off" ->
                    "NURSEKAAL · OFF TODAY"

                selected == null ->
                    "NURSEKAAL · MY SCHEDULE"

                selected.optString("date") == today ->
                    "NURSEKAAL · DUTY TODAY"

                else ->
                    "NURSEKAAL · NEXT DUTY"
            }

            val title: String
            val dateText: String
            val wake: String
            val countdownText: String

            // ------------------------------------------
            // UPCOMING SHIFT DETAILS
            // ------------------------------------------

            if (selected != null) {

                title = when (
                    selected.optString("kind")
                ) {
                    "day" -> "Day duty"
                    "night" -> "Night duty"
                    else -> "Working duty"
                }

                val start =
                    selected.getLong("start")

                val alarm =
                    selected.optLong("alarm", 0L)

                // Exact shift starting time.

                dateText =
                    formatter("h:mm a", offset)
                        .format(Date(start))

                // Date and remaining time.

                val shiftDate =
                    formatter("EEE, dd MMM", offset)
                        .format(Date(start))

                countdownText =
                    "$shiftDate - ${formatCountdown(start, now)}"

                // Planned wake-up time.

                wake = when {

                    alarm <= 0L ->
                        "Wake-up unavailable"

                    alarm <= now ->
                        "Wake-up plan passed"

                    formatter("yyyy-MM-dd", offset)
                        .format(Date(alarm)) ==
                        formatter("yyyy-MM-dd", offset)
                            .format(Date(start)) ->

                        "Wake-up plan · " +
                            formatter("h:mm a", offset)
                                .format(Date(alarm))

                    else ->

                        "Plan · " +
                            formatter("dd MMM h:mm a", offset)
                                .format(Date(alarm))
                }

            } else {

                // No future working shift.

                title = when {

                    raw == null ->
                        "Set up your widget"

                    status == "off" ->
                        "Day off today"

                    else ->
                        "No upcoming duty"
                }

                dateText =
                    if (raw == null)
                        "Open app to sync roster"
                    else
                        "No future timed duty"

                wake =
                    if (raw == null)
                        "Stored on this phone"
                    else
                        "Tap to view calendar"

                countdownText = ""
            }

            // ------------------------------------------
            // DYNAMIC SHIFT ICON
            // ------------------------------------------

            val icon = when (
                selected?.optString("kind")
            ) {

                "day" ->
                    R.drawable.nursekaal_widget_day

                "night" ->
                    R.drawable.nursekaal_widget_night

                else ->

                    if (
                        selected == null &&
                        status == "off"
                    )
                        R.drawable.nursekaal_widget_off
                    else
                        R.drawable.nursekaal_widget_other
            }

            // ------------------------------------------
            // RENDER WIDGET
            // ------------------------------------------

            val views = RemoteViews(
                context.packageName,
                R.layout.nursekaal_widget
            )

            views.setImageViewResource(
                R.id.nk_widget_icon,
                icon
            )

            views.setViewVisibility(
                R.id.nk_widget_wake_icon,
                if (selected != null)
                    View.VISIBLE
                else
                    View.GONE
            )

            views.setTextViewText(
                R.id.nk_widget_header,
                heading
            )

            views.setTextViewText(
                R.id.nk_widget_title,
                title
            )

            views.setTextViewText(
                R.id.nk_widget_date,
                dateText
            )

            views.setTextViewText(
                R.id.nk_widget_countdown,
                countdownText
            )

            views.setViewVisibility(
                R.id.nk_widget_countdown,
                if (selected != null)
                    View.VISIBLE
                else
                    View.GONE
            )

            views.setTextViewText(
                R.id.nk_widget_wake,
                wake
            )

            views.setTextViewText(
                R.id.nk_widget_footer,
                zoneLabel(offset)
            )

            // ------------------------------------------
            // TAP WIDGET TO OPEN NURSEKAAL
            // ------------------------------------------

            val launch =
                context.packageManager
                    .getLaunchIntentForPackage(
                        context.packageName
                    )

            if (launch != null) {

                launch.addFlags(
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
                )

                val pending = PendingIntent.getActivity(
                    context,
                    28001,
                    launch,
                    PendingIntent.FLAG_UPDATE_CURRENT or
                        PendingIntent.FLAG_IMMUTABLE
                )

                views.setOnClickPendingIntent(
                    R.id.nk_widget_root,
                    pending
                )
            }

            // ------------------------------------------
            // PUBLISH UPDATED WIDGET
            // ------------------------------------------

            manager.updateAppWidget(ids, views)

            Log.i(
                TAG,
                "Updated ${ids.size} widget(s); " +
                "next=${selected?.optString("date") ?: "none"}"
            )

        } catch (e: Exception) {

            Log.e(
                TAG,
                "Widget refresh failed",
                e
            )
        }
    }
}
