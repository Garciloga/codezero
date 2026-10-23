package com.garciloga.android

import android.app.Application
import android.content.Context
import android.util.Base64
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import java.security.SecureRandom

/**
 * PR #220 · M2. Firebase starts only when the build carries an FCM configuration
 * (gradle properties fcmProjectId/fcmAppId/fcmApiKey/fcmSenderId). Without it push stays off
 * and the app behaves exactly as before. No account data is stored here.
 */
object GarcilogaPush {
    private const val PREFS = "garciloga.device.v1"
    private const val INSTALLATION = "installation_id"

    fun configured(): Boolean =
        BuildConfig.FCM_PROJECT_ID.isNotBlank() && BuildConfig.FCM_APP_ID.isNotBlank() &&
        BuildConfig.FCM_API_KEY.isNotBlank() && BuildConfig.FCM_SENDER_ID.isNotBlank()

    fun init(context: Context) {
        if (!configured() || FirebaseApp.getApps(context).isNotEmpty()) return
        val options = FirebaseOptions.Builder()
            .setProjectId(BuildConfig.FCM_PROJECT_ID)
            .setApplicationId(BuildConfig.FCM_APP_ID)
            .setApiKey(BuildConfig.FCM_API_KEY)
            .setGcmSenderId(BuildConfig.FCM_SENDER_ID)
            .build()
        FirebaseApp.initializeApp(context, options)
    }

    /** Random per-install id: lets the server revoke this phone without knowing anything about it. */
    fun installationId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.getString(INSTALLATION, null)?.let { return it }
        val bytes = ByteArray(24).also { SecureRandom().nextBytes(it) }
        val id = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
        prefs.edit().putString(INSTALLATION, id).apply()
        return id
    }

    fun requestToken(context: Context, done: (String?) -> Unit) {
        if (!configured()) { done(null); return }
        init(context)
        FirebaseMessaging.getInstance().token
            .addOnSuccessListener { done(it) }
            .addOnFailureListener { done(null) }
    }
}

/** Initializes Firebase once per process, before any messaging callback. */
class GarcilogaApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        GarcilogaPush.init(this)
    }
}
