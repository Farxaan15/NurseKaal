package com.nursekaal

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Re-arms alarms and restores the saved shift notification; never starts ringing from boot. */
class NurseKaalAlarmRecoveryReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED &&
            action != AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED) {
            return
        }
        val appContext = context.applicationContext
        val result = goAsync()
        try {
            Thread({
                try {
                    Log.i("NurseKaalAlarm", "Roster recovery requested: $action")
                    try {
                        NurseKaalRosterAlarms.restoreFutureAlarms(appContext)
                    } catch (e: Exception) {
                        Log.e("NurseKaalAlarm", "Roster recovery failed", e)
                    }
                    try {
                        NurseKaalShiftNotification.restore(appContext)
                    } catch (e: Exception) {
                        Log.e("NurseKaalShiftNotice", "Shift notification recovery failed", e)
                    }
                } finally {
                    result.finish()
                }
            }, "NurseKaalAlarmRecovery").start()
        } catch (e: Exception) {
            Log.e("NurseKaalAlarm", "Could not start recovery worker", e)
            result.finish()
        }
    }
}
