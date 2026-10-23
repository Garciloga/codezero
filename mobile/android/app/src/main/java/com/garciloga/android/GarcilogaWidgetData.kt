package com.garciloga.android

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * PR #220 · M7. Stores the widget's own scoped token (never WebView cookies) in app-private
 * storage and fetches only counts. A 401 clears the token so the widget falls back to public mode.
 */
object GarcilogaWidgetData {
    private const val PREFS = "garciloga.widget.v1"
    private const val TOKEN = "token"
    private val FORMAT = Regex("^gw_[A-Za-z0-9_-]{43}$")

    data class Summary(val pending: Int, val dueSoon: Int, val unread: Int)

    fun save(context: Context, token: String): Boolean {
        if (!FORMAT.matches(token)) return false
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TOKEN, token).apply()
        refresh(context)
        return true
    }

    fun clear(context: Context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(TOKEN).apply()
        refresh(context)
    }

    fun token(context: Context): String? =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(TOKEN, null)?.takeIf { FORMAT.matches(it) }

    fun refresh(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(ComponentName(context, GarcilogaWidgetProvider::class.java))
        if (ids.isEmpty()) return
        context.sendBroadcast(Intent(context, GarcilogaWidgetProvider::class.java).apply {
            action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        })
    }

    /** Blocking call: run off the main thread. Returns null on any failure (the widget shows public mode). */
    fun fetch(context: Context): Summary? {
        val token = token(context) ?: return null
        val url = URL(BuildConfig.APP_URL.trimEnd('/') + "/api/mobile/widget")
        val connection = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 8000
            readTimeout = 8000
            useCaches = false
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Accept", "application/json")
        }
        return try {
            when (connection.responseCode) {
                200 -> {
                    val json = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                    Summary(json.optInt("pendingAssignments"), json.optInt("dueSoon"), json.optInt("unreadNotices"))
                }
                401 -> { context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(TOKEN).apply(); null }
                else -> null
            }
        } catch (_: Exception) {
            null
        } finally {
            connection.disconnect()
        }
    }
}
