package com.garciloga.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import java.time.LocalDate
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** One encrypted vault, scoped to the downloaded account, with an atomic write and a 7-day lease. */
object EngagementStore {
    private const val KEY = "garciloga.engagement.v1"
    private const val LIMIT = 8 * 1024 * 1024
    private fun file(c: Context) = AtomicFile(File(c.noBackupFilesDir, "engagement-v1.enc"))
    @Synchronized fun generation(c: Context): Long = c.getSharedPreferences("garciloga.engagement.epoch", Context.MODE_PRIVATE).getLong("epoch", 0)
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(KEY, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
    }
    @Synchronized fun read(c: Context): JSONObject? {
        if (!file(c).baseFile.exists()) return null
        return try {
            val bytes = file(c).readFully()
            require(bytes.size in 29..LIMIT)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes.copyOfRange(0, 12)))
            cipher.updateAAD(KEY.toByteArray())
            val data = JSONObject(String(cipher.doFinal(bytes.copyOfRange(12, bytes.size)), Charsets.UTF_8))
            if (data.getLong("expiresAt") <= System.currentTimeMillis()) { file(c).delete(); null } else data
        } catch (_: Exception) { file(c).delete(); null }
    }
    @Synchronized fun write(c: Context, data: JSONObject) {
        val bytes = data.toString().toByteArray(Charsets.UTF_8)
        require(bytes.size < LIMIT - 28)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()); updateAAD(KEY.toByteArray()) }
        val encrypted = cipher.doFinal(bytes)
        val target = file(c); val output = target.startWrite()
        try { output.write(cipher.iv); output.write(encrypted); target.finishWrite(output) }
        catch (e: Exception) { target.failWrite(output); throw e }
    }
    @Synchronized fun install(c: Context, bundle: JSONObject, epoch: Long = generation(c)) {
        if (epoch != generation(c)) return
        require(bundle.getJSONArray("lessons").length() <= 500)
        val now = System.currentTimeMillis()
        require(bundle.getLong("expiresAt") - now in 1..605100000L)
        bundle.put("expiresAt", minOf(bundle.getLong("expiresAt"), now + 604800000L))
        val old = read(c)
        if (old != null && old.optString("accountId") == bundle.getString("accountId")) {
            bundle.put("pending", old.optJSONArray("pending") ?: JSONArray())
            bundle.put("days", old.optJSONObject("days") ?: JSONObject())
            bundle.put("microAnswers", old.optJSONArray("microAnswers") ?: JSONArray())
            bundle.put("conflicts", old.optJSONObject("conflicts") ?: JSONObject())
            bundle.put("synced", old.optJSONObject("synced") ?: JSONObject())
        }
        write(c, bundle)
        GarcilogaWidgetData.refresh(c)
    }
    @Synchronized fun clear(c: Context) {
        EngagementSyncJob.cancel(c)
        c.getSystemService(android.app.NotificationManager::class.java).cancelAll()
        c.getSharedPreferences("garciloga.engagement.epoch", Context.MODE_PRIVATE).edit().putLong("epoch", generation(c) + 1).commit()
        file(c).delete()
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (ks.containsAlias(KEY)) ks.deleteEntry(KEY)
        GarcilogaWidgetData.refresh(c)
    }
    fun bytes(c: Context): Long = file(c).baseFile.length()
    fun lessons(data: JSONObject): List<JSONObject> {
        val list = data.optJSONArray("lessons") ?: JSONArray()
        return (0 until list.length()).map { list.getJSONObject(it) }
    }
    @Synchronized fun queue(c: Context, lesson: JSONObject, answers: List<Int>, draft: String) {
        require(draft.trim().length in 120..24000)
        val data = read(c) ?: error("EXPIRED")
        require(lessons(data).any { it.getString("key") == lesson.getString("key") })
        val list = data.optJSONArray("pending") ?: JSONArray()
        require(list.length() < 100)
        // Never replace an unacknowledged mutation. A retry keeps exactly the same UUID and payload.
        require((0 until list.length()).none { list.getJSONObject(it).getString("item") == lesson.getString("key") })
        list.put(JSONObject().put("accountId", data.getString("accountId")).put("position", data.getString("position"))
            .put("requestId", UUID.randomUUID().toString()).put("item", lesson.getString("key"))
            .put("contentRevision", lesson.getString("contentRevision")).put("baseRevision", lesson.getString("baseRevision"))
            .put("answers", JSONArray(answers)).put("draft", draft))
        data.put("pending", list)
        recordDay(data)
        write(c, data); GarcilogaWidgetData.refresh(c)
        EngagementSyncJob.schedule(c)
    }
    private fun recordDay(data: JSONObject) {
        val days = data.optJSONObject("days") ?: JSONObject()
        val day = LocalDate.now().toString()
        days.put(day, days.optInt(day) + 1)
        data.put("days", days)
    }
    @Synchronized fun microAnswer(c: Context, text: String): Boolean {
        if (!EngagementPolicy.answerValid(text)) return false
        val data = read(c) ?: return false
        val answers = data.optJSONArray("microAnswers") ?: JSONArray()
        if (answers.length() >= 100) return false
        answers.put(JSONObject().put("at", System.currentTimeMillis()).put("text", text))
        data.put("microAnswers", answers); recordDay(data); write(c, data)
        GarcilogaWidgetData.refresh(c); return true
    }
    @Synchronized fun acknowledge(c: Context, id: String, epoch: Long = generation(c), synced: Boolean = false) {
        if (epoch != generation(c)) return
        val data = read(c) ?: return
        val pending = data.optJSONArray("pending") ?: return
        val kept = JSONArray()
        for (i in 0 until pending.length()) {
            val item = pending.getJSONObject(i)
            if (item.getString("requestId") != id) kept.put(item)
            else if (synced) {
                val marks = data.optJSONObject("synced") ?: JSONObject()
                marks.put(item.getString("item"), true); data.put("synced", marks)
            }
        }
        data.put("pending", kept); write(c, data); GarcilogaWidgetData.refresh(c)
    }
    @Synchronized fun conflict(c: Context, id: String, reason: String, epoch: Long = generation(c)) {
        if (epoch != generation(c)) return
        val data = read(c) ?: return
        val conflicts = data.optJSONObject("conflicts") ?: JSONObject()
        conflicts.put(id, reason); data.put("conflicts", conflicts); write(c, data)
    }
    fun today(data: JSONObject) = data.optJSONObject("days")?.optInt(LocalDate.now().toString()) ?: 0
    fun streak(data: JSONObject): Int {
        val days = data.optJSONObject("days") ?: JSONObject()
        return EngagementPolicy.streak(days.keys().asSequence().toSet())
    }
}
