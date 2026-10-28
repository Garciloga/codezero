package com.garciloga.android

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import android.view.View
import java.util.Calendar

/**
 * Both sizes render exclusively from the encrypted local download. No network work in the receiver.
 * Download consent includes the visible study summary; no account or organization names are displayed.
 */
class GarcilogaWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        render(context, appWidgetManager, appWidgetIds, null)
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: android.os.Bundle) {
        render(context, manager, intArrayOf(id), null)
    }

    private fun render(context: Context, manager: AppWidgetManager, ids: IntArray, summary: GarcilogaWidgetData.Summary?) {
        val cached = EngagementStore.read(context)
        val lessons = cached?.let { EngagementStore.lessons(it) }.orEmpty()
        val resume = cached?.optJSONObject("account")?.optJSONArray("checkpoints")?.let { EngagementStore.objects(it) }?.maxByOrNull { it.optLong("sequence") }
        val next = lessons.find { !it.optBoolean("completed") && it.optString("key") == resume?.optString("item") && EngagementStore.scope(it) == resume?.optString("scope") }
            ?: lessons.firstOrNull { !it.optBoolean("completed") } ?: lessons.firstOrNull()
        val intent = Intent(context, EngagementActivity::class.java).apply {
            next?.let { putExtra("lesson", EngagementStore.cacheKey(it)) }
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val open = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        for (id in ids) {
            val width = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180)
            val views = RemoteViews(context.packageName, if (width < 180) R.layout.widget_garciloga_small else R.layout.widget_garciloga)
            if (cached != null && next != null) {
                views.setTextViewText(R.id.widget_title, context.getString(R.string.eng_widget_stats, EngagementStore.streak(cached), EngagementStore.today(cached), EngagementPreferences.goal(context)))
                views.setTextViewText(R.id.widget_subtitle, next.getString("title"))
            } else if (summary != null) {
                views.setTextViewText(R.id.widget_title, context.getString(R.string.widget_private_title, summary.pending))
                views.setTextViewText(R.id.widget_subtitle, context.getString(R.string.widget_private_detail, summary.dueSoon, summary.unread))
            } else {
                // Public rotating prompt only. Never reads the WebView session or private learner data.
                val day = Calendar.getInstance().get(Calendar.DAY_OF_YEAR)
                val prompts = intArrayOf(R.string.mobile_widget_tip1, R.string.mobile_widget_tip2, R.string.mobile_widget_tip3)
                views.setTextViewText(R.id.widget_title, context.getString(R.string.mobile_widget_title))
                views.setTextViewText(R.id.widget_subtitle, context.getString(prompts[day % prompts.size]))
            }
            views.setOnClickPendingIntent(R.id.widget_root, open)
            // A fixed launcher grants no access. The web server authenticates
            // again; widget tokens keep their existing counts-only scope.
            val prismaPreview = BuildConfig.DEBUG && BuildConfig.PRISMA_WIDGET_PREVIEW && (summary != null || cached != null)
            views.setViewVisibility(R.id.widget_prisma, if (prismaPreview) View.VISIBLE else View.GONE)
            if (prismaPreview) {
                val prisma = Intent(context, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                    putExtra(MainActivity.EXTRA_HREF, "/detroid/experiencia")
                }
                views.setOnClickPendingIntent(R.id.widget_prisma, PendingIntent.getActivity(context, 1, prisma,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            }
            manager.updateAppWidget(id, views)
        }
    }
}
