package com.garciloga.android

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * PR #220 · M2. Shows the server's generic notice (never names, titles or grades) and opens the
 * inbox route it carries. The lock-screen version hides even the generic text.
 */
class GarcilogaMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        // The web page registers tokens with the user's consent; a rotated token is sent the next
        // time the person opens «Avisos en el teléfono». Nothing is uploaded from the background.
    }

    override fun onMessageReceived(message: RemoteMessage) {
        // Data-only study pushes reuse the same local eligibility and response action.
        val studyKind = message.data["studyKind"]
        if (studyKind in listOf("daily", "risk", "calendar")) {
            if (!EngagementPreferences.allowed(this)) return
            StudyReminderReceiver().onReceive(this, Intent(this, StudyReminderReceiver::class.java).putExtra("kind", studyKind))
            return
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val href = safeHref(message.data["href"])
        val title = message.data["title"] ?: message.notification?.title ?: "Garciloga"
        val body = message.data["body"] ?: message.notification?.body ?: getString(R.string.push_generic_body)
        val manager = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(CHANNEL, getString(R.string.push_channel_name), NotificationManager.IMPORTANCE_DEFAULT))
        }
        val open = PendingIntent.getActivity(this, href.hashCode(), Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(MainActivity.EXTRA_HREF, href)
        }, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val locked = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_garciloga)
            .setContentTitle("Garciloga")
            .setContentText(getString(R.string.push_generic_body))
            .build()
        val openAction = Notification.Action.Builder(android.R.drawable.ic_menu_view, getString(R.string.eng_open_notice), open)
        if (Build.VERSION.SDK_INT >= 31) openAction.setAuthenticationRequired(true)
        val notification = Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_garciloga)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(open)
            .setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(locked)
            .addAction(openAction.build())
            .build()
        manager.notify(message.messageId?.hashCode() ?: href.hashCode(), notification)
    }

    companion object {
        const val CHANNEL = "garciloga_notices"
        private val ROUTE = Regex("^/[A-Za-z0-9/_?=&.%-]*$")
        /** Only internal relative routes; anything else opens the inbox. */
        fun safeHref(raw: String?): String =
            if (raw != null && raw.length <= 300 && ROUTE.matches(raw) && !raw.startsWith("//")) raw else "/notifications"
    }
}
