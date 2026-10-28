package com.garciloga.android
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
class EngagementBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        EngagementPreferences.reschedule(context)
        GarcilogaWidgetData.refresh(context)
    }
}
