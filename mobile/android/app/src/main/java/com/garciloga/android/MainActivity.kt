package com.garciloga.android

import android.app.Activity
import android.animation.ValueAnimator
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
import android.os.Environment
import android.os.Message
import android.os.PowerManager
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.SslErrorHandler
import android.net.http.SslError
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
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
    private var systemBack: OnBackInvokedCallback? = null
    private var topScrim: View? = null
    private var bottomScrim: View? = null
    private var firstPageShown = false
    private var systemNight = false
    private var webViewMajorVersion = 0
    private var webViewSupportsSafeArea = false
    private lateinit var palette: Palette
    private lateinit var nativeTools: NativeTools
    private lateinit var nativeToolbar: View
    private lateinit var launchPanel: LinearLayout
    private var pageLoading = true
    private var rendererGone = false
    private val toolbarHeight: Int get() = dp(48)

    /** Colores resueltos una vez al crear la pantalla (claro u oscuro según el sistema). */
    private class Palette(
        val ink: Int, val canvas: Int, val canvasEnd: Int, val text: Int, val muted: Int,
        val action: Int, val onAction: Int, val coral: Int,
        val surfaceDay: Int, val surfaceNight: Int
    )

    companion object {
        private const val FILE_PICKER_REQUEST = 4102
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        // El tema (values / values-night) ya siguió al sistema; aquí se leen sus colores una
        // sola vez. Un cambio claro/oscuro con la app abierta NO recrea la pantalla (se
        // perdería una evaluación en curso): la app lo adopta en su siguiente apertura.
        systemNight = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        palette = Palette(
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
        root.addView(browser, FrameLayout.LayoutParams(-1, -1).apply { topMargin = toolbarHeight })

        launchPanel = buildLaunchPanel()
        root.addView(launchPanel, FrameLayout.LayoutParams(-1, -1).apply { topMargin = toolbarHeight })
        nativeTools = NativeTools(this, browser, { shareGarciloga() },
            { browser.url?.let { isTrustedOrigin(Uri.parse(it)) } == true },
            { pageLoading || isMainFrameUnavailable })
        nativeToolbar = nativeTools.toolbar()
        root.addView(nativeToolbar, FrameLayout.LayoutParams(-1, toolbarHeight, Gravity.TOP))

        progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            // Coral sobre pizarrón o papel: el mismo acento que marca el avance en la web.
            progressTintList = ColorStateList.valueOf(palette.coral)
            progressBackgroundTintList = ColorStateList.valueOf(Color.TRANSPARENT)
            visibility = View.GONE
            contentDescription = getString(R.string.app_name)
        }
        root.addView(progress, FrameLayout.LayoutParams(-1, dp(3), Gravity.TOP).apply { topMargin = toolbarHeight })

        errorPanel = buildOfflinePanel()
        root.addView(errorPanel, FrameLayout.LayoutParams(-1, -1).apply { topMargin = toolbarHeight })
        setContentView(root)

        // M136+ supports CSS safe area only on fullscreen WebViews. Because this
        // WebView sits beneath a native toolbar, safe areas work on every build
        // only from M144 onward. M139+ handles keyboard via visual viewport.
        webViewMajorVersion = WebView.getCurrentWebViewPackage()?.versionName
            ?.substringBefore('.')?.toIntOrNull() ?: 0
        webViewSupportsSafeArea = webViewMajorVersion >= 144

        // Android 15 y superior fuerza interfaz edge-to-edge.
        if (Build.VERSION.SDK_INT >= 35) {
            window.setDecorFitsSystemWindows(false)
            // Franja superior en verde pizarrón (iconos claros), igual que la cabecera de la web;
            // franja inferior del color de la barra de pestañas de la página visible.
            val top = View(this).apply { setBackgroundColor(palette.ink) }
            val bottom = View(this)
            root.addView(top, FrameLayout.LayoutParams(-1, 0, Gravity.TOP))
            root.addView(bottom, FrameLayout.LayoutParams(-1, 0, Gravity.BOTTOM))
            topScrim = top
            bottomScrim = bottom
            applyPageTheme(systemNight)
            root.setOnApplyWindowInsetsListener { _, insets ->
                val bars = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                )
                // Con edge-to-edge el sistema ya no encoge la ventana: sin sumar el teclado,
                // los campos de texto quedaban tapados al escribir.
                val keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom
                // The native 48dp toolbar remains beneath the status bar. On capable
                // WebViews CSS handles the bottom/side safe areas, so do not reserve
                // them again with layout margins.
                val webSide = if (webViewSupportsSafeArea) 0 else bars.left
                val webRight = if (webViewSupportsSafeArea) 0 else bars.right
                val webBottom = when {
                    webViewMajorVersion < 139 -> maxOf(bars.bottom, keyboard)
                    !webViewSupportsSafeArea -> bars.bottom // M139–143: IME automatic; safe area not supported below toolbar.
                    else -> 0 // M144+: CSS handles system bars and visual viewport handles IME.
                }
                (browser.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(webSide, bars.top + toolbarHeight, webRight, webBottom)
                }.also { browser.layoutParams = it }
                // Unlike the browser, the native offline panel does not read CSS insets.
                (errorPanel.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, bars.top + toolbarHeight, bars.right, maxOf(bars.bottom, keyboard))
                }.also { errorPanel.layoutParams = it }
                (progress.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, bars.top + toolbarHeight, bars.right, 0)
                }.also { progress.layoutParams = it }
                (nativeToolbar.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, bars.top, bars.right, 0)
                }.also { nativeToolbar.layoutParams = it }
                (launchPanel.layoutParams as FrameLayout.LayoutParams).apply {
                    setMargins(bars.left, bars.top + toolbarHeight, bars.right, maxOf(bars.bottom, keyboard))
                }.also { launchPanel.layoutParams = it }
                top.layoutParams = top.layoutParams.apply { height = bars.top }
                bottom.layoutParams = bottom.layoutParams.apply { height = bars.bottom }
                insets
            }
            root.requestApplyInsets()
        }

        // Android 12+: el logo de arranque se desvanece hacia la app en vez de cortarse.
        if (Build.VERSION.SDK_INT >= 31) {
            splashScreen.setOnExitAnimationListener { splash ->
                if (motionEnabled()) {
                    splash.animate().alpha(0f).setDuration(180)
                        .withEndAction { splash.remove() }.start()
                } else splash.remove()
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
            // Primera carga: la web aparece con un fundido cuando ya tiene contenido,
            // sin el destello en blanco. Si algo tarda, se muestra igual tras 2.5 s.
            browser.alpha = 0f
            browser.postDelayed({ revealBrowser() }, 2500)
            browser.loadUrl(shortcutUrl(intent))
        } else {
            firstPageShown = true
            launchPanel.visibility = View.GONE
            pageLoading = false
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
            userAgentString = userAgentString + " GarcilogaAndroid/" + BuildConfig.VERSION_NAME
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
                return routeNavigation(request.url)
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                pageLoading = true
                isMainFrameUnavailable = false
                errorPanel.visibility = View.GONE
                showProgress(5)
            }

            override fun onPageFinished(view: WebView, url: String) {
                pageLoading = false
                hideProgress()
                if (!isMainFrameUnavailable) errorPanel.visibility = View.GONE
                revealBrowser()
                syncChromeWithPage(view, url)
                CookieManager.getInstance().flush()
            }

            override fun onPageCommitVisible(view: WebView, url: String) {
                if (isTrustedOrigin(Uri.parse(url))) revealBrowser()
            }

            // Next.js cambia de pantalla sin recargar: aquí también se revisa el tema.
            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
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

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // A reclaimed/crashed renderer must never bring down the whole Android shell.
                rendererGone = true
                nativeTools.destroy()
                root.removeView(view)
                view.destroy()
                showConnectionProblem()
                return true
            }
        }

        webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, value: Int) {
                if (value < 100 && !isMainFrameUnavailable) showProgress(value) else hideProgress()
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                // Cámara/micrófono no están integrados en esta primera versión.
                request.deny()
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

    private fun showProgress(value: Int) {
        progress.animate().cancel()
        progress.alpha = 1f
        progress.visibility = View.VISIBLE
        progress.setProgress(value, motionEnabled())
    }

    private fun hideProgress() {
        if (progress.visibility != View.VISIBLE) return
        if (!motionEnabled()) { progress.visibility = View.GONE; return }
        progress.animate().alpha(0f).setDuration(180)
            .withEndAction { progress.visibility = View.GONE }.start()
    }

    private fun revealBrowser() {
        if (firstPageShown) return
        firstPageShown = true
        if (motionEnabled()) {
            browser.animate().alpha(1f).setDuration(180).start()
            launchPanel.animate().alpha(0f).setDuration(180)
                .withEndAction { launchPanel.visibility = View.GONE }.start()
        } else {
            browser.alpha = 1f
            launchPanel.visibility = View.GONE
        }
    }

    /**
     * Android 15+: la franja inferior toma el tema que la página muestra de verdad (la
     * persona puede elegir claro u oscuro en Ajustes sin importar el del teléfono).
     * Lectura de un solo atributo de presentación desde el origen propio; no es un puente
     * JavaScript ni permite que la página llame a código Android.
     */
    private fun syncChromeWithPage(view: WebView, url: String) {
        if (!isTrustedOrigin(Uri.parse(url))) return
        view.evaluateJavascript("document.documentElement.getAttribute('data-appearance')") { value ->
            applyPageTheme(
                when (value?.trim('"')) {
                    "dark" -> true
                    "light" -> false
                    else -> systemNight
                }
            )
        }
    }

    private fun applyPageTheme(dark: Boolean) {
        if (Build.VERSION.SDK_INT < 35) {
            @Suppress("DEPRECATION")
            window.navigationBarColor = if (dark) palette.surfaceNight else palette.surfaceDay
        }
        // Let M144+ WebView paint beneath the navigation bar; older WebViews
        // retain an opaque scrim and conservative physical margins.
        bottomScrim?.setBackgroundColor(
            if (webViewSupportsSafeArea) Color.TRANSPARENT
            else if (dark) palette.surfaceNight else palette.surfaceDay
        )
        if (Build.VERSION.SDK_INT >= 30) window.insetsController?.setSystemBarsAppearance(
            if (dark) 0 else WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
            WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
        )
        else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        }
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
                setColor(palette.ink)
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
                performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY)
                errorPanel.visibility = View.GONE
                isMainFrameUnavailable = false
                if (rendererGone) recreate() else browser.loadUrl(homeUrl)
            }
            contentDescription = getString(R.string.retry)
        }
        surface.addView(mark, LinearLayout.LayoutParams(dp(88), dp(88)))
        surface.addView(header, LinearLayout.LayoutParams(-1, -2))
        surface.addView(message, LinearLayout.LayoutParams(-1, -2))
        surface.addView(retry, LinearLayout.LayoutParams(-2, -2))
        return surface
    }

    private fun showConnectionProblem() {
        pageLoading = false
        isMainFrameUnavailable = true
        progress.animate().cancel()
        progress.visibility = View.GONE
        revealBrowser()
        if (errorPanel.visibility != View.VISIBLE) {
            errorPanel.alpha = 0f
            errorPanel.visibility = View.VISIBLE
            if (motionEnabled()) errorPanel.animate().alpha(1f).setDuration(180).start()
            else errorPanel.alpha = 1f
        }
    }

    private fun navigateBack() {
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
        browser.onPause()
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        browser.onResume()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Mantener WebView viva para no perder las actividades ni la sesión.
    }

    override fun onDestroy() {
        nativeTools.destroy()
        fileResult?.onReceiveValue(null)
        fileResult = null
        if (Build.VERSION.SDK_INT >= 33) {
            systemBack?.let { onBackInvokedDispatcher.unregisterOnBackInvokedCallback(it) }
        }
        root.removeView(browser)
        if (!rendererGone) {
            browser.stopLoading()
            browser.webChromeClient = null
            browser.webViewClient = WebViewClient()
            browser.destroy()
        }
        super.onDestroy()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun motionEnabled(): Boolean = ValueAnimator.areAnimatorsEnabled() &&
        !(getSystemService(POWER_SERVICE) as PowerManager).isPowerSaveMode

    private fun buildLaunchPanel(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setPadding(dp(32), dp(24), dp(32), dp(24))
        setBackgroundColor(palette.ink)
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        addView(ImageView(this@MainActivity).apply {
            setImageResource(R.drawable.brand_wordmark)
            scaleType = ImageView.ScaleType.FIT_CENTER
        }, LinearLayout.LayoutParams(dp(240), dp(64)))
        addView(TextView(this@MainActivity).apply {
            text = getString(R.string.launch_tagline)
            setTextColor(0xFFBFD6CC.toInt())
            textSize = 14f
            gravity = Gravity.CENTER
            setPadding(0, dp(18), 0, 0)
        }, LinearLayout.LayoutParams(-1, -2))
    }

    /** Launcher shortcuts accept only fixed destinations, never arbitrary incoming URLs. */
    private fun shortcutUrl(source: Intent?): String = when (source?.getStringExtra("destination")) {
        "dashboard" -> homeUrl + "dashboard"
        "help" -> homeUrl + "help"
        else -> homeUrl
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.hasExtra("destination")) {
            // Avoid silently replacing unsaved work when a launcher shortcut is used.
            android.app.AlertDialog.Builder(this).setMessage(R.string.shortcut_confirm)
                .setPositiveButton(R.string.shortcut_open) { _, _ -> browser.loadUrl(shortcutUrl(intent)) }
                .setNegativeButton(android.R.string.cancel, null).show()
        }
    }
    private fun toast(resource: Int) = Toast.makeText(this, resource, Toast.LENGTH_SHORT).show()
}
