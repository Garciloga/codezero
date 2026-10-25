package com.garciloga.android

import android.content.Context
import android.webkit.CookieManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/** Uses the existing WebView session only in memory; no cookies or server credentials on disk. */
object EngagementSync {
    private val worker = Executors.newSingleThreadExecutor()
    fun run(c: Context, download: Boolean = false, bootstrap: Boolean = false, done: (Boolean) -> Unit = {}) {
        if (!download && !bootstrap && EngagementStore.read(c) == null) { done(true); return }
        val initialGeneration = EngagementStore.generation(c)
        // Called on the UI thread (including connectivity callbacks posted to that thread).
        val cookies = CookieManager.getInstance().getCookie(BuildConfig.APP_URL).orEmpty()
        val locale = if (c.resources.configuration.locales[0].language == "en") "en" else "es"
        val app = c.applicationContext
        worker.execute {
            var ok = false
            var generation = initialGeneration
            try {
                val (code, fresh) = request(cookies, "GET", "/api/mobile/engagement?lang=$locale", null)
                if (generation != EngagementStore.generation(app)) { done(false); return@execute }
                val old = EngagementStore.read(app)
                if (code == 401 || code == 403) {
                    EngagementStore.clear(app)
                }
                if (code == 200) {
                    if (generation != EngagementStore.generation(app)) { done(false); return@execute }
                    if (download || bootstrap || old != null) generation = EngagementStore.install(app, fresh, generation, download)
                    if (generation < 0) { done(false); return@execute }
                    val data = EngagementStore.read(app)
                    var retry = false
                    if (data != null && data.getString("accountId") == fresh.getString("accountId")) {
                        while (true) {
                            val batch = EngagementStore.claimJournal(app, generation)
                            if (batch.length() == 0) break
                            val (journalCode, response) = request(cookies, "POST", "/api/mobile/engagement/state", JSONObject().put("accountId", fresh.getString("accountId")).put("events", batch))
                            if (generation != EngagementStore.generation(app)) { done(false); return@execute }
                            if (journalCode == 200 && response.optJSONArray("results") != null && response.optJSONObject("account") != null) {
                                val results = response.getJSONArray("results")
                                val expected = (0 until batch.length()).map { batch.getJSONObject(it).getString("id") }.toSet()
                                val actual = (0 until results.length()).map { results.getJSONObject(it).getString("id") }
                                require(actual.size == expected.size && actual.toSet() == expected)
                                require((0 until results.length()).all { results.getJSONObject(it).optString("outcome") in listOf("applied", "conflict") })
                                EngagementStore.settle(app, results, response.getJSONObject("account"), generation)
                            } else { if (journalCode == 401 || journalCode == 403) EngagementStore.clear(app); done(false); return@execute }
                        }
                        val pending = data.optJSONArray("pending") ?: JSONArray()
                        for (i in 0 until pending.length()) {
                            val item = pending.getJSONObject(i)
                            val id = item.getString("requestId")
                            if (data.optJSONObject("conflicts")?.has(id) == true) continue
                            if (generation != EngagementStore.generation(app)) { done(false); return@execute }
                            val (status, response) = request(cookies, "POST", "/api/mobile/engagement", item)
                            if (generation != EngagementStore.generation(app)) { done(false); return@execute }
                            if (status == 200 && response.optString("requestId") == id) EngagementStore.acknowledge(app, id, generation, true)
                            else if (status == 409) EngagementStore.conflict(app, id, response.optString("error"), generation)
                            else if (status == 401 || status == 403) { EngagementStore.clear(app); break }
                            else if (status == 400) EngagementStore.conflict(app, id, "INVALID_REQUEST", generation)
                            else { retry = true; break } // Keep the UUID for transport errors and retries.
                        }
                        if (pending.length() > 0 && generation == EngagementStore.generation(app)) {
                            val (refreshCode, updated) = request(cookies, "GET", "/api/mobile/engagement?lang=$locale", null)
                            if (refreshCode == 200) generation = EngagementStore.install(app, updated, generation)
                        }
                    }
                    ok = !retry
                }
            } catch (_: Exception) { /* Connection loss leaves encrypted work pending. */ }
            done(ok)
        }
    }
    fun history(c: Context, before: Long? = null, kind: String = "reflection", done: (JSONObject?) -> Unit) {
        val cookies = CookieManager.getInstance().getCookie(BuildConfig.APP_URL).orEmpty()
        val epoch = EngagementStore.generation(c)
        worker.execute {
            val response = try { val (code, body) = request(cookies, "GET", "/api/mobile/engagement/state?kind=" + kind + (before?.let { "&before=$it" } ?: ""), null); if (code == 200 && epoch == EngagementStore.generation(c)) body else null } catch (_: Exception) { null }
            done(response)
        }
    }
    fun registerStudyPush(c: Context, token: String) {
        val cookies = CookieManager.getInstance().getCookie(BuildConfig.APP_URL).orEmpty()
        val epoch = EngagementStore.generation(c)
        worker.execute {
            if (epoch != EngagementStore.generation(c) || !EngagementPreferences.allowed(c)) return@execute
            try { request(cookies, "POST", "/api/mobile/push", JSONObject().put("platform", "android").put("installationId", GarcilogaPush.installationId(c)).put("token", token).put("categories", JSONArray().put("study")).put("preserveCategories", true)) } catch (_: Exception) { }
        }
    }
    private fun request(cookies: String, method: String, path: String, payload: JSONObject?): Pair<Int, JSONObject> {
        val origin = BuildConfig.APP_URL.trimEnd('/')
        val conn = URL(origin + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = method; conn.connectTimeout = 10000; conn.readTimeout = 15000
            conn.instanceFollowRedirects = false; conn.useCaches = false
            conn.setRequestProperty("Cookie", cookies); conn.setRequestProperty("Accept", "application/json")
            if (payload != null) {
                conn.setRequestProperty("Origin", origin); conn.setRequestProperty("Content-Type", "application/json")
                conn.doOutput = true
                conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = conn.responseCode
            val stream = if (status in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.use { input ->
                val output = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(8192)
                while (true) { val count = input.read(buffer); if (count < 0) break; require(output.size() + count <= 8 * 1024 * 1024); output.write(buffer, 0, count) }
                output.toByteArray()
            } ?: ByteArray(0)
            require(raw.size <= 8 * 1024 * 1024)
            return status to if (raw.isEmpty()) JSONObject() else try { JSONObject(String(raw, Charsets.UTF_8)) } catch (_: Exception) { JSONObject() }
        } finally { conn.disconnect() }
    }
}
