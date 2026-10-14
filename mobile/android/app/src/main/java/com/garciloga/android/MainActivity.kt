package com.garciloga.android

import android.app.Activity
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
    private lateinit var palette: Palette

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
        // Android puede agregar una capa de contraste opaca y blanquecina sobre
        // nuestra barra de gestos. El scrim propio garantiza el contraste visual.
        if (Build.VERSION.SDK_INT >= 29) {
            window.isNavigationBarContrastEnforced = false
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
            // Coral sobre pizarrón o papel: el mismo acento que marca el avance en la web.
            progressTintList = ColorStateList.valueOf(palette.coral)
            progressBackgroundTintList = ColorStateList.valueOf(Color.TRANSPARENT)
            visibility = View.GONE
            contentDescription = getString(R.string.app_name)
        }
        root.addView(progress, FrameLayout.LayoutParams(-1, dp(3), Gravity.TOP))

        errorPanel = buildOfflinePanel()
        root.addView(errorPanel, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)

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
            applyPageTheme(systemNight, hasBottomTabs = false)
            root.setOnApplyWindowInsetsListener { _, insets ->
                val bars = insets.getInsets(
                    WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()
                )
                // Con edge-to-edge el sistema ya no encoge la ventana: sin sumar el teclado,
                // los campos de texto quedaban tapados al escribir.
                val keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom
                val lower = maxOf(bars.bottom, keyboard)
                for (content in listOf<View>(browser, errorPanel)) {
                    (content.layoutParams as FrameLayout.LayoutParams).apply {
                        setMargins(bars.left, bars.top, bars.right, lower)
                    }.also { content.layoutParams = it }
                }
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
            // Primera carga: la web aparece con un fundido cuando ya tiene contenido,
            // sin el destello en blanco. Si algo tarda, se muestra igual tras 2.5 s.
            browser.alpha = 0f
            browser.postDelayed({ revealBrowser() }, 2500)
            browser.loadUrl(homeUrl)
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
            userAgentString = userAgentString + " GarcilogaAndroid/1.0.4"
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
        }

        webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, value: Int) {
                if (value < 100 && !isMainFrameUnavailable) showProgress(value) else hideProgress()
                if (value >= 80) revealBrowser()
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
        progress.setProgress(value, true)
    }

    private fun hideProgress() {
        if (progress.visibility != View.VISIBLE) return
        progress.animate().alpha(0f).setDuration(180)
            .withEndAction { progress.visibility = View.GONE }.start()
    }

    private fun revealBrowser() {
        if (firstPageShown) return
        firstPageShown = true
        browser.animate().alpha(1f).setDuration(220).start()
    }

    /**
     * Android 15+: igualar la zona de navegación al contenido visible.
     * - Páginas públicas: verde profundo, sin franja blanca.
     * - Cuenta autenticada con pestañas inferiores: mismo fondo de las pestañas.
     * Solo se lee estado de presentación del propio origen HTTPS.
     * No hay addJavascriptInterface ni permisos adicionales.
     */
    private fun syncChromeWithPage(view: WebView, url: String) {
        if (Build.VERSION.SDK_INT < 35 || !isTrustedOrigin(Uri.parse(url))) return
        val script = """
            (function() {
              var tabs = document.querySelector('.garciloga-mobile-tabs');
              var hasTabs = !!tabs && getComputedStyle(tabs).display !== 'none';
              return (document.documentElement.getAttribute('data-appearance') || 'system')
                + '|' + (hasTabs ? 'tabs' : 'public');
            })()
        """.trimIndent()
        view.evaluateJavascript(script) { value ->
            val flags = value?.trim('"')?.split('|') ?: return@evaluateJavascript
            val dark = when (flags.firstOrNull()) {
                "dark" -> true
                "light" -> false
                else -> systemNight
            }
            applyPageTheme(dark, hasBottomTabs = flags.getOrNull(1) == "tabs")
        }
    }

    private fun applyPageTheme(dark: Boolean, hasBottomTabs: Boolean) {
        if (Build.VERSION.SDK_INT < 35) return
        val navigationColor = when {
            !hasBottomTabs -> palette.ink
            dark -> palette.surfaceNight
            else -> palette.surfaceDay
        }
        bottomScrim?.setBackgroundColor(navigationColor)
        // El indicador de gestos se ilumina sobre la marca oscura, y permanece
        // oscuro sobre las pestañas claras del alumno. Los iconos de estado
        // siempre son claros porque su fondo es el verde de la cabecera.
        window.insetsController?.setSystemBarsAppearance(
            if (hasBottomTabs && !dark)
                WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            else 0,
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
        return surface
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

    private var backActionPending = false

    /**
     * Atrás cierra primero un menú expandido, como en una app Android.
     * Evita abandonar por accidente una lección al cerrar el menú móvil.
     * El resultado JS es solo un booleano de interfaz: no autoriza operaciones.
     */
    private fun navigateBack() {
        if (backActionPending) return
        val url = browser.url
        if (url == null || !isTrustedOrigin(Uri.parse(url))) {
            navigateInHistory()
            return
        }
        backActionPending = true
        val script = """
            (function() {
              var publicMenu = document.querySelector('.public-mobile-menu[open]');
              var appMenu = matchMedia('(max-width:900px)').matches
                ? document.querySelector('.vivo-mobile-navigation[open]') : null;
              var menu = publicMenu || appMenu;
              if (!menu) return false;
              menu.open = false;
              return true;
            })()
        """.trimIndent()
        browser.evaluateJavascript(script) { closed ->
            backActionPending = false
            if (isFinishing || isDestroyed) return@evaluateJavascript
            if (closed != "true") navigateInHistory()
        }
    }

    private fun navigateInHistory() {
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
        // Volver de Ajustes o del navegador externo puede cambiar la apariencia.
        browser.url?.let { syncChromeWithPage(browser, it) }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Mantener WebView viva para no perder las actividades ni la sesión.
    }

    override fun onDestroy() {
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
