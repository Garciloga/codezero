package com.garciloga.android

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.content.res.Configuration
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Environment
import android.os.Message
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.SslErrorHandler
import android.net.http.SslError
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.URLUtil
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import java.util.Locale
import org.json.JSONObject

/**
 * Garciloga Android: cliente oficial de la plataforma web.
 *
 * - Usa el backend REAL (cookies HttpOnly, roles, RLS, Stripe y cursos) de Garciloga.
 * - No almacena credenciales, tokens ni secretos dentro del APK.
 * - Nunca inyecta un puente JavaScript hacia código Android.
 * - Los dominios ajenos se abren en el navegador externo.
 * - No ofrece progreso sin conexión, notificaciones push o funciones no publicadas.
 */
class MainActivity : Activity() {

    private val homeUrl: String = BuildConfig.APP_URL.trimEnd('/') + "/"
    private val homeUri: Uri = Uri.parse(homeUrl)

    private lateinit var root: FrameLayout
    private lateinit var browser: WebView
    private lateinit var progress: ProgressBar
    private lateinit var errorPanel: LinearLayout
    private var isMainFrameUnavailable = false
    private var fileResult: ValueCallback<Array<Uri>>? = null
    private var pendingAudioPermission: PermissionRequest? = null
    private var pendingCameraPermission: PermissionRequest? = null
    private var pendingReminderAt: Long? = null
    private var engagementNetwork: android.net.ConnectivityManager.NetworkCallback? = null
    private var systemBack: OnBackInvokedCallback? = null
    // Ignore duplicate Back gestures while evaluating the trusted WebView menu state.
    private var backDecisionPending = false
    private var backDecisionToken = 0L
    private var backDecisionTimeout: Runnable? = null
    private var topScrim: View? = null
    private var bottomScrim: View? = null
    private var firstPageShown = false
    private var splashHeld = false
    private var systemNight = false
    private var webViewMajorVersion = 0
    private var webViewSupportsSafeArea = false
    private lateinit var palette: Palette
    private lateinit var biometricGate: NativeBiometricGate
    private lateinit var nativeTools: NativeTools
    // The WebView changes themes without a page navigation. Refresh native gesture-bar
    // colors while foregrounded; never expose a JavaScript-to-native bridge.
    // Only the newest trusted-page appearance sample may update system bars.
    private var chromeQueryToken = 0L
    private var chromePollingActive = false
    private val chromeHandler = Handler(Looper.getMainLooper())
    private val chromeSync = object : Runnable {
        override fun run() {
            // A queued callback must never restart sampling after onPause/onDestroy.
            if (!chromePollingActive || isFinishing || isDestroyed) return
            if (Build.VERSION.SDK_INT >= 35 && ::browser.isInitialized) {
                browser.url?.let { syncChromeWithPage(browser, it) }
                if (chromePollingActive && !isFinishing && !isDestroyed)
                    chromeHandler.postDelayed(this, 1500L)
            }
        }
    }

    /** Colores nativos adaptables; no reiniciar la WebView durante un cambio de tema. */
    private class Palette(
        val ink: Int, val canvas: Int, val canvasEnd: Int, val text: Int, val muted: Int,
        val action: Int, val onAction: Int, val coral: Int,
        val surfaceDay: Int, val surfaceNight: Int
    )

    companion object {
        private const val FILE_PICKER_REQUEST = 4102
        private const val AUDIO_PERMISSION_REQUEST = 4217
        private const val CAMERA_PERMISSION_REQUEST = 4219
        private const val NOTIFICATION_PERMISSION_REQUEST = 4218
        private const val PUSH_PERMISSION_REQUEST = 4220
        const val EXTRA_HREF = "garciloga_href"
    }

    /** Resolve native colors from current values/values-night without recreating WebView. */
    private fun readNativePalette(): Palette = Palette(
        ink = getColor(R.color.garciloga_ink),
        canvas = getColor(R.color.garciloga_canvas),
        canvasEnd = getColor(R.color.garciloga_canvas_end),
        text = getColor(R.color.garciloga_text),
        muted = getColor(R.color.garciloga_muted),
        action = getColor(R.color.garciloga_action),
        onAction = getColor(R.color.garciloga_on_action),
        coral = getColor(R.color.garciloga_coral),
        surfaceDay = getColor(R.color.garciloga_surface_day),
        surfaceNight = getColor(R.color.garciloga_surface_night)
    )

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        // Keep the active WebView/session and re-resolve palette on uiMode change.
        systemNight = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        palette = readNativePalette()
        if (Build.VERSION.SDK_INT < 35) {
            @Suppress("DEPRECATION")
            window.statusBarColor = palette.ink
            @Suppress("DEPRECATION")
            window.navigationBarColor = palette.ink
        }

        root = FrameLayout(this).apply {
            background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(
                palette.canvas, palette.canvasEnd
            ))
        }
        browser = createBrowser()
        root.addView(browser, FrameLayout.LayoutParams(-1, -1))
        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            // Executive: el progreso utiliza verde institucional en claro y oscuro.
            progressTintList = ColorStateList.valueOf(palette.action)
            progressBackgroundTintList = ColorStateList.valueOf(Color.TRANSPARENT)
            visibility = View.GONE
            contentDescription = getString(R.string.app_name)
        }
        root.addView(progress, FrameLayout.LayoutParams(-1, dp(3), Gravity.TOP))

        errorPanel = buildOfflinePanel()
        root.addView(errorPanel, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)
        biometricGate = NativeBiometricGate(this, root, browser)
        nativeTools = NativeTools(this, browser, { shareGarciloga() },
            { browser.url?.let { isTrustedOrigin(Uri.parse(it)) } == true },
            { isMainFrameUnavailable || browser.progress < 15 })

        // M136+ WebView exposes system bars / cutout as CSS safe-area-inset-*.
        // Older WebViews retain native margins; M139+ also resizes visual viewport for IME.
        webViewMajorVersion = WebView.getCurrentWebViewPackage()?.versionName
            ?.substringBefore('.')?.toIntOrNull() ?: 0
        webViewSupportsSafeArea = webViewMajorVersion >= 136
        if (Build.VERSION.SDK_INT >= 35) {
            window.setDecorFitsSystemWindows(false)
            // Prevent Android's system contrast scrim from painting a white gesture strip.
            window.isNavigationBarContrastEnforced = false
            // Franja superior en verde pizarrón (iconos claros), igual que la cabecera de la web;
            // franja inferior del color de la barra de pestañas de la página visible.
            val top = View(this).apply {
                setBackgroundColor(if (webViewSupportsSafeArea) Color.TRANSPARENT else palette.ink)
                isClickable = false
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            val bottom = View(this).apply {
                isClickable = false
                importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
            }
            root.addView(top, FrameLayout.LayoutParams(-1, 0, Gravity.TOP))
            root.addView(bottom, FrameLayout.LayoutParams(-1, 0, Gravity.BOTTOM))
            topScrim = top
            bottomScrim = bottom
            applyPageTheme(systemNight)
            root.setOnApplyWindowInsetsListener { _, insets ->
                val bars = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                )
                val keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom
                // Avoid reserving the system bars twice when a modern WebView uses
                // CSS safe areas. Native offline error panel always requires margins.
                val webTop = if (webViewSupportsSafeArea) 0 else bars.top
                val webBottom = when {
                    !webViewSupportsSafeArea -> maxOf(bars.bottom, keyboard)
                    webViewMajorVersion < 139 -> (keyboard - bars.bottom).coerceAtLeast(0)
                    else -> 0
                }
                (browser.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, webTop, bars.right, webBottom)
                }.also { browser.layoutParams = it }
                (errorPanel.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, bars.top, bars.right, maxOf(bars.bottom, keyboard))
                }.also { errorPanel.layoutParams = it }
                (progress.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, bars.top, bars.right, 0)
                }.also { progress.layoutParams = it }
                top.layoutParams = top.layoutParams.apply { height = bars.top }
                bottom.layoutParams = bottom.layoutParams.apply { height = bars.bottom }
                insets
            }
            root.requestApplyInsets()
        }

        // Android 12+: el logo de arranque se desvanece hacia la app en vez de cortarse.
        if (Build.VERSION.SDK_INT >= 31) {
            splashScreen.setOnExitAnimationListener { splash ->
                splash.animate().alpha(0f).scaleX(1.05f).scaleY(1.05f).setDuration(240)
                    .withEndAction { splash.remove() }.start()
            }
        }

        if (Build.VERSION.SDK_INT >= 33) {
            val callback = OnBackInvokedCallback { navigateBack() }
            systemBack = callback
            onBackInvokedDispatcher.registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, callback
            )
        }

        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val restored = savedInstanceState?.let { browser.restoreState(it) }
        if (restored == null) {
            // Primera carga: la web aparece cuando ya tiene contenido, sin pantalla vacía.
            // Si algo tarda, se muestra igual tras 2.5 s.
            browser.alpha = 0f
            if (Build.VERSION.SDK_INT >= 31) holdSplash()
            browser.postDelayed({ revealBrowser() }, 2500)
            browser.loadUrl(shortcutUrl(intent) ?: hrefUrl(intent) ?: homeUrl)
        } else {
            firstPageShown = true
        }
    }

    private fun createBrowser(): WebView = WebView(this).apply {
        setBackgroundColor(palette.canvas)
        isVerticalScrollBarEnabled = false
        isHorizontalScrollBarEnabled = false
        isFocusableInTouchMode = true

        settings.apply {
            javaScriptEnabled = true  // Requisito de Next.js/React; solo navegación de origen propio.
            // Identificador de presentación, NO control de acceso ni autorización.
            userAgentString = userAgentString + " GarcilogaAndroid/1.2.0"
            domStorageEnabled = true  // Preferencias y funcionamiento de frontend.
            databaseEnabled = false
            allowFileAccess = false
            allowContentAccess = true  // Selección con Storage Access Framework.
            allowFileAccessFromFileURLs = false
            allowUniversalAccessFromFileURLs = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_NO_CACHE
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = false
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
            mediaPlaybackRequiresUserGesture = true
            if (Build.VERSION.SDK_INT >= 26) safeBrowsingEnabled = true
        }

        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)

        webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView, request: WebResourceRequest
            ): Boolean {
                if (!request.isForMainFrame) return false
                // Only direct taps inside the trusted web surface may alter native privacy.
                if (request.url.scheme == "garciloga") {
                    val trustedTap = request.hasGesture() &&
                        browser.url?.let { isTrustedOrigin(Uri.parse(it)) } == true
                    if (trustedTap && request.url.host == "security") {
                        when (request.url.path) {
                            "/enable" -> biometricGate.enable()
                            "/disable" -> biometricGate.disable()
                        }
                    } else if (trustedTap && request.url.host == "reminder" &&
                        request.url.path == "/schedule" &&
                        browser.url?.let { Uri.parse(it).path == "/mobile" } == true) {
                        val at = request.url.getQueryParameter("at")?.toLongOrNull()
                        if (at != null) requestStudyReminder(at)
                    } else if (trustedTap && request.url.host == "tools" &&
                        request.url.path == "/menu" &&
                        browser.url?.let { Uri.parse(it).path == "/mobile" } == true) {
                        nativeTools.showContextMenu(browser)
                    } else if (trustedTap && request.url.host == "haptic" &&
                        request.url.path == "/tap" &&
                        browser.url?.let { Uri.parse(it).path == "/mobile" } == true) {
                        browser.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    } else if (trustedTap && onMobilePage() && request.url.host == "device" &&
                        request.url.path == "/identify") {
                        dispatchNative(JSONObject().put("type", "device").put("platform", "android")
                            .put("installationId", GarcilogaPush.installationId(this@MainActivity)))
                    } else if (trustedTap && onMobilePage() && request.url.host == "push" &&
                        request.url.path == "/register") {
                        requestPushToken()
                    } else if (trustedTap && onMobilePage() && request.url.host == "widget" &&
                        request.url.path == "/token") {
                        val saved = GarcilogaWidgetData.save(this@MainActivity, request.url.getQueryParameter("value").orEmpty())
                        dispatchNative(JSONObject().put("type", if (saved) "widget-saved" else "widget-cleared"))
                    } else if (trustedTap && onMobilePage() && request.url.host == "widget" &&
                        request.url.path == "/clear") {
                        GarcilogaWidgetData.clear(this@MainActivity)
                        dispatchNative(JSONObject().put("type", "widget-cleared"))
                    } else if (trustedTap && request.url.host == "share" &&
                        request.url.path == "/public" &&
                        browser.url?.let { Uri.parse(it).path == "/mobile" } == true) {
                        shareGarciloga() // Fixed public app URL, never the authenticated page.
                    }
                    return true
                }
                return routeNavigation(request.url)
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                // Invalidate pending responses from the document being replaced.
                invalidateChromeQuery()
                invalidateBackDecision()
                isMainFrameUnavailable = false
                errorPanel.visibility = View.GONE
                showProgress(5)
            }

            override fun onPageFinished(view: WebView, url: String) {
                hideProgress()
                if (!isMainFrameUnavailable) errorPanel.visibility = View.GONE
                revealBrowser()
                syncChromeWithPage(view, url)
                CookieManager.getInstance().flush()
                if (Uri.parse(url).path in listOf("/login", "/logout")) EngagementStore.clear(this@MainActivity)
                else if (isTrustedOrigin(Uri.parse(url)) && Uri.parse(url).path in listOf("/inicio", "/mobile", "/positions")) EngagementSync.run(this@MainActivity, bootstrap = true)
            }

            // Next.js cambia de pantalla sin recargar: aquí también se revisa el tema.
            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                // Next.js SPA route changes also invalidate old chrome samples.
                invalidateChromeQuery()
                invalidateBackDecision()
                if (isTrustedOrigin(Uri.parse(url)) && Uri.parse(url).path in listOf("/login", "/logout")) EngagementStore.clear(this@MainActivity)
                super.doUpdateVisitedHistory(view, url, isReload)
                syncChromeWithPage(view, url)
            }

            override fun onReceivedError(
                view: WebView, request: WebResourceRequest, error: WebResourceError
            ) {
                if (request.isForMainFrame) showConnectionProblem()
            }

            override fun onReceivedSslError(
                view: WebView, handler: SslErrorHandler, error: SslError
            ) {
                handler.cancel() // Nunca saltar certificados vencidos, inválidos o interceptados.
                showConnectionProblem()
            }
        }

        webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, value: Int) {
                if (value < 100 && !isMainFrameUnavailable) showProgress(value) else hideProgress()
                if (value >= 80) revealBrowser()
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    // Grant only temporary microphone capture from our authenticated toolkit.
                    val resource = request.resources.singleOrNull()
                    when {
                        resource == PermissionRequest.RESOURCE_AUDIO_CAPTURE &&
                            trustedAudioRequest(request) -> {
                            if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
                                PackageManager.PERMISSION_GRANTED) {
                                request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                            } else {
                                pendingAudioPermission?.deny()
                                pendingAudioPermission = request
                                requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), AUDIO_PERMISSION_REQUEST)
                            }
                        }
                        resource == PermissionRequest.RESOURCE_VIDEO_CAPTURE &&
                            trustedCameraRequest(request) -> {
                            if (checkSelfPermission(Manifest.permission.CAMERA) ==
                                PackageManager.PERMISSION_GRANTED) {
                                request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                            } else {
                                pendingCameraPermission?.deny()
                                pendingCameraPermission = request
                                requestPermissions(arrayOf(Manifest.permission.CAMERA), CAMERA_PERMISSION_REQUEST)
                            }
                        }
                        else -> request.deny()
                    }
                }
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                runOnUiThread {
                    if (pendingAudioPermission === request) pendingAudioPermission = null
                    if (pendingCameraPermission === request) pendingCameraPermission = null
                }
            }

            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileResult?.onReceiveValue(null)
                fileResult = callback
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    val types = params.acceptTypes
                        .flatMap { it.split(',') }
                        .map { it.trim() }
                        .filter { it.contains('/') && !it.contains(';') }
                        .distinct()
                    if (types.isNotEmpty()) {
                        putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
                    }
                    putExtra(
                        Intent.EXTRA_ALLOW_MULTIPLE,
                        params.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    )
                }
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, FILE_PICKER_REQUEST)
                    true
                } catch (_: ActivityNotFoundException) {
                    fileResult?.onReceiveValue(null)
                    fileResult = null
                    toast(R.string.file_not_supported)
                    true
                }
            }

            override fun onCreateWindow(
                view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message
            ): Boolean {
                if (!isUserGesture) return false
                // Los target=_blank nunca abren una segunda sesión web sin supervisión.
                val popup = WebView(this@MainActivity)
                popup.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        view: WebView, request: WebResourceRequest
                    ): Boolean {
                        if (request.isForMainFrame) {
                            val uri = request.url
                            if (isTrustedOrigin(uri)) browser.loadUrl(uri.toString())
                            else routeNavigation(uri)
                            view.post { view.destroy() }
                        }
                        return true
                    }
                }
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }
        }

        setDownloadListener(DownloadListener { url, userAgent, disposition, mimeType, _ ->
            downloadFile(url, userAgent, disposition, mimeType)
        })
    }

    private fun trustedAudioRequest(request: PermissionRequest): Boolean =
        request.resources.size == 1 &&
            request.resources[0] == PermissionRequest.RESOURCE_AUDIO_CAPTURE &&
            isTrustedMobileCaptureOrigin(request)

    private fun trustedCameraRequest(request: PermissionRequest): Boolean =
        request.resources.size == 1 &&
            request.resources[0] == PermissionRequest.RESOURCE_VIDEO_CAPTURE &&
            isTrustedMobileCaptureOrigin(request)

    private fun isTrustedMobileCaptureOrigin(request: PermissionRequest): Boolean {
        val origin = request.origin
        if (origin.scheme != "https" || origin.host != homeUri.host ||
            origin.port != homeUri.port) return false
        val visible = browser.url?.let { Uri.parse(it) } ?: return false
        return isTrustedOrigin(visible) && visible.path == "/mobile"
    }

    private fun requestStudyReminder(at: Long) {
        val delta=at-System.currentTimeMillis()
        if (delta < 60_000L || delta > 30L*24*60*60*1000) {
            Toast.makeText(this,"Elige un momento entre 1 minuto y 30 días.",Toast.LENGTH_LONG).show()
            return
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED) {
            pendingReminderAt=at
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),NOTIFICATION_PERMISSION_REQUEST)
        } else {
            scheduleReminder(at)
        }
    }

    private fun scheduleReminder(at: Long) {
        val accepted=try { StudyReminderScheduler.schedule(this,at) }
            catch (_: SecurityException) { false }
        Toast.makeText(this,if (accepted)
            "Recordatorio local programado en este dispositivo."
            else "No fue posible programar el recordatorio.",Toast.LENGTH_LONG).show()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == CAMERA_PERMISSION_REQUEST) {
            val request = pendingCameraPermission ?: return
            pendingCameraPermission = null
            if (permissions.contains(Manifest.permission.CAMERA) &&
                grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED &&
                trustedCameraRequest(request)) {
                request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
            } else {
                request.deny()
            }
            return
        }
        if (requestCode == PUSH_PERMISSION_REQUEST) {
            if (permissions.contains(Manifest.permission.POST_NOTIFICATIONS) &&
                grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                requestPushToken()
            } else {
                dispatchNative(JSONObject().put("type", "push-error").put("reason", "PERMISSION_DENIED"))
            }
            return
        }
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST) {
            val at=pendingReminderAt
            pendingReminderAt=null
            if (at != null && permissions.contains(Manifest.permission.POST_NOTIFICATIONS) &&
                grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                scheduleReminder(at)
            }
            return
        }
        if (requestCode != AUDIO_PERMISSION_REQUEST) return
        val request = pendingAudioPermission ?: return
        pendingAudioPermission = null
        if (permissions.contains(Manifest.permission.RECORD_AUDIO) &&
            grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED &&
            trustedAudioRequest(request)) {
            request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
        } else {
            request.deny()
        }
    }

    private fun showProgress(value: Int) {
        progress.animate().cancel()
        progress.alpha = 1f
        progress.visibility = View.VISIBLE
        progress.setProgress(value, true)
    }

    private fun hideProgress() {
        if (progress.visibility != View.VISIBLE) return
        progress.animate().alpha(0f).setDuration(180)
            .withEndAction { progress.visibility = View.GONE }.start()
    }

    /**
     * Android 12+: mientras no se dibuje el primer cuadro, el sistema conserva el logo de
     * arranque. Lo libera revealBrowser: contenido listo, error de conexión o límite de 2.5 s.
     */
    private fun holdSplash() {
        splashHeld = true
        root.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                if (!firstPageShown) return false
                root.viewTreeObserver.removeOnPreDrawListener(this)
                return true
            }
        })
    }

    private fun revealBrowser() {
        if (firstPageShown) return
        firstPageShown = true
        if (splashHeld) {
            // El propio logo se desvanece sobre la página: un segundo fundido la dejaría vacía.
            browser.alpha = 1f
            root.invalidate()
            return
        }
        browser.animate().alpha(1f).setDuration(220).start()
    }

    /**
     * Android 15+: la franja inferior toma el tema que la página muestra de verdad (la
     * persona puede elegir claro u oscuro en Ajustes sin importar el del teléfono).
     * Lectura de un solo atributo de presentación desde el origen propio; no es un puente
     * JavaScript ni permite que la página llame a código Android.
     */
    private fun invalidateChromeQuery() {
        chromeQueryToken += 1
    }

    private fun syncChromeWithPage(view: WebView, url: String) {
        if (Build.VERSION.SDK_INT < 35 || !chromePollingActive || isFinishing || isDestroyed ||
            !::browser.isInitialized || view !== browser || !isTrustedOrigin(Uri.parse(url))) return
        val token = ++chromeQueryToken
        val chromeQuery = "(document.documentElement.getAttribute('data-appearance') || '')" +
            " + '|' + (document.querySelector('.vivo-sidebar') ? 'private' : 'public')"
        view.evaluateJavascript(chromeQuery) { value ->
            // Older WebView callbacks can race with SPA navigation, pause or theme changes.
            if (token != chromeQueryToken || !chromePollingActive || isFinishing || isDestroyed ||
                !::browser.isInitialized || browser !== view || browser.url != url) return@evaluateJavascript
            val fields = value?.trim('"')?.split('|').orEmpty()
            val dark = when (fields.firstOrNull()) {
                "dark" -> true
                "light" -> false
                else -> systemNight
            }
            applyPageTheme(dark, onDarkHeader = fields.getOrNull(1) == "private")
        }
    }

    private fun applyPageTheme(dark: Boolean, onDarkHeader: Boolean = false) {
        if (Build.VERSION.SDK_INT < 35) return
        bottomScrim?.setBackgroundColor(
            if (webViewSupportsSafeArea) Color.TRANSPARENT
            else if (dark) palette.surfaceNight else palette.surfaceDay
        )
        val statusIcons = if (!dark && !onDarkHeader)
            WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS else 0
        val navigationIcons = if (!dark)
            WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS else 0
        window.insetsController?.setSystemBarsAppearance(
            statusIcons or navigationIcons,
            WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        )
    }

    /** Solo el origen HTTPS exacto puede navegar dentro de esta WebView. */
    private fun isTrustedOrigin(uri: Uri): Boolean =
        uri.scheme.equals("https", ignoreCase = true) &&
        uri.host.equals(homeUri.host, ignoreCase = true) &&
        (uri.port == -1 || uri.port == 443) &&
        !uri.encodedAuthority.orEmpty().contains('@')

    private fun routeNavigation(uri: Uri): Boolean {
        // Acción nativa de bajo riesgo, sólo desde la URL HTTPS del propio sitio.
        if (isTrustedOrigin(uri) && uri.path == "/dashboard" &&
            uri.getQueryParameter("garciloga_native_action") == "share") {
            shareGarciloga()
            return true
        }
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return true
        if (scheme == "about" && uri.toString() == "about:blank") return false
        if (isTrustedOrigin(uri)) return false
        if (scheme in setOf("https", "mailto", "tel", "sms")) {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, uri).apply {
                    addCategory(Intent.CATEGORY_BROWSABLE)
                })
                toast(R.string.opening_external)
            } catch (_: ActivityNotFoundException) {
                toast(R.string.cannot_open_link)
            } catch (_: SecurityException) {
                toast(R.string.blocked_insecure)
            }
        } else {
            toast(if (scheme == "http") R.string.blocked_http else R.string.blocked_insecure)
        }
        return true
    }

    private fun onMobilePage(): Boolean =
        browser.url?.let { Uri.parse(it).let { u -> isTrustedOrigin(u) && u.path == "/mobile" } } == true

    /** Native → web answers, delivered only to the trusted origin as a CustomEvent with fixed fields. */
    private fun dispatchNative(detail: JSONObject) {
        if (!onMobilePage()) return
        browser.evaluateJavascript(
            "window.dispatchEvent(new CustomEvent('garciloga-native',{detail:" + detail.toString() + "}))", null)
    }

    /** PR #220 · M2: asks for notification permission (Android 13+) and then for the FCM token. */
    private fun requestPushToken() {
        if (!GarcilogaPush.configured()) {
            dispatchNative(JSONObject().put("type", "push-error").put("reason", "NOT_CONFIGURED"))
            return
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PUSH_PERMISSION_REQUEST)
            return
        }
        GarcilogaPush.requestToken(this) { token ->
            runOnUiThread {
                if (token != null) {
                    EngagementPreferences.prefs(this).edit().putBoolean("enabled", true).apply()
                    EngagementPreferences.reschedule(this)
                }
                dispatchNative(if (token == null) JSONObject().put("type", "push-error").put("reason", "UNAVAILABLE")
                    else JSONObject().put("type", "push-token").put("platform", "android")
                        .put("installationId", GarcilogaPush.installationId(this)).put("token", token))
            }
        }
    }

    /** Route carried by our own push notification; API paths are never opened from an intent. */
    private fun hrefUrl(source: Intent?): String? {
        val raw = source?.getStringExtra(EXTRA_HREF) ?: return null
        val href = GarcilogaMessagingService.safeHref(raw)
        return if (href.startsWith("/api/")) null else homeUrl.trimEnd('/') + href
    }

    private fun shareGarciloga() {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, getString(R.string.share_app_message, homeUrl))
        }
        try {
            startActivity(Intent.createChooser(intent, getString(R.string.share_app_title)))
        } catch (_: ActivityNotFoundException) {
            toast(R.string.cannot_open_link)
        }
    }

    private fun downloadFile(
        url: String, userAgent: String, disposition: String?, mimeType: String?
    ) {
        val uri = Uri.parse(url)
        if (!isTrustedOrigin(uri)) {
            if (uri.scheme == "https") routeNavigation(uri)
            else toast(R.string.download_unavailable) // blob:, data: no están soportados.
            return
        }
        val proposed = URLUtil.guessFileName(url, disposition, mimeType)
        val filename = proposed.substringAfterLast('/').substringAfterLast('\\')
            .replace(Regex("[^\\p{L}\\p{N}._ -]"), "_")
            .trim('.').take(110).ifBlank { "garciloga-archivo" }
        try {
            val request = DownloadManager.Request(uri).apply {
                setTitle(filename)
                setMimeType(mimeType ?: "application/octet-stream")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                addRequestHeader("User-Agent", userAgent)
                CookieManager.getInstance().getCookie(url)?.let { cookie ->
                    addRequestHeader("Cookie", cookie)
                }
                if (Build.VERSION.SDK_INT >= 29) {
                    @Suppress("DEPRECATION")
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                } else {
                    setDestinationInExternalFilesDir(
                        this@MainActivity, Environment.DIRECTORY_DOWNLOADS, filename
                    )
                }
            }
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            manager.enqueue(request)
            toast(R.string.download_started)
        } catch (_: Exception) {
            toast(R.string.download_unavailable)
        }
    }

    private fun buildOfflinePanel(): LinearLayout {
        val surface = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            visibility = View.GONE
            setPadding(dp(28), dp(24), dp(28), dp(24))
            background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(
                palette.canvas, palette.canvasEnd
            ))
        }
        val mark = ImageView(this).apply {
            setImageResource(R.drawable.splash_icon)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(getColor(R.color.garciloga_brand_ground))
            }
            setPadding(dp(16), dp(16), dp(16), dp(16))
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        val header = TextView(this).apply {
            text = getString(R.string.offline_title)
            textSize = 23f
            setTextColor(palette.text)
            setTypeface(Typeface.DEFAULT, Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(0, dp(20), 0, 0)
        }
        val message = TextView(this).apply {
            text = getString(R.string.offline_message)
            textSize = 16f
            setTextColor(palette.muted)
            setLineSpacing(0f, 1.25f)
            gravity = Gravity.CENTER
            setPadding(0, dp(12), 0, dp(24))
        }
        val retry = Button(this).apply {
            text = getString(R.string.retry)
            isAllCaps = false
            textSize = 16f
            setTypeface(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(palette.onAction)
            minimumHeight = dp(48)
            minHeight = dp(48)
            setPadding(dp(28), 0, dp(28), 0)
            stateListAnimator = null
            // Píldora con onda al tocar, como los botones de la web.
            val pill = GradientDrawable().apply {
                cornerRadius = dp(24).toFloat()
                setColor(palette.action)
            }
            val mask = GradientDrawable().apply {
                cornerRadius = dp(24).toFloat()
                setColor(Color.WHITE)
            }
            background = RippleDrawable(
                ColorStateList.valueOf(Color.argb(60, 255, 255, 255)), pill, mask
            )
            setOnClickListener {
                errorPanel.visibility = View.GONE
                isMainFrameUnavailable = false
                browser.loadUrl(homeUrl)
            }
            contentDescription = getString(R.string.retry)
        }
        surface.addView(mark, LinearLayout.LayoutParams(dp(88), dp(88)))
        surface.addView(header, LinearLayout.LayoutParams(-1, -2))
        surface.addView(message, LinearLayout.LayoutParams(-1, -2))
        surface.addView(retry, LinearLayout.LayoutParams(-2, -2))
        val offlineStudy = Button(this).apply {
            text = getString(R.string.mobile_offline_button)
            isAllCaps = false
            minimumHeight = dp(48)
            setTextColor(palette.action)
            setOnClickListener { showOfflineMicrolearning() }
        }
        surface.addView(offlineStudy, LinearLayout.LayoutParams(-2, -2))
        surface.addView(Button(this).apply {
            text = getString(R.string.eng_title)
            setOnClickListener { startActivity(Intent(this@MainActivity, EngagementActivity::class.java)) }
        }, LinearLayout.LayoutParams(-2, -2))
        return surface
    }

    private fun showOfflineMicrolearning() {
        // Prepackaged public examples only; nothing is cached from a signed-in session.
        val titles = arrayOf(
            getString(R.string.mobile_offline_case1_title),
            getString(R.string.mobile_offline_case2_title),
            getString(R.string.mobile_offline_case3_title)
        )
        val content = arrayOf(
            getString(R.string.mobile_offline_case1),
            getString(R.string.mobile_offline_case2),
            getString(R.string.mobile_offline_case3)
        )
        AlertDialog.Builder(this)
            .setTitle(R.string.mobile_offline_title)
            .setItems(titles) { _, index ->
                AlertDialog.Builder(this)
                    .setTitle(titles[index])
                    .setMessage(content[index])
                    .setPositiveButton(android.R.string.ok, null)
                    .show()
            }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun showConnectionProblem() {
        isMainFrameUnavailable = true
        progress.animate().cancel()
        progress.visibility = View.GONE
        revealBrowser()
        if (errorPanel.visibility != View.VISIBLE) {
            errorPanel.alpha = 0f
            errorPanel.visibility = View.VISIBLE
            errorPanel.animate().alpha(1f).setDuration(200).start()
        }
    }

    /** The two fixed launcher destinations never accept URLs from external intents. */
    private fun shortcutUrl(source: Intent?): String? = when (source?.getStringExtra("destination")) {
        "dashboard" -> homeUrl + "inicio"
        "help" -> homeUrl + "help/tickets"
        else -> null
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        hrefUrl(intent)?.let { browser.loadUrl(it); return }
        val destination = shortcutUrl(intent) ?: return
        AlertDialog.Builder(this)
            .setMessage(R.string.shortcut_confirm)
            .setPositiveButton(R.string.shortcut_open) { _, _ -> browser.loadUrl(destination) }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    /**
     * Android's system Back should dismiss the mobile navigation disclosure
     * before changing WebView history. This is Android -> trusted WebView only:
     * no JavaScript bridge and no changes to role-based navigation permissions.
     */
    /** Invalidates callbacks from pages that have navigated or gone away. UI thread only. */
    private fun invalidateBackDecision() {
        backDecisionToken += 1
        backDecisionPending = false
        backDecisionTimeout?.let { chromeHandler.removeCallbacks(it) }
        backDecisionTimeout = null
    }

    private fun navigateBack() {
        // A queued system Back callback can arrive while Activity/WebView is
        // being destroyed. Do not query an already-disposed WebView.
        if (isFinishing || isDestroyed) return
        if (!::browser.isInitialized) {
            finish()
            return
        }
        if (backDecisionPending) return
        val currentUrl = browser.url
        if (currentUrl != null && isTrustedOrigin(Uri.parse(currentUrl))) {
            backDecisionPending = true
            val token = ++backDecisionToken
            // A stalled WebView callback must not disable Android Back indefinitely.
            val timeout = Runnable {
                if (token == backDecisionToken) invalidateBackDecision()
            }
            backDecisionTimeout = timeout
            chromeHandler.postDelayed(timeout, 1500L)
            val closeMenu = "(function() {" +
                "if (window.innerWidth > 900) return false;" +
                "var menu = document.querySelector('details.vivo-mobile-navigation[open]');" +
                // SSR keeps details open for desktop; mobile CSS hides it until hydration.
                "if (!menu || menu.dataset.navigationReady !== 'true') return false;" +
                "menu.open = false;" +
                "var trigger = menu.querySelector('summary');" +
                // Legacy WebViews may reject FocusOptions; closing the menu must still return true.
                "if (trigger) {try {trigger.focus({preventScroll:true});}" +
                "catch (_) {try {trigger.focus();} catch (_) {}}}" +
                "return true;" +
                "})()"
            browser.evaluateJavascript(closeMenu) { result ->
                // Ignore responses from earlier documents or expired requests.
                if (token != backDecisionToken) return@evaluateJavascript
                backDecisionTimeout?.let { chromeHandler.removeCallbacks(it) }
                backDecisionTimeout = null
                backDecisionPending = false
                if (isFinishing || isDestroyed) return@evaluateJavascript
                if (result?.trim() == "true") return@evaluateJavascript
                // Ignore an outdated callback if the user navigated while JS evaluated.
                if (browser.url != currentUrl) return@evaluateJavascript
                if (browser.canGoBack()) browser.goBack() else finish()
            }
            return
        }
        if (browser.canGoBack()) browser.goBack() else finish()
    }

    @Deprecated("Usado para Android 12 e inferiores; en 13+ se usa OnBackInvokedCallback")
    override fun onBackPressed() {
        navigateBack()
    }

    @Deprecated("Compatibilidad con Storage Access Framework sin dependencias AndroidX")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != FILE_PICKER_REQUEST) return
        val callback = fileResult ?: return
        fileResult = null
        if (resultCode != RESULT_OK) {
            callback.onReceiveValue(null)
            return
        }
        val selected = linkedSetOf<Uri>()
        data?.data?.let { if (it.scheme == "content") selected.add(it) }
        val clip: ClipData? = data?.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) {
                val itemUri = clip.getItemAt(i).uri
                if (itemUri != null && itemUri.scheme == "content") selected.add(itemUri)
            }
        }
        callback.onReceiveValue(if (selected.isEmpty()) null else selected.toTypedArray())
    }

    override fun onSaveInstanceState(outState: Bundle) {
        browser.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onPause() {
        chromePollingActive = false
        invalidateChromeQuery()
        chromeHandler.removeCallbacks(chromeSync)
        engagementNetwork?.let { getSystemService(android.net.ConnectivityManager::class.java).unregisterNetworkCallback(it) }
        engagementNetwork = null
        browser.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        browser.onResume()
        chromePollingActive = true
        EngagementSync.run(this)
        EngagementPreferences.reschedule(this)
        if (engagementNetwork == null) {
            val callback = object : android.net.ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: android.net.Network) { runOnUiThread { if (!isFinishing) EngagementSync.run(this@MainActivity) } }
            }
            getSystemService(android.net.ConnectivityManager::class.java).registerDefaultNetworkCallback(callback)
            engagementNetwork = callback
        }
        if (::biometricGate.isInitialized) biometricGate.onResume()
        if (Build.VERSION.SDK_INT >= 35) {
            chromeHandler.removeCallbacks(chromeSync)
            chromeHandler.post(chromeSync)
        }
    }

    override fun onStop() {
        if (::biometricGate.isInitialized) biometricGate.onStop()
        super.onStop()
    }

    /** Re-theme offline controls without interrupting the underlying WebView session. */
    private fun refreshOfflinePanelTheme() {
        if (!::root.isInitialized || !::errorPanel.isInitialized) return
        val previous = errorPanel
        val index = root.indexOfChild(previous)
        if (index < 0) return
        val visibility = previous.visibility
        val alpha = previous.alpha
        val hadFocus = previous.hasFocus()
        val layout = previous.layoutParams
        previous.animate().cancel()
        val replacement = buildOfflinePanel()
        replacement.visibility = visibility
        replacement.alpha = alpha
        root.removeView(previous)
        root.addView(replacement, index, layout)
        errorPanel = replacement
        // Screen-reader/keyboard focus must not be stranded on a removed view.
        if (hadFocus) replacement.getChildAt(3)?.requestFocus()
        root.requestApplyInsets()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Orientation changes also require recalculating the Android 15+ insets.
        if (::root.isInitialized) root.requestApplyInsets()
        val newNight = (newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        if (newNight == systemNight) return
        invalidateChromeQuery()
        systemNight = newNight
        palette = readNativePalette()
        refreshOfflinePanelTheme()
        // Update the native shell without destroying WebView, its route or session.
        if (::root.isInitialized) root.background =
            GradientDrawable(GradientDrawable.Orientation.TL_BR,
                intArrayOf(palette.canvas, palette.canvasEnd))
        if (::browser.isInitialized) browser.setBackgroundColor(palette.canvas)
        if (::progress.isInitialized) progress.progressTintList =
            ColorStateList.valueOf(palette.action)
        if (Build.VERSION.SDK_INT < 35) {
            @Suppress("DEPRECATION")
            window.statusBarColor = palette.ink
            @Suppress("DEPRECATION")
            window.navigationBarColor = palette.ink
        } else {
            topScrim?.setBackgroundColor(if (webViewSupportsSafeArea) Color.TRANSPARENT else palette.ink)
            val url = if (::browser.isInitialized) browser.url else null
            if (url != null && isTrustedOrigin(Uri.parse(url)))
                syncChromeWithPage(browser, url)
            else applyPageTheme(systemNight)
        }
    }

    override fun onDestroy() {
        chromePollingActive = false
        invalidateChromeQuery()
        invalidateBackDecision()
        pendingAudioPermission?.deny()
        pendingAudioPermission = null
        pendingCameraPermission?.deny()
        pendingCameraPermission = null
        pendingReminderAt = null
        chromeHandler.removeCallbacks(chromeSync)
        if (::biometricGate.isInitialized) biometricGate.onDestroy()
        if (::nativeTools.isInitialized) nativeTools.destroy()
        fileResult?.onReceiveValue(null)
        fileResult = null
        if (Build.VERSION.SDK_INT >= 33) {
            systemBack?.let { onBackInvokedDispatcher.unregisterOnBackInvokedCallback(it) }
        }
        root.removeView(browser)
        browser.stopLoading()
        browser.webChromeClient = null
        browser.webViewClient = WebViewClient()
        browser.destroy()
        super.onDestroy()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
    private fun toast(resource: Int) = Toast.makeText(this, resource, Toast.LENGTH_SHORT).show()
}
