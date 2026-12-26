package com.garciloga.android

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.TimePickerDialog
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject

/** Offline manager and reminder preferences, reached from the existing Android tools menu. */
class EngagementActivity : Activity() {
    private lateinit var panel: LinearLayout
    private lateinit var biometric: NativeBiometricGate
    private var pendingLesson: String? = null
    private var activeLesson: AlertDialog? = null
    private fun label(id: Int) = getString(id)
    private fun dp(n: Int) = (n * resources.displayMetrics.density).toInt()
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.rgb(19, 62, 53)
        window.navigationBarColor = Color.rgb(19, 62, 53)
        val scroll = ScrollView(this)
        panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; setPadding(dp(20), dp(16), dp(20), dp(24))
            setBackgroundColor(Color.rgb(19, 62, 53))
        }
        scroll.addView(panel)
        val root = FrameLayout(this).apply { addView(scroll) }
        setContentView(root)
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
        pendingLesson = pendingLessonForAccount(intent)
        biometric = NativeBiometricGate(this, root, scroll) { openPendingLesson() }
        scroll.setOnApplyWindowInsetsListener { view, insets ->
            if (Build.VERSION.SDK_INT >= 30) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            } else {
                @Suppress("DEPRECATION")
                view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
                    insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
            }
            insets
        }
        render()
        if (!biometric.enabled()) openPendingLesson()
    }
    private fun pendingLessonForAccount(input: Intent): String? {
        val expected = input.getStringExtra("accountId")
        if (expected != null && (expected.isBlank() || expected != EngagementStore.read(this)?.optString("accountId"))) return null
        return input.getStringExtra("lesson")
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        pendingLesson = pendingLessonForAccount(intent)
        if (!biometric.enabled()) openPendingLesson()
    }
    private fun openPendingLesson() {
        val key = pendingLesson ?: return
        pendingLesson = null
        EngagementStore.read(this)?.let { data -> EngagementStore.lessons(data).find { EngagementStore.cacheKey(it) == key || it.optString("key") == key }?.let(::lesson) }
    }
    override fun onResume() { super.onResume(); biometric.onResume() }
    override fun onStop() { activeLesson?.dismiss(); biometric.onStop(); super.onStop() }
    override fun onDestroy() { biometric.onDestroy(); super.onDestroy() }
    private fun text(value: String, heading: Boolean = false) {
        panel.addView(TextView(this).apply { text = value; textSize = if (heading) 22f else 16f
            setTextColor(Color.WHITE); setPadding(0, dp(10), 0, dp(8)) })
    }
    private fun button(value: String, action: () -> Unit) {
        panel.addView(Button(this).apply {
            text = value; setTextColor(Color.rgb(28, 34, 31)); isAllCaps = false; minHeight = dp(48)
            background = GradientDrawable().apply { setColor(Color.rgb(255, 143, 125)); cornerRadius = dp(28).toFloat() }
            setOnClickListener { action() }
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(10) })
    }
    private fun check(value: String, checked: Boolean, action: (Boolean) -> Unit) {
        panel.addView(CheckBox(this).apply { text = value; setTextColor(Color.WHITE); isChecked = checked
            minHeight = dp(48); setOnCheckedChangeListener { _, on -> action(on) } })
    }
    private fun toast(id: Int) = Toast.makeText(this, id, Toast.LENGTH_LONG).show()
    private fun sync(download: Boolean) {
        toast(R.string.eng_working)
        EngagementSync.run(this, download) { ok -> runOnUiThread { if (!isFinishing) {
            val state = EngagementStore.read(this)
            val pending = (state?.optJSONArray("pending")?.length() ?: 0) + (state?.optJSONArray("journal")?.length() ?: 0)
            toast(if (!ok) R.string.eng_network_error else if (pending > 0) R.string.eng_pending else R.string.eng_synced); render()
        } } }
    }
    private fun preferencesChanged() {
        EngagementStore.saveSettings(this); EngagementPreferences.reschedule(this)
        EngagementSync.run(this)
    }
    private fun registerPush() {
        if (EngagementPreferences.allowed(this) && GarcilogaPush.configured()) GarcilogaPush.requestToken(this) { token ->
            if (token != null) runOnUiThread { EngagementSync.registerStudyPush(this, token) }
        }
    }
    private fun history(before: Long? = null) {
        val data = EngagementStore.read(this)
        if (before == null && data != null && EngagementStore.reflections(data).isNotEmpty()) {
            showHistory(EngagementStore.reflections(data), EngagementStore.objects(data.optJSONObject("account")?.optJSONArray("microAnswers")).map { it.optLong("sequence") }.filter { it > 0 }.minOrNull()); return
        }
        EngagementSync.history(this, before) { response -> runOnUiThread {
            if (isFinishing) return@runOnUiThread
            if (response == null) { toast(R.string.eng_network_error); return@runOnUiThread }
            val rows = EngagementStore.objects(response.optJSONArray("records")).map { JSONObject().put("text", it.getJSONObject("body").optString("text")).put("at", it.optString("occurred_at")) }
            showHistory(rows, response.optLong("nextBefore").takeIf { it > 0 })
        } }
    }
    private fun showHistory(rows: List<JSONObject>, next: Long?) {
        activeLesson = AlertDialog.Builder(this).setTitle(R.string.eng_reflections)
            .setItems(rows.map { it.optString("text") }.toTypedArray()) { _, index -> activeLesson = AlertDialog.Builder(this).setMessage(rows[index].optString("text")).setPositiveButton(android.R.string.ok, null).show() }
            .setPositiveButton(android.R.string.ok, null).apply { if (next != null) setNeutralButton(R.string.eng_more) { _, _ -> history(next) } }.show()
    }
    private fun render() {
        panel.removeAllViews()
        text(label(R.string.eng_title), true)
        text(label(R.string.eng_privacy))
        button(label(R.string.eng_download)) { sync(true) }
        val data = EngagementStore.read(this)
        if (data != null) {
            val pending = data.optJSONArray("pending") ?: JSONArray()
            text(getString(R.string.eng_storage, EngagementStore.bytes(this) / 1024, pending.length() + (data.optJSONArray("journal")?.length() ?: 0)))
            text(getString(R.string.eng_stats, EngagementStore.streak(data), EngagementStore.today(data), EngagementPreferences.goal(this)))
            button(label(R.string.eng_reflections)) { history() }
            button(label(R.string.eng_sync)) { sync(false) }
            val checkpoints = EngagementStore.objects(data.optJSONObject("account")?.optJSONArray("checkpoints"))
            val latest = checkpoints.maxByOrNull { it.optLong("sequence") }
            latest?.let { point -> EngagementStore.lessons(data).find { EngagementStore.scope(it) == point.optString("scope") && it.optString("key") == point.optString("item") }?.let { last -> button(label(R.string.eng_resume)) { lesson(last) } } }
            var scopeName = ""
            for (l in EngagementStore.lessons(data)) {
                if (l.optString("scopeName") != scopeName) { scopeName = l.optString("scopeName"); text(scopeName, true) }
                val waiting = (0 until pending.length()).any { EngagementStore.pendingKey(pending.getJSONObject(it)) == EngagementStore.cacheKey(l) } ||
                    EngagementStore.objects(data.optJSONArray("journal")).any { it.optString("kind") == "checkpoint" && it.optString("scope") == EngagementStore.scope(l) && it.getJSONObject("body").optString("item") == l.optString("key") }
                val state = if (waiting) R.string.eng_pending else if (l.optBoolean("completed") || data.optJSONObject("synced")?.optBoolean(EngagementStore.cacheKey(l)) == true) R.string.eng_synced else R.string.eng_downloaded
                button(l.getString("title") + " · " + label(state)) { lesson(l) }
            }
            for (i in 0 until pending.length()) {
                val item = pending.getJSONObject(i); val id = item.getString("requestId")
                val scope = item.optString("organizationId").takeUnless { it.isBlank() || it == "null" } ?: "personal"
                if (!EngagementStore.accessible(data, scope)) continue
                if (data.optJSONObject("conflicts")?.has(id) == true) {
                    text(label(R.string.eng_conflict))
                    button(label(R.string.eng_review)) { activeLesson = AlertDialog.Builder(this).setMessage(item.getString("draft")).setPositiveButton(android.R.string.ok, null).show() }
                    button(label(R.string.eng_discard)) { AlertDialog.Builder(this).setMessage(R.string.eng_discard_confirm)
                        .setNegativeButton(android.R.string.cancel, null).setPositiveButton(R.string.eng_discard) { _, _ -> EngagementStore.acknowledge(this, id); render() }.show() }
                }
            }
            for (entry in EngagementStore.objects(data.optJSONArray("journal"))) {
                val id = entry.getString("id")
                if (data.optJSONObject("journalConflicts")?.has(id) != true || !EngagementStore.accessible(data, entry.getString("scope"))) continue
                text(label(R.string.eng_account_conflict))
                button(label(R.string.eng_review)) { activeLesson = AlertDialog.Builder(this).setMessage(entry.getJSONObject("body").toString(2)).setPositiveButton(android.R.string.ok, null).show() }
                button(label(R.string.eng_use_account)) { EngagementStore.resolveJournal(this, id, false); render(); sync(false) }
                button(label(R.string.eng_use_local)) { EngagementStore.resolveJournal(this, id, true); render(); sync(false) }
            }
            button(label(R.string.eng_delete)) { AlertDialog.Builder(this).setMessage(R.string.eng_delete_confirm)
                .setNegativeButton(android.R.string.cancel, null).setPositiveButton(R.string.eng_delete) { _, _ -> EngagementStore.removeDownloads(this); render() }.show() }
        } else text(label(R.string.eng_empty))
        text(label(R.string.eng_preferences), true)
        val prefs = EngagementPreferences.prefs(this)
        check(label(R.string.eng_enable), prefs.getBoolean("enabled", false)) { on ->
            prefs.edit().putBoolean("enabled", on).apply()
            if (on && Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 6101)
            preferencesChanged(); registerPush()
        }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            button(label(R.string.eng_notification_permission)) { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 6101) }
        button(label(R.string.eng_daily_time)) { time("daily", 18) }
        button(label(R.string.eng_risk_time)) { time("risk", 21) }
        button(getString(R.string.eng_goal, EngagementPreferences.goal(this))) {
            AlertDialog.Builder(this).setTitle(R.string.eng_goal_title).setItems(arrayOf("1", "2", "3", "5")) { _, n ->
                prefs.edit().putInt("goal", intArrayOf(1, 2, 3, 5)[n]).apply(); GarcilogaWidgetData.refresh(this); preferencesChanged(); render()
            }.show()
        }
        button(label(R.string.eng_mute)) { prefs.edit().putLong("mutedUntil", System.currentTimeMillis() + 86400000L).apply(); preferencesChanged(); toast(R.string.eng_muted) }
        button(label(R.string.eng_unmute)) { prefs.edit().putLong("mutedUntil", 0).apply(); preferencesChanged() }
        check(label(R.string.eng_calendar), prefs.getBoolean("calendar", false)) { on ->
            if (!on) { prefs.edit().putBoolean("calendar", false).apply(); EngagementPreferences.reschedule(this) }
            else AlertDialog.Builder(this).setMessage(R.string.eng_calendar_consent)
                .setNegativeButton(android.R.string.cancel) { _, _ -> render() }
                .setPositiveButton(R.string.eng_allow) { _, _ ->
                    if (checkSelfPermission(Manifest.permission.READ_CALENDAR) != PackageManager.PERMISSION_GRANTED)
                        requestPermissions(arrayOf(Manifest.permission.READ_CALENDAR), 6102)
                    else { prefs.edit().putBoolean("calendar", true).apply(); EngagementPreferences.reschedule(this) }
                }.show()
        }
        button(label(R.string.eng_open_web)) { startActivity(Intent(this, MainActivity::class.java).putExtra(MainActivity.EXTRA_HREF, "/mobile")); finish() }
    }
    private fun time(kind: String, defaultHour: Int) {
        val prefs = EngagementPreferences.prefs(this)
        TimePickerDialog(this, { _, h, m -> prefs.edit().putInt(kind + "Hour", h).putInt(kind + "Minute", m).apply(); preferencesChanged() },
            prefs.getInt(kind + "Hour", defaultHour), prefs.getInt(kind + "Minute", 0), true).show()
    }
    override fun onRequestPermissionsResult(code: Int, permissions: Array<out String>, grants: IntArray) {
        super.onRequestPermissionsResult(code, permissions, grants)
        val granted = grants.isNotEmpty() && grants[0] == PackageManager.PERMISSION_GRANTED
        if (code == 6101 && granted) registerPush()
        if (code == 6102) EngagementPreferences.prefs(this).edit().putBoolean("calendar", granted).apply()
        EngagementPreferences.reschedule(this); render()
    }
    private fun lesson(item: JSONObject) {
        val data = EngagementStore.read(this) ?: return
        val point = EngagementStore.checkpoint(data, item)?.optJSONObject("body")
        val pending = data.optJSONArray("pending") ?: JSONArray()
        val queued = (0 until pending.length()).any { EngagementStore.pendingKey(pending.getJSONObject(it)) == EngagementStore.cacheKey(item) }
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(12), dp(16), dp(16)) }
        body.addView(TextView(this).apply { text = listOf("objective", "lesson", "example", "task").joinToString("\n\n") { item.optString(it) }; textSize = 16f })
        val questions = item.getJSONArray("questions"); val groups = mutableListOf<RadioGroup>()
        for (i in 0 until questions.length()) {
            val q = questions.getJSONObject(i)
            body.addView(TextView(this).apply { text = q.getString("prompt"); textSize = 17f })
            val group = RadioGroup(this)
            val options = q.getJSONArray("options")
            for (j in 0 until options.length()) group.addView(RadioButton(this).apply { id = j + 1; text = options.getString(j); minHeight = dp(48) })
            if (point?.optString("contentRevision") == item.optString("contentRevision")) point.optJSONArray("answers")?.optInt(i, -1)?.takeIf { it >= 0 }?.let { group.check(it + 1) }
            groups.add(group); body.addView(group)
        }
        val draft = EditText(this).apply { hint = label(R.string.eng_draft); minLines = 5; maxLines = 20; setSingleLine(false); filters = arrayOf(android.text.InputFilter.LengthFilter(24000)) }
        draft.setText(point?.optString("draft") ?: "")
        body.addView(draft)
        val scroll = ScrollView(this).apply { addView(body) }
        val handler = android.os.Handler(mainLooper)
        val saveDraft = Runnable {
            if (!isFinishing) try { EngagementStore.saveCheckpoint(this, item, groups.map { (it.checkedRadioButtonId - 1).coerceAtLeast(-1) }, draft.text.toString(), if (scroll.getChildAt(0).height > scroll.height) scroll.scrollY * 100 / (scroll.getChildAt(0).height - scroll.height) else 0) } catch (_: Exception) { toast(R.string.eng_save_error) }
        }
        val changed = { handler.removeCallbacks(saveDraft); handler.postDelayed(saveDraft, 1500L) }
        draft.addTextChangedListener(object : android.text.TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) { changed() }
            override fun afterTextChanged(s: android.text.Editable?) {}
        })
        for (group in groups) group.setOnCheckedChangeListener { _, _ -> changed() }
        scroll.setOnScrollChangeListener { _, _, _, _, _ -> changed() }
        val dialog = AlertDialog.Builder(this).setTitle(item.getString("title")).setView(scroll)
            .setNegativeButton(android.R.string.cancel, null).setNeutralButton(R.string.eng_save_draft, null).setPositiveButton(if (queued) R.string.eng_pending else if (item.optString("kind") == "course") R.string.eng_mark_read else R.string.eng_save, null).create()
        activeLesson = dialog
        dialog.setOnDismissListener { handler.removeCallbacks(saveDraft); saveDraft.run(); activeLesson = null }
        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setOnClickListener { handler.removeCallbacks(saveDraft); saveDraft.run(); sync(false) }
            scroll.post { val max = (scroll.getChildAt(0).height - scroll.height).coerceAtLeast(0); scroll.scrollTo(0, max * (point?.optInt("scroll") ?: 0) / 100) }
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).apply {
            isEnabled = !queued
            setOnClickListener {
                if (item.optString("kind") != "course" && (draft.text.toString().trim().length < 120 || groups.any { it.checkedRadioButtonId == -1 })) { toast(R.string.eng_draft); return@setOnClickListener }
                try { EngagementStore.queue(this@EngagementActivity, item, groups.map { (it.checkedRadioButtonId - 1).coerceAtLeast(-1) }, draft.text.toString()); saveDraft.run(); dialog.dismiss(); render(); sync(false) }
                catch (_: Exception) { toast(R.string.eng_save_error) }
            }
        } }
        dialog.show()
    }
}
