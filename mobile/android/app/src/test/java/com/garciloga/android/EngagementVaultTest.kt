package com.garciloga.android

import android.app.Application
import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Before
import org.junit.After
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.io.InputStream
import java.io.OutputStream
import java.security.*
import java.security.cert.Certificate
import java.security.spec.AlgorithmParameterSpec
import java.util.*
import javax.crypto.KeyGeneratorSpi
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec
import android.security.keystore.KeyGenParameterSpec

/** Test-only AndroidKeyStore provider; encryption itself uses real JCE AES-GCM, never a mocked cipher. */
class MemoryStoreSpi : KeyStoreSpi() {
    companion object { val keys = mutableMapOf<String, Key>() }
    override fun engineGetKey(alias: String, password: CharArray?) = keys[alias]
    override fun engineGetCertificateChain(alias: String): Array<Certificate>? = null
    override fun engineGetCertificate(alias: String): Certificate? = null
    override fun engineGetCreationDate(alias: String) = Date()
    override fun engineSetKeyEntry(alias: String, key: Key, password: CharArray?, chain: Array<out Certificate>?) { keys[alias] = key }
    override fun engineSetKeyEntry(alias: String, key: ByteArray, chain: Array<out Certificate>?) { error("not needed") }
    override fun engineSetCertificateEntry(alias: String, cert: Certificate) { error("not needed") }
    override fun engineDeleteEntry(alias: String) { keys.remove(alias) }
    override fun engineAliases(): Enumeration<String> = Collections.enumeration(keys.keys)
    override fun engineContainsAlias(alias: String) = keys.containsKey(alias)
    override fun engineSize() = keys.size
    override fun engineIsKeyEntry(alias: String) = keys.containsKey(alias)
    override fun engineIsCertificateEntry(alias: String) = false
    override fun engineGetCertificateAlias(cert: Certificate): String? = null
    override fun engineStore(stream: OutputStream?, password: CharArray?) {}
    override fun engineLoad(stream: InputStream?, password: CharArray?) {}
}
class MemoryKeyGeneratorSpi : KeyGeneratorSpi() {
    private var alias = ""
    override fun engineInit(random: SecureRandom?) {}
    override fun engineInit(size: Int, random: SecureRandom?) {}
    override fun engineInit(spec: AlgorithmParameterSpec?, random: SecureRandom?) { alias = (spec as KeyGenParameterSpec).keystoreAlias }
    override fun engineGenerateKey(): SecretKey = SecretKeySpec(ByteArray(32).also { SecureRandom().nextBytes(it) }, "AES").also { MemoryStoreSpi.keys[alias] = it }
}
class MemoryAndroidProvider : Provider("AndroidKeyStore", 1.0, "Test-only memory key provider") {
    init { put("KeyStore.AndroidKeyStore", MemoryStoreSpi::class.java.name); put("KeyGenerator.AES", MemoryKeyGeneratorSpi::class.java.name) }
}
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [33], application = Application::class)
class EngagementVaultTest {
    private lateinit var c: Context
    private val a = "00000000-0000-4000-8000-000000000001"
    private val b = "00000000-0000-4000-8000-000000000002"
    private fun account() = JSONObject("""{"revision":1,"settings":{"goal":1,"enabled":false,"mutedUntil":0,"dailyHour":18,"dailyMinute":0,"riskHour":21,"riskMinute":0,"timeZone":"UTC"},"days":{},"microAnswers":[],"checkpoints":[]}""")
    private fun bundle(id: String, state: JSONObject = account()) = JSONObject().put("accountId", id).put("expiresAt", 1)
        .put("account", state).put("scopes", JSONArray().put(JSONObject().put("organizationId", JSONObject.NULL)))
        .put("lessons", JSONArray().put(JSONObject().put("key", "lesson-1").put("cacheKey", "personal:lesson-1").put("position", "customer_success")
            .put("title", "Sensitive lesson").put("kind", "position").put("organizationId", JSONObject.NULL).put("contentRevision", "a".repeat(64)).put("baseRevision", "none")))
    @Before fun setup() {
        Security.removeProvider("AndroidKeyStore"); Security.addProvider(MemoryAndroidProvider()); MemoryStoreSpi.keys.clear()
        c = RuntimeEnvironment.getApplication()
        c.noBackupFilesDir.resolve("engagement").deleteRecursively()
        c.getSharedPreferences("garciloga.engagement.epoch", Context.MODE_PRIVATE).edit().clear().commit()
    }
    @After fun cleanup() { Security.removeProvider("AndroidKeyStore") }
    @Test fun encryptedVaultHasNoExpiryAndSignOutPreservesUnsyncedAccountWork() {
        EngagementStore.install(c, bundle(a))
        assertFalse(EngagementStore.read(c)!!.has("expiresAt"))
        assertTrue(EngagementStore.microAnswer(c, "Keep my reflection"))
        val before = EngagementStore.read(c)!!
        val id = before.getJSONArray("journal").getJSONObject(0).getString("id")
        val bytes = c.noBackupFilesDir.resolve("engagement/$a.enc").readBytes()
        assertFalse(String(bytes).contains("Keep my reflection")); assertFalse(String(bytes).contains("Sensitive lesson"))
        val oldEpoch = EngagementStore.generation(c)
        val lessonA = EngagementStore.lessons(before)[0]
        EngagementStore.clear(c); assertNull(EngagementStore.read(c))
        assertTrue(c.noBackupFilesDir.resolve("engagement/$a.enc").exists())
        EngagementStore.install(c, bundle(b)); assertTrue(EngagementStore.reflections(EngagementStore.read(c)!!).isEmpty())
        assertTrue(runCatching { EngagementStore.queue(c, lessonA, listOf(0), "x".repeat(150)) }.isFailure)
        EngagementStore.settle(c, JSONArray(), account(), oldEpoch)
        assertEquals(b, EngagementStore.read(c)!!.getString("accountId"))
        EngagementStore.install(c, bundle(a)); val restored = EngagementStore.read(c)!!
        assertEquals(id, restored.getJSONArray("journal").getJSONObject(0).getString("id"))
        assertEquals("Keep my reflection", EngagementStore.reflections(restored)[0].getString("text"))
    }
    @Test fun draftsCoalesceOnlyBeforeSendingAndStaleEditsRemainAvailableForResolution() {
        EngagementStore.install(c, bundle(a)); val lesson = EngagementStore.lessons(EngagementStore.read(c)!!)[0]
        EngagementStore.saveCheckpoint(c, lesson, listOf(-1), "First draft", 20)
        EngagementStore.saveCheckpoint(c, lesson, listOf(0), "Latest unsent draft", 40)
        assertEquals(1, EngagementStore.read(c)!!.getJSONArray("journal").length())
        val epoch = EngagementStore.generation(c); val sent = EngagementStore.claimJournal(c, epoch).getJSONObject(0)
        EngagementStore.saveCheckpoint(c, lesson, listOf(1), "Edited while sending", 50)
        val queued = EngagementStore.read(c)!!.getJSONArray("journal")
        assertEquals(2, queued.length()); assertEquals("Latest unsent draft", queued.getJSONObject(0).getJSONObject("body").getString("draft"))
        assertEquals(1, queued.getJSONObject(1).getJSONObject("body").getInt("baseRevision"))
        val state = account().put("checkpoints", JSONArray().put(JSONObject().put("scope", "personal").put("item", "lesson-1").put("revision", 2).put("body", JSONObject().put("draft", "Other device version"))))
        EngagementStore.settle(c, JSONArray().put(JSONObject().put("id", sent.getString("id")).put("outcome", "applied")), state, epoch)
        val localId = EngagementStore.read(c)!!.getJSONArray("journal").getJSONObject(0).getString("id")
        EngagementStore.settle(c, JSONArray().put(JSONObject().put("id", localId).put("outcome", "conflict")), state, epoch)
        assertEquals("Other device version", EngagementStore.checkpoint(EngagementStore.read(c)!!, lesson)!!.getJSONObject("body").getString("draft"))
        EngagementStore.resolveJournal(c, localId, true)
        val retry = EngagementStore.read(c)!!.getJSONArray("journal").getJSONObject(0)
        assertNotEquals(localId, retry.getString("id")); assertEquals(2, retry.getJSONObject("body").getInt("baseRevision"))
        assertEquals("Edited while sending", retry.getJSONObject("body").getString("draft"))
    }
    @Test fun stalePredecessorBlocksDependentEditsUntilExplicitResolution() {
        EngagementStore.install(c, bundle(a)); val lesson = EngagementStore.lessons(EngagementStore.read(c)!!)[0]
        EngagementStore.saveCheckpoint(c, lesson, listOf(0), "Original", 10)
        val epoch = EngagementStore.generation(c); val first = EngagementStore.claimJournal(c, epoch).getJSONObject(0)
        EngagementStore.saveCheckpoint(c, lesson, listOf(1), "Newest local draft", 20)
        assertEquals(1, EngagementStore.claimJournal(c, epoch).length())
        val canonical = account().put("checkpoints", JSONArray().put(JSONObject().put("scope", "personal").put("item", "lesson-1").put("revision", 1).put("body", JSONObject().put("draft", "Other device"))))
        EngagementStore.settle(c, JSONArray().put(JSONObject().put("id", first.getString("id")).put("outcome", "conflict")), canonical, epoch)
        assertEquals(0, EngagementStore.claimJournal(c, epoch).length())
        assertEquals("Other device", EngagementStore.checkpoint(EngagementStore.read(c)!!, lesson)!!.getJSONObject("body").getString("draft"))
        EngagementStore.resolveJournal(c, first.getString("id"), true)
        val retry = EngagementStore.claimJournal(c, epoch).getJSONObject(0)
        assertEquals("Newest local draft", retry.getJSONObject("body").getString("draft"))
        assertEquals(1, retry.getJSONObject("body").getInt("baseRevision"))
        EngagementStore.settle(c, JSONArray().put(JSONObject().put("id", retry.getString("id")).put("outcome", "conflict")), canonical, epoch)
        EngagementStore.resolveJournal(c, retry.getString("id"), false)
        assertEquals(0, EngagementStore.read(c)!!.getJSONArray("journal").length())
    }

    @Test fun unreadableRetainedWorkCannotBeOverwrittenByANewDownload() {
        EngagementStore.install(c, bundle(a)); EngagementStore.microAnswer(c, "Preserve even on corruption")
        val file = c.noBackupFilesDir.resolve("engagement/$a.enc")
        val bytes = file.readBytes(); bytes[bytes.lastIndex] = (bytes.last().toInt() xor 1).toByte(); file.writeBytes(bytes)
        assertNull(EngagementStore.read(c))
        assertTrue(runCatching { EngagementStore.install(c, bundle(a)) }.isFailure)
        assertArrayEquals(bytes, file.readBytes())
    }

}
