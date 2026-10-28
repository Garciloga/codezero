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
 * Launcher widget. Public mode shows a rotating public prompt. Private mode (PR #220 · M7, opt-in from
 * /mobile) shows only counts fetched with the widget's own scoped token: no names, titles or grades.
 */
class GarcilogaWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        render(context, appWidgetManager, appWidgetIds, null)
        if (GarcilogaWidgetData.token(context) == null) return
        val pending = goAsyncSafely()
        val app = context.applicationContext
        Thread {
            try {
                val summary = GarcilogaWidgetData.fetch(app)
                render(app, appWidgetManager, appWidgetIds, summary)
            } finally {
                pending?.finish()
            }
        }.start()
    }

    private fun goAsyncSafely(): PendingResult? = try { goAsync() } catch (_: IllegalStateException) { null }

    private fun render(context: Context, manager: AppWidgetManager, ids: IntArray, summary: GarcilogaWidgetData.Summary?) {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val open = PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        for (id in ids) {
            val views = RemoteViews(context.packageName, R.layout.widget_garciloga)
            if (summary != null) {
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
            val prismaPreview = BuildConfig.DEBUG && BuildConfig.PRISMA_WIDGET_PREVIEW && summary != null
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
