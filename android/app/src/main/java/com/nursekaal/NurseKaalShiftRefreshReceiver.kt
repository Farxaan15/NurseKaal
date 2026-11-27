package com.nursekaal

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Silent notification maintenance. Never starts the ringing service. */
class NurseKaalShiftRefreshReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != NurseKaalShiftNotification.ACTION_REFRESH &&
            intent.action != Intent.ACTION_TIME_CHANGED &&
            intent.action != Intent.ACTION_TIMEZONE_CHANGED) return
        try {
            NurseKaalShiftNotification.restore(context.applicationContext)
        } catch (e: Exception) {
            Log.e("NurseKaalShiftNotice", "Background notification refresh failed", e)
        }
    }
}
