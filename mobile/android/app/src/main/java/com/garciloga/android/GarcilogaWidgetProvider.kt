package com.garciloga.android

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.util.Calendar

/**
 * Minimal privacy-safe launcher widget.
 * Displays no account progress, names, deadlines, tokens or cached private data.
 * Widget click merely opens the authenticated app; server remains authoritative.
 */
class GarcilogaWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_garciloga)
            // Public rotating prompt only. Never read WebView cookies or private learner data.
            val day = Calendar.getInstance().get(Calendar.DAY_OF_YEAR)
            val prompts = intArrayOf(R.string.mobile_widget_tip1, R.string.mobile_widget_tip2, R.string.mobile_widget_tip3)
            views.setTextViewText(R.id.widget_subtitle, context.getString(prompts[day % prompts.size]))
            views.setOnClickPendingIntent(R.id.widget_root, pending)
            appWidgetManager.updateAppWidget(id, views)
        }
    }
}
