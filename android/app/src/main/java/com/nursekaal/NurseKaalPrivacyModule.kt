package com.nursekaal

import android.app.ActivityManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/** Full app-local reset; Android owns the actual data erasure and process shutdown. */
class NurseKaalPrivacyModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
    override fun getName() = "NurseKaalPrivacy"

    @ReactMethod
    fun eraseLocalData(confirmation: String, promise: Promise) {
        if (confirmation != "ERASE" || context.currentActivity == null) {
            promise.reject("RESET_CONFIRMATION", "Open NurseKaal and confirm the reset first.")
            return
        }
        try {
            val activity = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
            // Remove displayed roster information before Android kills the process.
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, NurseKaalWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            if (ids.isNotEmpty()) {
                val views = RemoteViews(context.packageName, R.layout.nursekaal_widget)
                views.setTextViewText(R.id.nk_widget_header, "NURSEKAAL")
                views.setTextViewText(R.id.nk_widget_title, "Set up your widget")
                views.setTextViewText(R.id.nk_widget_date, "Open NurseKaal")
                views.setTextViewText(R.id.nk_widget_footer, "")
                views.setTextViewText(R.id.nk_widget_wake, "No schedule saved")
                views.setImageViewResource(R.id.nk_widget_icon, R.drawable.nursekaal_widget_other)
                views.setViewVisibility(R.id.nk_widget_countdown, View.GONE)
                views.setViewVisibility(R.id.nk_widget_wake_icon, View.GONE)
                manager.updateAppWidget(ids, views)
            }
            if (!activity.clearApplicationUserData()) {
                NurseKaalWidgetStore.refresh(context)
                promise.reject("RESET_REJECTED", "Android did not accept the reset request.")
                return
            }
            // Android may terminate the process before JS receives this result.
            promise.resolve(true)
        } catch (error: Exception) {
            NurseKaalWidgetStore.refresh(context)
            promise.reject("RESET_FAILED", error.message, error)
        }
    }
}
