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
internal class NativeBiometricGate(private val activity: Activity, private val root: FrameLayout) {
    private val preferences = activity.getSharedPreferences("garciloga-mobile-privacy", Context.MODE_PRIVATE)
    private var authorizedForeground = false
    private var promptActive = false
    private var overlay: FrameLayout? = null

    private fun supported(): Boolean = Build.VERSION.SDK_INT >= 30

    fun onResume() {
        if (enabled() && !authorizedForeground) lock()
    }

    fun onStop() {
        if (!promptActive) authorizedForeground = false
    }

    fun onDestroy() {
        overlay?.let { root.removeView(it) }
        overlay = null
    }

    fun enabled(): Boolean = preferences.getBoolean("reentry-biometric", false)

    fun enable() {
        if (!supported()) {
            message("La protección biométrica requiere Android 11 o posterior.")
            return
        }
        if (enabled()) {
            message("La protección biométrica ya está activa.")
            return
        }
        authenticate {
            preferences.edit().putBoolean("reentry-biometric", true).apply()
            authorizedForeground = true
            unlock()
            message("La protección al regresar a Garciloga está activada.")
        }
    }

    fun disable() {
        if (!enabled()) {
            message("La protección biométrica ya está desactivada.")
            return
        }
        authenticate {
            preferences.edit().putBoolean("reentry-biometric", false).apply()
            authorizedForeground = true
            unlock()
            message("La protección al regresar está desactivada.")
        }
    }

    private fun lock() {
        if (overlay == null) {
            val shield = FrameLayout(activity).apply {
                setBackgroundColor(Color.rgb(7, 58, 45))
                isClickable = true
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_YES
                contentDescription = "Garciloga protegida"
            }
            val column = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(28, 28, 28, 28)
            }
            val heading = TextView(activity).apply {
                text = "Garciloga protegida"
                textSize = 23f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            }
            val explanation = TextView(activity).apply {
                text = "Confirma la identidad del dispositivo para volver a tu espacio de aprendizaje."
                textSize = 15f
                setTextColor(Color.rgb(220, 240, 229))
                gravity = Gravity.CENTER
                setPadding(0, 16, 0, 18)
            }
            val button = Button(activity).apply {
                text = "Desbloquear"
                setOnClickListener { authenticate { authorizedForeground = true; unlock() } }
            }
            column.addView(heading)
            column.addView(explanation)
            column.addView(button)
            shield.addView(column, FrameLayout.LayoutParams(-1, -2, Gravity.CENTER))
            root.addView(shield, FrameLayout.LayoutParams(-1, -1))
            overlay = shield
        }
        if (!promptActive) authenticate { authorizedForeground = true; unlock() }
    }

    private fun unlock() {
        overlay?.let { root.removeView(it) }
        overlay = null
    }

    private fun authenticate(onSuccess: () -> Unit) {
        if (!supported()) return
        if (promptActive) return
        val manager = activity.getSystemService(BiometricManager::class.java)
        val methods = BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL
        if (manager == null || manager.canAuthenticate(methods) != BiometricManager.BIOMETRIC_SUCCESS) {
            message("Configura huella, rostro o bloqueo seguro en los ajustes de tu teléfono.")
            return
        }
        promptActive = true
        val signal = CancellationSignal()
        val prompt = BiometricPrompt.Builder(activity)
            .setTitle("Protección de Garciloga")
            .setSubtitle("Confirma tu identidad")
            .setAllowedAuthenticators(methods)
            .build()
        prompt.authenticate(signal, activity.mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                promptActive = false
                onSuccess()
            }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                promptActive = false
                // Local gate remains visible after cancel/error; no silent bypass.
                if (overlay == null) message("No se pudo confirmar tu identidad.")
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
