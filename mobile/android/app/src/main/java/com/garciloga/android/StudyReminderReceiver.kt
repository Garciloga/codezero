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
import android.app.RemoteInput

/** One privacy-safe, device-local study reminder. Never embeds names or progress. */
class StudyReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action == "com.garciloga.android.REPLY") {
            if (!EngagementPreferences.allowed(context) || intent.getStringExtra("accountId") != EngagementStore.read(context)?.optString("accountId")) return
            val text = RemoteInput.getResultsFromIntent(intent)?.getCharSequence("reflection")?.toString() ?: return
            if (EngagementStore.microAnswer(context, text)) context.getSystemService(NotificationManager::class.java).cancel(1201)
            return
        }
        if (intent?.action == "com.garciloga.android.SNOOZE") {
            if (!EngagementPreferences.allowed(context)) return
            val accountId = EngagementStore.read(context)?.optString("accountId") ?: return
            if (accountId.isBlank() || intent.getStringExtra("accountId") != accountId) return
            val reminder = Intent(context, StudyReminderReceiver::class.java)
                .putExtra("kind", "snooze").putExtra("accountId", accountId)
            val pending = PendingIntent.getBroadcast(context, 1203, reminder,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            context.getSystemService(AlarmManager::class.java)
                .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 20L*60*1000, pending)
            context.getSystemService(NotificationManager::class.java).cancel(1201)
            return
        }
        if (!EngagementPreferences.allowed(context)) return
        val kind = intent?.getStringExtra("kind")
        val dataForReply = EngagementStore.read(context)
        // Prevent a scheduled reminder from one account appearing after switching accounts.
        if (kind == "snooze" && (dataForReply == null || intent.getStringExtra("accountId") != dataForReply.optString("accountId"))) return
        if (kind != null) {
            EngagementPreferences.reschedule(context)
            if (!EngagementPreferences.allowed(context)) return
            val data = EngagementStore.read(context) ?: return
            if (EngagementStore.today(data) >= EngagementPreferences.goal(context)) return
            if (kind == "risk" && EngagementStore.streak(data) == 0) return
            if (kind == "calendar" && !EngagementPreferences.eventInOneHour(context)) return
            if (kind in listOf("daily", "risk")) {
                val marker = data.getString("accountId") + ":" + kind
                val day = EngagementStore.day(data)
                val preferences = EngagementPreferences.prefs(context)
                if (preferences.getString(marker, null) == day) return
                preferences.edit().putString(marker, day).apply()
            }
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED) return
        val manager=context.getSystemService(NotificationManager::class.java)
        val channelId="garciloga-study"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel(channelId,context.getString(R.string.eng_channel),
                    NotificationManager.IMPORTANCE_DEFAULT))
        }
        val firstLesson = dataForReply?.let { data ->
            EngagementStore.lessons(data).firstOrNull()?.let { EngagementStore.cacheKey(it) }
        }
        val open=PendingIntent.getActivity(context,1201,Intent(context,EngagementActivity::class.java).apply {
            flags=Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            if (firstLesson != null) putExtra("lesson", firstLesson)
            if (dataForReply != null) putExtra("accountId", dataForReply.optString("accountId"))
        },PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val replyIntent = PendingIntent.getBroadcast(context, 1202, Intent(context, StudyReminderReceiver::class.java).setAction("com.garciloga.android.REPLY").putExtra("accountId", dataForReply?.optString("accountId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE)
        val reply = RemoteInput.Builder("reflection").setLabel(context.getString(R.string.eng_question)).build()
        val action = Notification.Action.Builder(android.R.drawable.ic_menu_edit, context.getString(R.string.eng_reply), replyIntent).addRemoteInput(reply).setAllowGeneratedReplies(false)
        if (Build.VERSION.SDK_INT >= 31) action.setAuthenticationRequired(true)
        val openChallenge = Notification.Action.Builder(android.R.drawable.ic_media_play, context.getString(R.string.eng_open_challenge), open)
        if (Build.VERSION.SDK_INT >= 31) openChallenge.setAuthenticationRequired(true)
        val snooze = PendingIntent.getBroadcast(context,1204,
            Intent(context,StudyReminderReceiver::class.java).setAction("com.garciloga.android.SNOOZE")
                .putExtra("accountId",dataForReply?.optString("accountId")),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification=Notification.Builder(context,channelId)
            .setSmallIcon(R.drawable.ic_stat_garciloga)
            .setContentTitle("Garciloga")
            .setContentText(context.getString(when (kind) { "risk" -> R.string.eng_risk_notice; "calendar" -> R.string.eng_calendar_notice; else -> R.string.eng_daily_notice }))
            .setContentIntent(open)
            .setStyle(Notification.BigTextStyle().bigText(context.getString(R.string.eng_question)))
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(Notification.Builder(context,channelId).setSmallIcon(R.drawable.ic_stat_garciloga).setContentTitle("Garciloga").setContentText(context.getString(R.string.push_generic_body)).build())
            .addAction(openChallenge.build())
            .addAction(action.build())
            .addAction(Notification.Action.Builder(android.R.drawable.ic_lock_idle_alarm, context.getString(R.string.eng_snooze), snooze).build())
            .build()
        manager.notify(1201,notification)
    }
}

/** An inexact alarm avoids restricted exact-alarm privileges. */
internal object StudyReminderScheduler {
    fun schedule(context: Context, timestamp: Long): Boolean {
        val now=System.currentTimeMillis()
        if (timestamp-now < 60_000L || timestamp-now > 30L*24*60*60*1000) return false
        EngagementPreferences.prefs(context).edit().putBoolean("enabled", true).apply()
        val alarm=context.getSystemService(AlarmManager::class.java)
        val target=Intent(context,StudyReminderReceiver::class.java)
        val pending=PendingIntent.getBroadcast(context,1201,target,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,timestamp,pending)
        return true
    }
}
