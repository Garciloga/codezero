package com.garciloga.android

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build

/** One privacy-safe, device-local study reminder. Never embeds names or progress. */
class StudyReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED) return
        val manager=context.getSystemService(NotificationManager::class.java)
        val channelId="garciloga-study"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel(channelId,"Recordatorios de aprendizaje",
                    NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open=PendingIntent.getActivity(context,0,Intent(context,MainActivity::class.java).apply {
            flags=Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        },PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification=Notification.Builder(context,channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Garciloga")
            .setContentText("Es momento de continuar tu aprendizaje.")
            .setContentIntent(open)
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .build()
        manager.notify(1201,notification)
    }
}

/** An inexact alarm avoids restricted exact-alarm privileges. */
internal object StudyReminderScheduler {
    fun schedule(context: Context, timestamp: Long): Boolean {
        val now=System.currentTimeMillis()
        if (timestamp-now < 60_000L || timestamp-now > 30L*24*60*60*1000) return false
        val alarm=context.getSystemService(AlarmManager::class.java)
        val target=Intent(context,StudyReminderReceiver::class.java)
        val pending=PendingIntent.getBroadcast(context,1201,target,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,timestamp,pending)
        return true
    }
}
