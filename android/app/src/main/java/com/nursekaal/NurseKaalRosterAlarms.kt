package com.nursekaal

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/** Native persisted alarm ledger. One stable PendingIntent per roster date. */
object NurseKaalRosterAlarms {
    private const val PREFS = "nursekaal_roster_alarms_v1"
    private const val KEY = "records"
    private const val ENABLED_KEY = "enabled"
    private const val TAG = "NurseKaalAlarm"
    private const val REQUEST_CODE = 25100
    const val EXTRA_DATE = "roster_date"
    const val EXTRA_TRIGGER = "roster_trigger"

    @Volatile var displayTitle: String? = null
        private set
    @Volatile var displaySubtitle: String? = null
        private set

    data class Record(
        val date: String,
        val code: String,
        val kind: String,
        val time: String,
        val startAt: Long,
        val alarmAt: Long,
        val triggerAt: Long,
        val state: String
    ) {
        fun sameSchedule(other: Record): Boolean =
            date == other.date && code == other.code && kind == other.kind &&
                time == other.time && startAt == other.startAt && alarmAt == other.alarmAt

        fun toJson(): JSONObject = JSONObject().apply {
            put("date", date); put("code", code); put("kind", kind); put("time", time)
            put("startAt", startAt); put("alarmAt", alarmAt)
            put("triggerAt", triggerAt); put("state", state)
        }
    }

    private fun parse(obj: JSONObject, stored: Boolean): Record {
        val date = obj.getString("date")
        val code = obj.getString("code")
        val kind = obj.getString("kind")
        val time = obj.getString("time")
        val start = obj.getLong("startAt")
        val alarm = obj.getLong("alarmAt")
        require(date.matches(Regex("\\d{4}-\\d{2}-\\d{2}"))) { "Invalid roster date" }
        require(code.isNotBlank() && code.length <= 32) { "Invalid shift code" }
        require(kind in setOf("day", "night", "work")) { "Invalid shift kind" }
        require(time.matches(Regex("(?:[01]\\d|2[0-3]):[0-5]\\d"))) { "Invalid shift time" }
        require(start > 0 && alarm > 0 && alarm <= start && start - alarm <= 1440L * 60000L) {
            "Invalid shift alarm time"
        }
        val trigger = if (stored) obj.getLong("triggerAt") else alarm
        val state = if (stored) obj.getString("state") else "pending"
        require(trigger > 0 && state in setOf("pending", "snoozed", "consumed", "skipped"))
        return Record(date, code, kind, time, start, alarm, trigger, state)
    }

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun load(context: Context): LinkedHashMap<String, Record> {
        val array = JSONArray(prefs(context).getString(KEY, "[]") ?: "[]")
        val records = linkedMapOf<String, Record>()
        for (i in 0 until array.length()) {
            val item = parse(array.getJSONObject(i), true)
            records[item.date] = item
        }
        return records
    }

    private fun save(context: Context, records: Map<String, Record>, enabled: Boolean? = null) {
        val array = JSONArray()
        records.values.forEach { array.put(it.toJson()) }
        val editor = prefs(context).edit().putString(KEY, array.toString())
        if (enabled != null) editor.putBoolean(ENABLED_KEY, enabled)
        check(editor.commit()) {
            "Could not persist roster alarm ledger"
        }
    }

    private fun manager(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

    private fun ringIntent(context: Context, item: Record): Intent =
        Intent(context, NurseKaalAlarmReceiver::class.java).apply {
            action = NurseKaalAlarmScheduler.ACTION_RING
            // Extras alone do not distinguish Android PendingIntents.
            data = Uri.parse("nursekaal://roster-alarm/${item.date}")
            putExtra(EXTRA_DATE, item.date)
            putExtra(EXTRA_TRIGGER, item.triggerAt)
        }

    private fun schedule(context: Context, item: Record) {
        check(NurseKaalAlarmScheduler.canSchedule(context)) { "Allow Alarms & reminders first." }
        val ring = PendingIntent.getBroadcast(context, REQUEST_CODE, ringIntent(context, item),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val showIntent = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        val show = PendingIntent.getActivity(context, REQUEST_CODE + 1, showIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        manager(context).setAlarmClock(AlarmManager.AlarmClockInfo(item.triggerAt, show), ring)
        Log.i(TAG, "Roster alarm scheduled: ${item.date} ${item.code} at ${item.triggerAt}")
    }

    private fun cancel(context: Context, item: Record) {
        val pending = PendingIntent.getBroadcast(context, REQUEST_CODE, ringIntent(context, item),
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE) ?: return
        manager(context).cancel(pending)
        pending.cancel()
    }

    /** Complete snapshot from the saved roster, never a partial list of changed dates. */
    @Synchronized fun sync(context: Context, json: String): String {
        val payload = JSONObject(json)
        val enabled = payload.getBoolean("enabled")
        val array = payload.getJSONArray("alarms")
        require(array.length() <= 2000) { "Too many roster records; maximum is 2000." }
        val desired = linkedMapOf<String, Record>()
        for (i in 0 until array.length()) {
            val item = parse(array.getJSONObject(i), false)
            require(desired.put(item.date, item) == null) { "Duplicate roster date" }
        }
        val now = System.currentTimeMillis()
        val old = load(context)
        if (!enabled) {
            // Keep consumed history so disabling and re-enabling cannot recreate a dismissed alarm.
            val retained = old.filterValues { it.state == "consumed" }
            save(context, retained, false)
            old.values.filter { it.state != "consumed" }.forEach { cancel(context, it) }
            return status(retained, now, false)
        }
        check(NurseKaalAlarmScheduler.canSchedule(context)) { "Allow Alarms & reminders first." }
        val notifications = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        check(notifications.areNotificationsEnabled()) { "Enable NurseKaal notifications first." }
        NurseKaalAlarmService.createChannel(context)
        if (android.os.Build.VERSION.SDK_INT >= 26) {
            check(notifications.getNotificationChannel(NurseKaalAlarmService.CHANNEL_ID)?.importance != android.app.NotificationManager.IMPORTANCE_NONE) {
                "Enable the Wake-up alarms notification category."
            }
        }
        val next = linkedMapOf<String, Record>()
        desired.values.forEach { item ->
            val prior = old[item.date]
            if (prior != null && prior.sameSchedule(item)) {
                next[item.date] = prior
            } else if (item.alarmAt > now) {
                next[item.date] = item
            } else {
                // Do not immediately ring a historical or already-due imported alarm.
                next[item.date] = item.copy(state = "skipped")
            }
        }
        require(next.values.count { it.state in setOf("pending", "snoozed") && it.triggerAt > now } <= 180) {
            "More than 180 future alarms. Reduce the number of future rosters before syncing."
        }
        // Write first so stale deliveries cannot ring after a roster correction.
        save(context, next, true)
        old.values.forEach { item ->
            val replacement = next[item.date]
            if (replacement == null || !item.sameSchedule(replacement) || replacement.state == "consumed") {
                cancel(context, item)
            }
        }
        // Same identity replaces existing OS alarm, not a duplicate. Re-arm future entries
        // on foreground sync, including after a reboot when the app is opened manually.
        next.values.filter { it.state in setOf("pending", "snoozed") && it.triggerAt > System.currentTimeMillis() }
            .forEach { schedule(context, it) }
        return status(next, System.currentTimeMillis(), true)
    }

    /** Restore future alarms directly from the native ledger after boot or permission recovery.
     * Never recreate consumed/skipped entries, recalculate shift times, or ring overdue entries.
     * The same PendingIntent identity makes repeated recovery idempotent.
     */
    @Synchronized fun restoreFutureAlarms(context: Context) {
        if (!prefs(context).getBoolean(ENABLED_KEY, false)) {
            Log.i(TAG, "Roster recovery skipped: automatic alarms disabled")
            return
        }
        if (!NurseKaalAlarmScheduler.canSchedule(context)) {
            Log.w(TAG, "Roster recovery blocked: exact alarm access missing")
            return
        }
        val now = System.currentTimeMillis()
        val records = load(context)
        val eligible = records.values.filter {
            it.state in setOf("pending", "snoozed") && it.triggerAt > now
        }.sortedBy { it.triggerAt }
        val overdue = records.values.count {
            it.state in setOf("pending", "snoozed", "skipped") &&
                it.triggerAt <= now && it.startAt > now
        }
        var restored = 0
        var failed = 0
        var elapsed = 0
        for (item in eligible) {
            // A very near alarm may have become due during the recovery loop.
            if (item.triggerAt <= System.currentTimeMillis()) {
                elapsed++
                continue
            }
            try {
                schedule(context, item)
                restored++
            } catch (e: Exception) {
                failed++
                Log.e(TAG, "Could not restore roster alarm: ${item.date}", e)
            }
        }
        // Do not mutate the ledger: foreground sync and snooze use the same records.
        Log.i(TAG, "Roster recovery complete: restored=$restored failed=$failed overdue=$overdue elapsed=$elapsed")
    }

    private fun status(records: Map<String, Record>, now: Long, enabled: Boolean): String {
        val pending = if (enabled) records.values.filter { it.state in setOf("pending", "snoozed") && it.triggerAt > now }.sortedBy { it.triggerAt } else emptyList()
        val missed = if (enabled) records.values.count { (it.state == "skipped" && it.startAt > now) || (it.state in setOf("pending", "snoozed") && it.triggerAt <= now && it.startAt > now) } else 0
        return JSONObject().apply {
            put("enabled", enabled)
            put("count", pending.size)
            put("overdue", missed)
            put("next", pending.firstOrNull()?.toJson() ?: JSONObject.NULL)
        }.toString()
    }

    @Synchronized fun peek(context: Context, date: String, trigger: Long): Record? {
        if (!prefs(context).getBoolean(ENABLED_KEY, false)) return null
        val item = load(context)[date] ?: return null
        return item.takeIf { it.state in setOf("pending", "snoozed") && it.triggerAt == trigger && trigger <= System.currentTimeMillis() + 1000L }
    }

    /** Claim before ringing. A normal app sync must not recreate a delivered alarm. */
    @Synchronized fun claim(context: Context, date: String, trigger: Long): Record? {
        val records = load(context)
        val item = records[date] ?: return null
        if (!prefs(context).getBoolean(ENABLED_KEY, false) || item.state !in setOf("pending", "snoozed") || item.triggerAt != trigger || trigger > System.currentTimeMillis() + 1000L) return null
        records[date] = item.copy(state = "consumed")
        save(context, records)
        return item
    }

    /** Used for a collision with a ringing roster alarm; never replaces that alarm. */
    @Synchronized fun defer(context: Context, date: String, trigger: Long): Boolean {
        val records = load(context)
        val item = records[date] ?: return false
        if (!prefs(context).getBoolean(ENABLED_KEY, false) || item.state !in setOf("pending", "snoozed") || item.triggerAt != trigger) return false
        val updated = item.copy(triggerAt = System.currentTimeMillis() + 60000L, state = "snoozed")
        schedule(context, updated)
        save(context, records.apply { put(date, updated) })
        return true
    }

    @Synchronized fun snooze(context: Context, active: Record, trigger: Long): Boolean {
        val records = load(context)
        val item = records[active.date] ?: return false
        if (!prefs(context).getBoolean(ENABLED_KEY, false) || !item.sameSchedule(active) || item.state != "consumed") return false
        val updated = item.copy(triggerAt = trigger, state = "snoozed")
        schedule(context, updated)
        save(context, records.apply { put(active.date, updated) })
        return true
    }

    fun show(item: Record?) {
        displayTitle = item?.let {
            when (it.kind) {
                "day" -> "Day shift"
                "night" -> "Night shift"
                else -> "Work shift · ${it.code}"
            }
        }
        displaySubtitle = item?.let { "Duty starts ${it.time} · ${it.date} (hospital time)" }
    }
}
