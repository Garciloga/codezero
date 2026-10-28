package com.garciloga.android

import android.app.Activity
import android.content.Context
import android.graphics.Color
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * Optional foreground privacy gate, NOT authentication/authorization.
 * WebView retains its server session; this never stores tokens, credentials or biometrics.
 * Fail closed for local UI if user opted in. Device security must remain configured.
 */
internal class NativeBiometricGate(private val activity: Activity, private val root: FrameLayout,
    private val sensitiveContent: View, private val afterUnlock: () -> Unit = {}) {
    private val preferences = activity.getSharedPreferences("garciloga-mobile-privacy", Context.MODE_PRIVATE)
    private var authorizedForeground = false
    private var promptActive = false
    private var foreground = false
    private var overlay: FrameLayout? = null

    private fun supported(): Boolean = Build.VERSION.SDK_INT >= 30

    fun onResume() {
        foreground = true
        if (enabled() && !authorizedForeground) lock()
    }

    fun onStop() {
        // The protected UI must cover the task preview even when Auth stays valid.
        foreground = false
        authorizedForeground = false
        if (enabled()) lock(autoPrompt = false)
    }

    fun onDestroy() {
        sensitiveContent.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        overlay?.let { root.removeView(it) }
        overlay = null
    }

    fun enabled(): Boolean = preferences.getBoolean("reentry-biometric", false)

    fun enable() {
        if (!supported()) {
            message(activity.getString(R.string.mobile_bio_requires_android))
            return
        }
        if (enabled()) {
            message(activity.getString(R.string.mobile_bio_already_enabled))
            return
        }
        authenticate {
            preferences.edit().putBoolean("reentry-biometric", true).apply()
            authorizedForeground = true
            unlock()
            message(activity.getString(R.string.mobile_bio_enabled))
        }
    }

    fun disable() {
        if (!enabled()) {
            message(activity.getString(R.string.mobile_bio_already_disabled))
            return
        }
        authenticate {
            preferences.edit().putBoolean("reentry-biometric", false).apply()
            authorizedForeground = true
            unlock()
            message(activity.getString(R.string.mobile_bio_disabled))
        }
    }

    private fun lock(autoPrompt: Boolean = true) {
        sensitiveContent.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        if (overlay == null) {
            val shield = FrameLayout(activity).apply {
                setBackgroundColor(Color.rgb(7, 58, 45))
                isClickable = true
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
                contentDescription = activity.getString(R.string.mobile_bio_locked)
            }
            val column = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(28, 28, 28, 28)
            }
            val heading = TextView(activity).apply {
                text = activity.getString(R.string.mobile_bio_locked)
                textSize = 23f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            }
            val explanation = TextView(activity).apply {
                text = activity.getString(R.string.mobile_bio_explanation)
                textSize = 15f
                setTextColor(Color.rgb(220, 240, 229))
                gravity = Gravity.CENTER
                setPadding(0, 16, 0, 18)
            }
            val button = Button(activity).apply {
                text = activity.getString(R.string.mobile_bio_unlock)
                setOnClickListener { authenticate { authorizedForeground = true; unlock() } }
            }
            column.addView(heading)
            column.addView(explanation)
            column.addView(button)
            shield.addView(column, FrameLayout.LayoutParams(-1, -2, Gravity.CENTER))
            root.addView(shield, FrameLayout.LayoutParams(-1, -1))
            overlay = shield
        }
        if (autoPrompt && !promptActive) authenticate { authorizedForeground = true; unlock() }
    }

    private fun unlock() {
        sensitiveContent.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
        overlay?.let { root.removeView(it) }
        overlay = null
        afterUnlock()
    }

    private fun authenticate(onSuccess: () -> Unit) {
        if (!supported()) return
        if (promptActive) return
        val manager = activity.getSystemService(BiometricManager::class.java)
        val methods = BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (manager == null || manager.canAuthenticate(methods) != BiometricManager.BIOMETRIC_SUCCESS) {
            message(activity.getString(R.string.mobile_bio_configure))
            return
        }
        promptActive = true
        val signal = CancellationSignal()
        val prompt = BiometricPrompt.Builder(activity)
            .setTitle(activity.getString(R.string.mobile_bio_title))
            .setSubtitle(activity.getString(R.string.mobile_bio_subtitle))
            .setAllowedAuthenticators(methods)
            .build()
        prompt.authenticate(signal, activity.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                promptActive = false
                // An authentication callback after backgrounding must not unlock the next visit.
                if (foreground) onSuccess()
            }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                promptActive = false
                // Local gate remains visible after cancel/error; no silent bypass.
                if (overlay == null) message(activity.getString(R.string.mobile_bio_failed))
            }
            override fun onAuthenticationFailed() {
                // Keep the OS prompt active; user may retry.
            }
        })
    }

    private fun message(text: String) {
        Toast.makeText(activity, text, Toast.LENGTH_LONG).show()
    }
}
