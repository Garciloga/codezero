package com.garciloga.android

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.print.PrintAttributes
import android.print.PrintManager
import android.text.Editable
import android.text.TextWatcher
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowManager
import android.webkit.WebView
import android.widget.Button
import android.widget.EditText
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.TextView

/** User-initiated Android tools; no JS bridge, tokens or automatic data export. */
class NativeTools(
    private val activity: Activity,
    private val browser: WebView,
    private val share: () -> Unit,
    private val trustedPage: () -> Boolean,
    private val busy: () -> Boolean
) {
    private fun dp(value: Int) = (value * activity.resources.displayMetrics.density).toInt()
    private fun label(id: Int) = activity.getString(id)
    private var searchDialog: AlertDialog? = null

    fun toolbar(): View = LinearLayout(activity).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(dp(16), 0, dp(8), 0)
        setBackgroundColor(activity.getColor(R.color.garciloga_ink))
        val logo = ImageView(activity).apply {
            setImageResource(R.drawable.brand_wordmark)
            scaleType = ImageView.ScaleType.FIT_START
            contentDescription = label(R.string.app_name)
        }
        addView(logo, LinearLayout.LayoutParams(0, dp(28), 1f))
        val menuButton = Button(activity).apply {
            text = "⋮"
            textSize = 28f
            setTextColor(Color.WHITE)
            contentDescription = label(R.string.android_tools)
            minWidth = dp(48)
            minimumWidth = dp(48)
            setPadding(0, 0, 0, 0)
            background = RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), null,
                GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.WHITE) })
            setOnClickListener {
                performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                showMenu(this)
            }
        }
        addView(menuButton, LinearLayout.LayoutParams(dp(48), dp(48)))
    }

    /** Entry point for explicit mobile actions; no always-visible native toolbar. */
    fun showContextMenu(anchor: View) = showMenu(anchor)

    private fun showMenu(anchor: View) {
        val popup = PopupMenu(activity, anchor)
        popup.menu.add(0, 1, 0, R.string.find_page).isEnabled = trustedPage() && !busy()
        popup.menu.add(0, 2, 1, R.string.print_page).isEnabled = trustedPage() && !busy()
        popup.menu.add(0, 3, 2, R.string.share_app_title)
        popup.menu.add(0, 4, 3, R.string.open_downloads)
        popup.menu.add(0, 6, 5, R.string.eng_title)
        popup.menu.add(0, 5, 4, R.string.keep_awake).apply {
            isCheckable = true
            isChecked = activity.window.attributes.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0
        }
        popup.setOnMenuItemClickListener {
            when (it.itemId) {
                1 -> showFind()
                2 -> printPage()
                3 -> share()
                4 -> try { activity.startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS)) }
                    catch (_: ActivityNotFoundException) { message(R.string.download_unavailable) }
                6 -> activity.startActivity(Intent(activity, EngagementActivity::class.java))
                5 -> {
                    val enable = !it.isChecked
                    if (enable) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    message(if (enable) R.string.keep_awake_on else R.string.keep_awake_off)
                }
            }
            true
        }
        popup.show()
    }

    private fun printPage() {
        if (!trustedPage() || busy()) return
        // The Android print dialog gives the user control of destination and PDF saving.
        try {
            val manager = activity.getSystemService(Activity.PRINT_SERVICE) as? PrintManager
            if (manager == null) { message(R.string.print_unavailable); return }
            val job = label(R.string.app_name) + " · " + (browser.title ?: label(R.string.print_page))
            manager.print(job, browser.createPrintDocumentAdapter(job), PrintAttributes.Builder().build())
        } catch (_: RuntimeException) { message(R.string.print_unavailable) }
    }

    private fun showFind() {
        if (!trustedPage() || busy()) return
        searchDialog?.dismiss()
        val container = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(8), dp(24), dp(8))
        }
        val input = EditText(activity).apply {
            hint = label(R.string.find_hint)
            contentDescription = label(R.string.find_hint)
            setSingleLine(true)
            inputType = android.text.InputType.TYPE_CLASS_TEXT
        }
        val count = TextView(activity).apply { setPadding(0, dp(12), 0, dp(8)); accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE }
        val controls = LinearLayout(activity)
        for ((name, forward) in listOf(R.string.find_previous to false, R.string.find_next to true)) {
            controls.addView(Button(activity).apply {
                text = label(name)
                isAllCaps = false
                setOnClickListener { browser.findNext(forward) }
            }, LinearLayout.LayoutParams(0, dp(48), 1f))
        }
        container.addView(input)
        container.addView(count)
        container.addView(controls)
        browser.setFindListener { active, total, done ->
            if (done) count.text = activity.getString(R.string.find_count, if (total == 0) 0 else active + 1, total)
        }
        var pending: Runnable? = null
        input.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                pending?.let { input.removeCallbacks(it) }
                pending = Runnable { browser.findAllAsync(s?.toString().orEmpty()) }.also { input.postDelayed(it, 180) }
            }
            override fun afterTextChanged(s: Editable?) {}
        })
        searchDialog = AlertDialog.Builder(activity).setTitle(R.string.find_page).setView(container)
            .setPositiveButton(R.string.close, null).create().apply {
                setOnDismissListener {
                    pending?.let { input.removeCallbacks(it) }
                    browser.clearMatches()
                    browser.setFindListener(null)
                    searchDialog = null
                }
                show()
            }
        input.requestFocus()
        searchDialog?.window?.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE)
    }

    fun destroy() { searchDialog?.dismiss(); searchDialog = null }
    private fun message(resource: Int) = android.widget.Toast.makeText(activity, resource, android.widget.Toast.LENGTH_SHORT).show()
}
