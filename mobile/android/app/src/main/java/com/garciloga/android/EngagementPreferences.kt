package com.garciloga.android

import android.Manifest
import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.CalendarContract
import org.json.JSONObject
import java.time.ZoneId
import java.time.ZonedDateTime

object EngagementPreferences {
    fun prefs(c: Context) = c.getSharedPreferences("garciloga.engagement.preferences", Context.MODE_PRIVATE)
    fun export(c: Context): JSONObject {
        val p = prefs(c)
        return JSONObject().put("goal", goal(c)).put("timeZone", p.getString("timeZone", ZoneId.systemDefault().id))
            .put("dailyHour", p.getInt("dailyHour", 18)).put("dailyMinute", p.getInt("dailyMinute", 0))
            .put("riskHour", p.getInt("riskHour", 21)).put("riskMinute", p.getInt("riskMinute", 0))
            .put("enabled", p.getBoolean("enabled", false)).put("mutedUntil", p.getLong("mutedUntil", 0))
    }
    fun restore(c: Context, data: JSONObject) {
        val pending = EngagementStore.objects(data.optJSONArray("journal")).lastOrNull { it.optString("kind") == "settings" && data.optJSONObject("journalConflicts")?.has(it.getString("id")) != true }
        val settings = pending?.optJSONObject("body")?.optJSONObject("settings") ?: data.optJSONObject("account")?.optJSONObject("settings") ?: return
        prefs(c).edit().putInt("goal", settings.optInt("goal", 1)).putString("timeZone", settings.optString("timeZone", ZoneId.systemDefault().id))
            .putInt("dailyHour", settings.optInt("dailyHour", 18)).putInt("dailyMinute", settings.optInt("dailyMinute", 0))
            .putInt("riskHour", settings.optInt("riskHour", 21)).putInt("riskMinute", settings.optInt("riskMinute", 0))
            .putBoolean("enabled", settings.optBoolean("enabled")).putLong("mutedUntil", settings.optLong("mutedUntil")).apply()
        reschedule(c)
    }
    fun goal(c: Context) = prefs(c).getInt("goal", 1).coerceIn(1, 5)
    fun permitted(c: Context) = (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) &&
        c.getSystemService(android.app.NotificationManager::class.java).areNotificationsEnabled()
    fun allowed(c: Context) = EngagementPolicy.allowed(prefs(c).getBoolean("enabled", false), prefs(c).getLong("mutedUntil", 0), permitted(c), System.currentTimeMillis())
    fun pending(c: Context, kind: String): PendingIntent = PendingIntent.getBroadcast(c, kind.hashCode(),
        Intent(c, StudyReminderReceiver::class.java).setAction("com.garciloga.android.STUDY.$kind").putExtra("kind", kind),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    fun reschedule(c: Context) {
        val alarms = c.getSystemService(AlarmManager::class.java)
        for ((kind, hour) in listOf("daily" to 18, "risk" to 21)) {
            val pending = pending(c, kind); alarms.cancel(pending)
            if (prefs(c).getBoolean("enabled", false) && permitted(c)) {
                val at = EngagementPolicy.nextTime(prefs(c).getInt(kind + "Hour", hour), prefs(c).getInt(kind + "Minute", 0), ZonedDateTime.now(try { ZoneId.of(prefs(c).getString("timeZone", ZoneId.systemDefault().id)) } catch (_: Exception) { ZoneId.systemDefault() }))
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
            }
        }
        alarms.cancel(pending(c, "calendar"))
        // Permission and local opt-in are both required before even opening CalendarContract.
        if (allowed(c) && prefs(c).getBoolean("calendar", false) && c.checkSelfPermission(Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED) {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 30 * 60 * 1000L, pending(c, "calendar"))
        }
        if (!allowed(c)) c.getSystemService(android.app.NotificationManager::class.java).cancelAll()
    }
    /** Query only times; event names, attendees and descriptions never leave the calendar provider. */
    fun eventInOneHour(c: Context, now: Long = System.currentTimeMillis()): Boolean {
        if (!allowed(c) || !prefs(c).getBoolean("calendar", false) || c.checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED) return false
        val uri = CalendarContract.Instances.CONTENT_URI.buildUpon()
        ContentUris.appendId(uri, now + 45 * 60 * 1000L); ContentUris.appendId(uri, now + 75 * 60 * 1000L)
        return try {
            c.contentResolver.query(uri.build(), arrayOf(CalendarContract.Instances.BEGIN, CalendarContract.Instances.ALL_DAY), null, null, CalendarContract.Instances.BEGIN + " ASC")?.use { cursor ->
                while (cursor.moveToNext()) {
                    val at = cursor.getLong(0)
                    if (cursor.getInt(1) == 0 && at >= now + 45 * 60 * 1000L && at <= now + 75 * 60 * 1000L) {
                        if (prefs(c).getLong("lastCalendarEvent", 0) == at) continue
                        prefs(c).edit().putLong("lastCalendarEvent", at).apply()
                        return@use true
                    }
                }
                false
            } ?: false
        } catch (_: SecurityException) { false }
    }
}
