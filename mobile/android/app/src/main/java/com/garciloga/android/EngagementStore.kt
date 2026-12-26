package com.garciloga.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Durable encrypted per-account vaults. Signing out hides them; it does not erase unsynced work. */
object EngagementStore {
    private const val KEY = "garciloga.engagement.v1"
    private const val LIMIT = 8 * 1024 * 1024
    private val identity = Regex("^[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$")
    private fun prefs(c: Context) = c.getSharedPreferences("garciloga.engagement.epoch", Context.MODE_PRIVATE)
    private fun file(c: Context, account: String): AtomicFile {
        require(identity.matches(account))
        return AtomicFile(File(c.noBackupFilesDir, "engagement/$account.enc"))
    }
    @Synchronized fun generation(c: Context) = prefs(c).getLong("epoch", 0)
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(KEY, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    private fun decrypt(target: AtomicFile, aad: String): JSONObject? = try {
        if (!target.baseFile.exists()) null else {
            val bytes = target.readFully(); require(bytes.size in 29..LIMIT)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
            cipher.updateAAD(aad.toByteArray())
            JSONObject(String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8)).apply { remove("expiresAt") }
        }
    } catch (_: Exception) { null } // Preserve unreadable ciphertext; never destroy unsynced work automatically.
    @Synchronized fun read(c: Context): JSONObject? {
        val active = prefs(c).getString("active", null)
        if (active != null && identity.matches(active)) return decrypt(file(c, active), "$KEY:$active")?.takeIf { it.optString("accountId") == active }
        if (!prefs(c).getBoolean("migrated", false)) {
            val old = decrypt(AtomicFile(File(c.noBackupFilesDir, "engagement-v1.enc")), KEY)
            if (old != null && identity.matches(old.optString("accountId"))) {
                prefs(c).edit().putString("active", old.getString("accountId")).putBoolean("migrated", true).commit()
                migrateJournal(c, old); write(c, old)
                AtomicFile(File(c.noBackupFilesDir, "engagement-v1.enc" )).delete()
                return old
            }
        }
        return null
    }
    @Synchronized fun write(c: Context, data: JSONObject) {
        val account = data.getString("accountId")
        require(account == prefs(c).getString("active", null))
        data.remove("expiresAt")
        val bytes = data.toString().toByteArray(Charsets.UTF_8); require(bytes.size < LIMIT - 28)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()); updateAAD("$KEY:$account".toByteArray()) }
        val encrypted = cipher.doFinal(bytes); val target = file(c, account)
        val output = target.startWrite()
        try { output.write(cipher.iv); output.write(encrypted); target.finishWrite(output) }
        catch (e: Exception) { target.failWrite(output); throw e }
    }
    /** Only an authenticated snapshot may activate another account. Epochs invalidate older network callbacks. */
    @Synchronized fun install(c: Context, bundle: JSONObject, epoch: Long = generation(c), download: Boolean = false): Long {
        if (epoch != generation(c)) return -1
        val account = bundle.getString("accountId"); require(identity.matches(account))
        val previous = prefs(c).getString("active", null)
        val old = if (previous == account) read(c) else decrypt(file(c, account), "$KEY:$account")
        require(old != null || !file(c, account).baseFile.exists()) // Never overwrite unreadable retained work.
        var nextEpoch = epoch
        if (previous != account) {
            nextEpoch++
            EngagementPreferences.prefs(c).edit().putBoolean("calendar", false).remove("lastCalendarEvent").apply()
        }
        prefs(c).edit().putString("active", account).putLong("epoch", nextEpoch).putBoolean("migrated", true).commit()
        if (old != null) {
            migrateJournal(c, old)
            for (name in listOf("pending", "journal", "journalConflicts", "journalSending", "conflicts", "synced")) old.opt(name)?.let { bundle.put(name, it) }
            // An interrupted request may already be stored on the server. Reconcile its UUID before replacing counters.
            if ((old.optJSONArray("journal")?.length() ?: 0) > 0) old.optJSONObject("account")?.let { bundle.put("account", it) }
        }
        val contentEnabled = download || old?.optBoolean("contentDownloads", true) != false
        if (!contentEnabled) bundle.put("lessons", JSONArray())
        bundle.put("contentDownloads", contentEnabled).put("journalMigrated", true)
        if (old == null && bundle.optJSONObject("account")?.optLong("revision") == 0L) {
            val settings = JSONObject(bundle.getJSONObject("account").getJSONObject("settings").toString()).put("timeZone", ZoneId.systemDefault().id)
            append(bundle, event(bundle, "settings", "personal", JSONObject().put("baseRevision", 0).put("settings", settings)))
        }
        for (lesson in lessons(bundle)) lesson.put("accountId", account)
        write(c, bundle); EngagementPreferences.restore(c, bundle); GarcilogaWidgetData.refresh(c)
        return nextEpoch
    }
    @Synchronized fun clear(c: Context) {
        EngagementSyncJob.cancel(c); c.getSystemService(android.app.NotificationManager::class.java).cancelAll()
        prefs(c).edit().remove("active").putBoolean("migrated", true).putLong("epoch", generation(c) + 1).commit()
        EngagementPreferences.prefs(c).edit().putBoolean("enabled", false).putBoolean("calendar", false).apply()
        GarcilogaWidgetData.refresh(c)
    }
    @Synchronized fun removeDownloads(c: Context) {
        val data = read(c) ?: return
        data.put("lessons", JSONArray()).put("contentDownloads", false); write(c, data); GarcilogaWidgetData.refresh(c)
    }
    fun bytes(c: Context): Long = prefs(c).getString("active", null)?.takeIf { identity.matches(it) }?.let { file(c, it).baseFile.length() } ?: 0
    fun lessons(data: JSONObject): List<JSONObject> = objects(data.optJSONArray("lessons"))
    fun objects(list: JSONArray?): List<JSONObject> = if (list == null) emptyList() else (0 until list.length()).map { list.getJSONObject(it) }
    fun cacheKey(lesson: JSONObject) = lesson.optString("cacheKey", "personal:" + lesson.getString("key"))
    fun accessible(data: JSONObject, scope: String): Boolean = scope == "personal" || objects(data.optJSONArray("scopes")).any { it.optString("organizationId") == scope }
    fun pendingKey(item: JSONObject) = (item.optString("organizationId").takeUnless { it.isBlank() || it == "null" } ?: "personal") + ":" + item.optString("item")
    fun scope(lesson: JSONObject) = lesson.optString("organizationId").takeUnless { it.isBlank() || it == "null" } ?: "personal"
    private fun zone(data: JSONObject): ZoneId = try { ZoneId.of(data.optJSONObject("account")?.optJSONObject("settings")?.optString("timeZone") ?: ZoneId.systemDefault().id) } catch (_: Exception) { ZoneId.systemDefault() }
    fun day(data: JSONObject) = LocalDate.now(zone(data)).toString()
    private fun event(data: JSONObject, kind: String, scope: String, body: JSONObject): JSONObject = JSONObject()
        .put("id", UUID.randomUUID().toString()).put("kind", kind).put("scope", scope).put("day", day(data)).put("at", System.currentTimeMillis()).put("body", body)
    private fun append(data: JSONObject, value: JSONObject) { data.put("journal", (data.optJSONArray("journal") ?: JSONArray()).put(value)) }
    @Synchronized fun queue(c: Context, lesson: JSONObject, answers: List<Int>, draft: String) {
        val data = read(c) ?: error("ACCOUNT_UNAVAILABLE")
        require(lesson.optString("accountId") == data.getString("accountId"))
        require(lessons(data).any { cacheKey(it) == cacheKey(lesson) })
        val pending = data.optJSONArray("pending") ?: JSONArray()
        require(objects(pending).none { pendingKey(it) == cacheKey(lesson) })
        val item = JSONObject().put("accountId", data.getString("accountId")).put("requestId", UUID.randomUUID().toString())
            .put("item", lesson.getString("key")).put("organizationId", lesson.opt("organizationId") ?: JSONObject.NULL)
            .put("contentRevision", lesson.getString("contentRevision"))
        if (lesson.optString("kind") == "course") {
            item.put("kind", "course").put("slug", lesson.getString("slug")).put("versionId", lesson.getString("versionId"))
                .put("module", lesson.getInt("module")).put("lessonIndex", lesson.getInt("lessonIndex"))
        } else {
            require(draft.trim().length in 120..24000)
            item.put("position", lesson.getString("position")).put("baseRevision", lesson.getString("baseRevision"))
                .put("answers", JSONArray(answers)).put("draft", draft)
        }
        pending.put(item); data.put("pending", pending)
        append(data, event(data, "study", scope(lesson), JSONObject().put("item", lesson.getString("key"))))
        write(c, data); GarcilogaWidgetData.refresh(c); EngagementSyncJob.schedule(c)
    }
    @Synchronized fun microAnswer(c: Context, text: String): Boolean {
        if (!EngagementPolicy.answerValid(text)) return false
        val data = read(c) ?: return false
        append(data, event(data, "reflection", "personal", JSONObject().put("text", text)))
        write(c, data); GarcilogaWidgetData.refresh(c); EngagementSyncJob.schedule(c); return true
    }
    private fun revisionKey(entry: JSONObject): String? = when (entry.optString("kind")) {
        "settings" -> "settings"
        "checkpoint" -> entry.optString("scope") + ":" + entry.getJSONObject("body").optString("item")
        else -> null
    }
    private fun revisionEvent(data: JSONObject, kind: String, scope: String, body: JSONObject) {
        val entries = objects(data.optJSONArray("journal"))
        val previous = entries.lastOrNull { it.optString("kind") == kind && it.optString("scope") == scope && (kind == "settings" || it.getJSONObject("body").optString("item") == body.optString("item")) }
        val sending = data.optJSONObject("journalSending") ?: JSONObject()
        val keep = JSONArray()
        if (previous != null) {
            val sent = sending.optBoolean(previous.getString("id"))
            body.put("baseRevision", previous.getJSONObject("body").getLong("baseRevision") + if (sent) 1 else 0)
            for (entry in entries) if (sent || entry.getString("id") != previous.getString("id")) keep.put(entry)
        } else for (entry in entries) keep.put(entry)
        val next = event(data, kind, scope, body)
        if (previous != null && data.optJSONObject("journalConflicts")?.has(previous.getString("id")) == true) {
            val conflicts = data.optJSONObject("journalConflicts") ?: JSONObject()
            conflicts.put(next.getString("id"), true); data.put("journalConflicts", conflicts)
        }
        data.put("journal", keep); append(data, next)
    }
    @Synchronized fun saveSettings(c: Context) {
        val data = read(c) ?: return
        val body = JSONObject().put("baseRevision", data.optJSONObject("account")?.optLong("revision") ?: 0).put("settings", EngagementPreferences.export(c))
        revisionEvent(data, "settings", "personal", body); write(c, data); EngagementSyncJob.schedule(c)
    }
    fun checkpoint(data: JSONObject, lesson: JSONObject): JSONObject? {
        val pending = objects(data.optJSONArray("journal")).lastOrNull { it.optString("kind") == "checkpoint" && data.optJSONObject("journalConflicts")?.has(it.getString("id")) != true && it.optString("scope") == scope(lesson) && it.getJSONObject("body").optString("item") == lesson.optString("key") }
        if (pending != null) return JSONObject().put("body", pending.getJSONObject("body")).put("revision", pending.getJSONObject("body").optLong("baseRevision"))
        return objects(data.optJSONObject("account")?.optJSONArray("checkpoints")).find { it.optString("scope") == scope(lesson) && it.optString("item") == lesson.optString("key") }
    }
    @Synchronized fun saveCheckpoint(c: Context, lesson: JSONObject, answers: List<Int>, draft: String, scroll: Int) {
        val data = read(c) ?: return
        if (lesson.optString("accountId") != data.getString("accountId")) return
        val current = checkpoint(data, lesson)
        val body = JSONObject().put("item", lesson.getString("key")).put("contentRevision", lesson.getString("contentRevision"))
            .put("baseRevision", current?.optLong("revision") ?: 0).put("answers", JSONArray(answers)).put("draft", draft.take(24000)).put("scroll", scroll.coerceIn(0, 100))
        if (current?.optJSONObject("body")?.let { it.optString("draft") == draft && it.optJSONArray("answers")?.toString() == JSONArray(answers).toString() && it.optInt("scroll") == scroll } == true) return
        revisionEvent(data, "checkpoint", scope(lesson), body); write(c, data); EngagementSyncJob.schedule(c)
    }
    @Synchronized fun claimJournal(c: Context, epoch: Long): JSONArray {
        if (epoch != generation(c)) return JSONArray()
        val data = read(c) ?: return JSONArray(); val result = JSONArray()
        val sending = data.optJSONObject("journalSending") ?: JSONObject(); var bytes = 200
        val entries = objects(data.optJSONArray("journal"))
        val blocked = entries.filter { data.optJSONObject("journalConflicts")?.has(it.getString("id")) == true }.mapNotNull { revisionKey(it) }.toMutableSet()
        for (entry in entries) {
            if (!accessible(data, entry.getString("scope")) || data.optJSONObject("journalConflicts")?.has(entry.getString("id")) == true) continue
            val key = revisionKey(entry)
            if (key != null && !blocked.add(key)) continue // Reconcile the predecessor before sending a dependent edit.
            val size = entry.toString().toByteArray(Charsets.UTF_8).size
            if (result.length() >= 20 || bytes + size > 250000) break
            result.put(entry); bytes += size; sending.put(entry.getString("id"), true)
        }
        data.put("journalSending", sending); write(c, data); return result
    }
    @Synchronized fun settle(c: Context, results: JSONArray, account: JSONObject, epoch: Long) {
        if (epoch != generation(c)) return
        val data = read(c) ?: return
        val byId = objects(results).associateBy { it.getString("id") }; val conflicts = data.optJSONObject("journalConflicts") ?: JSONObject()
        val kept = JSONArray()
        for (entry in objects(data.optJSONArray("journal"))) {
            val result = byId[entry.getString("id")]
            if (result != null && result.optString("outcome") != "conflict") data.optJSONObject("journalSending")?.remove(entry.getString("id"))
            if (result == null) kept.put(entry)
            else if (result.optString("outcome") == "conflict") { conflicts.put(entry.getString("id"), true); kept.put(entry) }
        }
        val blocked = objects(kept).filter { conflicts.has(it.getString("id")) }.mapNotNull { revisionKey(it) }.toSet()
        for (entry in objects(kept)) if (revisionKey(entry) in blocked) conflicts.put(entry.getString("id"), true)
        data.put("journal", kept).put("journalConflicts", conflicts).put("account", account)
        write(c, data); EngagementPreferences.restore(c, data); GarcilogaWidgetData.refresh(c)
    }
    @Synchronized fun resolveJournal(c: Context, id: String, keepLocal: Boolean) {
        val data = read(c) ?: return
        val entries = objects(data.optJSONArray("journal"))
        val selected = entries.find { it.getString("id") == id } ?: return
        val key = revisionKey(selected) ?: return
        val related = entries.filter { revisionKey(it) == key }
        val latest = related.last()
        val kept = JSONArray()
        for (entry in entries) if (revisionKey(entry) != key) kept.put(entry)
        if (keepLocal) {
            val body = JSONObject(latest.getJSONObject("body").toString())
            val revision = if (latest.getString("kind") == "settings") data.getJSONObject("account").optLong("revision") else
                objects(data.getJSONObject("account").optJSONArray("checkpoints")).find { it.optString("scope") == latest.optString("scope") && it.optString("item") == body.optString("item") }?.optLong("revision") ?: 0
            body.put("baseRevision", revision)
            kept.put(event(data, latest.getString("kind"), latest.getString("scope"), body))
        }
        data.put("journal", kept)
        for (entry in related) {
            data.optJSONObject("journalConflicts")?.remove(entry.getString("id")); data.optJSONObject("journalSending")?.remove(entry.getString("id"))
        }
        write(c, data); EngagementPreferences.restore(c, data); EngagementSyncJob.schedule(c)
    }
    @Synchronized fun acknowledge(c: Context, id: String, epoch: Long = generation(c), synced: Boolean = false) {
        if (epoch != generation(c)) return
        val data = read(c) ?: return; val kept = JSONArray()
        for (item in objects(data.optJSONArray("pending"))) {
            if (item.getString("requestId") != id) kept.put(item)
            else if (synced) data.put("synced", (data.optJSONObject("synced") ?: JSONObject()).put((item.optString("organizationId").takeUnless { it == "null" || it.isBlank() } ?: "personal") + ":" + item.getString("item"), true))
        }
        data.put("pending", kept); write(c, data); GarcilogaWidgetData.refresh(c)
    }
    @Synchronized fun conflict(c: Context, id: String, reason: String, epoch: Long = generation(c)) {
        if (epoch != generation(c)) return
        val data = read(c) ?: return
        data.put("conflicts", (data.optJSONObject("conflicts") ?: JSONObject()).put(id, reason)); write(c, data)
    }
    private fun days(data: JSONObject): JSONObject {
        val result = JSONObject((data.optJSONObject("account")?.optJSONObject("days") ?: JSONObject()).toString())
        for (entry in objects(data.optJSONArray("journal"))) if (entry.optString("kind") in listOf("study", "reflection")) {
            val day = entry.getString("day"); result.put(day, result.optInt(day) + 1)
        }
        return result
    }
    fun today(data: JSONObject) = days(data).optInt(day(data))
    fun streak(data: JSONObject) = EngagementPolicy.streak(days(data).keys().asSequence().toSet(), LocalDate.now(zone(data)))
    fun reflections(data: JSONObject): List<JSONObject> = objects(data.optJSONObject("account")?.optJSONArray("microAnswers")).filter { accessible(data, it.optString("scope", "personal")) } +
        objects(data.optJSONArray("journal")).filter { it.optString("kind") == "reflection" && accessible(data, it.optString("scope", "personal")) }.map { JSONObject().put("id", it.getString("id")).put("at", it.getLong("at")).put("text", it.getJSONObject("body").getString("text")) }
    private fun migrateJournal(c: Context, data: JSONObject) {
        if (data.optBoolean("journalMigrated")) return
        val installation = GarcilogaPush.installationId(c)
        val reflections = objects(data.optJSONArray("microAnswers")); val counted = mutableMapOf<String, Int>()
        for ((index, note) in reflections.withIndex()) {
            val at = note.optLong("at", System.currentTimeMillis()); val day = Instant.ofEpochMilli(at).atZone(zone(data)).toLocalDate().toString()
            val e = event(data, "reflection", "personal", JSONObject().put("text", note.optString("text"))).put("at", at).put("day", day)
            e.put("id", UUID.nameUUIDFromBytes((data.getString("accountId") + installation + "reflection" + index).toByteArray()).toString()); append(data, e); counted[day] = (counted[day] ?: 0) + 1
        }
        val oldDays = data.optJSONObject("days") ?: JSONObject()
        for (day in oldDays.keys()) for (index in 0 until (oldDays.optInt(day) - (counted[day] ?: 0)).coerceAtLeast(0)) {
            val e = event(data, "study", "personal", JSONObject().put("item", "legacy-study")).put("day", day)
                .put("at", LocalDate.parse(day).atTime(12, 0).atZone(zone(data)).toInstant().toEpochMilli())
            e.put("id", UUID.nameUUIDFromBytes((data.getString("accountId") + installation + day + index).toByteArray()).toString()); append(data, e)
        }
        data.remove("days"); data.remove("microAnswers"); data.put("journalMigrated", true)
    }
}
