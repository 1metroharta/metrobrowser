package io.github.metroharta.metrobrowser

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Dialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.provider.Settings
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.util.Base64
import android.view.DragEvent
import android.view.GestureDetector
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.animation.AccelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.ArrayAdapter
import android.widget.AutoCompleteTextView
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.PopupWindow
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

class MainActivity : Activity() {

    private data class Tab(
        val id: Int,
        val webView: WebView,
        var title: String = "Главная страница",
        var url: String = "",
        var icon: Bitmap? = null,
        var incognito: Boolean = false,
        var language: String = "",
        var translated: Boolean = false,
        var originalUrl: String = "",
    )

    private data class Entry(val url: String, val title: String, val time: Long = 0L)

    private data class Group(
        val id: String,
        var name: String,
        var color: Int,
        val tabs: MutableList<Int>,
    )

    private lateinit var prefs: SharedPreferences
    private lateinit var address: AutoCompleteTextView
    private lateinit var progress: ProgressBar
    private lateinit var webContainer: FrameLayout
    private lateinit var tabChips: LinearLayout
    private lateinit var bottomBar: LinearLayout
    private lateinit var starButton: ImageButton
    private lateinit var backButton: ImageButton
    private lateinit var forwardButton: ImageButton
    private lateinit var translateButton: ImageButton
    private lateinit var tabsBadge: TextView

    private var desktopMode = false
    private var fontScale = 100
    private var searchEngine = "MetroSearch"
    private var glassMode = false
    private var homeUrl = ""
    private val uiHandler = Handler(Looper.getMainLooper())

    private val tabs = mutableListOf<Tab>()
    private val groups = mutableListOf<Group>()
    private var activeId = 0
    private var nextId = 1

    private val history = mutableListOf<Entry>()
    private val bookmarks = mutableListOf<Entry>()
    private val urlCache = mutableListOf<Entry>()

    private var fileCallback: ValueCallback<Array<Uri>>? = null
    private var downloadId = -1L
    private var receiverRegistered = false
    private var draggingTabId = -1
    private var translatedTabId = -1
    private var tabsDialog: Dialog? = null
    private var lastTileTapAt = 0L
    private var metroAiChip: TextView? = null
    private var selectedText = ""
    private var accountToken = ""
    private var accountRefresh = ""
    private var accountEmail = ""
    private var accountUid = ""
    private var accountVerified = false
    private var accountName = ""
    private var accountAvatar = ""
    private var accountPhoto = ""
    private val PHOTO_PICK = 7412
    private val MAX_TABS = 12

    private val groupColors = intArrayOf(
        Color.parseColor("#D8321F"),
        Color.parseColor("#E8A013"),
        Color.parseColor("#1C7A5E"),
        Color.parseColor("#3D6AD6"),
        Color.parseColor("#7B3A8F"),
        Color.parseColor("#0F8B8D"),
    )

    private val searchEngines = linkedMapOf(
        "MetroSearch" to "https://1metroharta.github.io/metrosearch/?q=",
        "Google" to "https://www.google.com/search?q=",
        "Bing" to "https://www.bing.com/search?q=",
        "DuckDuckGo" to "https://duckduckgo.com/?q=",
    )

    private val seeds = listOf(
        "google.com", "youtube.com", "github.com", "ru.wikipedia.org", "yandex.ru",
        "mail.ru", "vk.com", "ozon.ru", "wildberries.ru", "avito.ru", "kinopoisk.ru",
        "dzen.ru", "rutube.ru", "t.me", "lenta.ru", "ria.ru", "gosuslugi.ru",
        "1metroharta.github.io",
    )

    private val activeTab: Tab?
        get() = tabs.firstOrNull { it.id == activeId }

    private val downloadReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == DownloadManager.ACTION_DOWNLOAD_COMPLETE) {
                val id = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
                if (id == downloadId) {
                    downloadId = -1L
                    if (downloadSucceeded(id)) installUpdate() else toast("Не удалось скачать обновление")
                }
            }
        }
    }

    /* Версия берётся из самого APK, а не из константы: раньше здесь стояло
       «1.2.0», и обновление предлагалось даже на самой свежей версии. */
    private val appVersion: String
        get() = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "?"
        } catch (error: Exception) {
            "?"
        }

    private val appVersionCode: Long
        get() = try {
            val info = packageManager.getPackageInfo(packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                info.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                info.versionCode.toLong()
            }
        } catch (error: Exception) {
            0L
        }

    private fun downloadSucceeded(id: Long): Boolean {
        return try {
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            val cursor = manager.query(DownloadManager.Query().setFilterById(id))
            cursor.use {
                it.moveToFirst() &&
                    it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS)) == DownloadManager.STATUS_SUCCESSFUL
            }
        } catch (error: Exception) {
            false
        }
    }

    /* Пользователь может выбрать светлую или тёмную тему в параметрах:
       переопределяем конфигурацию до создания ресурсов экрана. */
    override fun attachBaseContext(newBase: Context) {
        val saved = newBase.getSharedPreferences("metrobrowser", MODE_PRIVATE).getString("theme", "system")
        if (saved == "light" || saved == "dark") {
            val config = Configuration(newBase.resources.configuration)
            config.uiMode = (config.uiMode and Configuration.UI_MODE_NIGHT_MASK.inv()) or
                (if (saved == "dark") Configuration.UI_MODE_NIGHT_YES else Configuration.UI_MODE_NIGHT_NO)
            super.attachBaseContext(newBase.createConfigurationContext(config))
        } else {
            super.attachBaseContext(newBase)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("metrobrowser", MODE_PRIVATE)
        desktopMode = prefs.getBoolean("desktop", false)
        fontScale = prefs.getInt("font_scale", 100)
        searchEngine = prefs.getString("engine", "MetroSearch") ?: "MetroSearch"
        glassMode = prefs.getBoolean("glass", false)
        homeUrl = prefs.getString("home_url", "").orEmpty()
        loadLists()

        address = findViewById(R.id.address)
        progress = findViewById(R.id.progress)
        webContainer = findViewById(R.id.webContainer)
        tabChips = findViewById(R.id.tabChips)
        bottomBar = findViewById(R.id.bottomBar)
        starButton = findViewById(R.id.star)
        backButton = findViewById(R.id.back)
        forwardButton = findViewById(R.id.forward)
        translateButton = findViewById(R.id.translate)
        translateButton.visibility = View.GONE

        findViewById<ImageButton>(R.id.newTab).setOnClickListener { createTab(null) }
        findViewById<ImageButton>(R.id.tabsToggle).setOnClickListener { showTabs() }
        findViewById<ImageButton>(R.id.back).setOnClickListener { goBack() }
        findViewById<ImageButton>(R.id.forward).setOnClickListener {
            activeTab?.webView?.let { if (it.canGoForward()) it.goForward() }
        }
        starButton.setOnClickListener { toggleBookmark() }
        findViewById<ImageButton>(R.id.reload).setOnClickListener { reloadActiveTab() }
        translateButton.setOnClickListener { toggleTranslate() }

        installAddressBehaviour()
        buildBottomBar()
        applyChromeSurfaces()
        installCrashGuard()
        createMetroAiChip()
        loadAccount()

        if (!restoreSession()) createTab(START_URL)
        handleIntent(intent)

        bottomBar.post { checkForUpdates(false) }
    }

    /* Своя главная страница: адрес из настроек или встроенная. */
    private fun homeTarget(): String = homeUrl.ifBlank { HOME_URL }

    private fun homeLabel(): String = if (homeUrl.isBlank()) "встроенная, можно поставить свою" else hostOf(homeUrl)

    private fun pickHomePage() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(24)
        }
        root.addView(sheetHeader("Главная страница", "что открывать кнопкой «Главная» и в новых вкладках") { dialog.dismiss() })
        val input = EditText(this).apply {
            hint = "https://example.com"
            setText(homeUrl)
            setSingleLine(true)
            textSize = 14f
            setTextColor(getColor(R.color.ink))
            setHintTextColor(getColor(R.color.muted))
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = rounded(R.color.soft, 12)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(12) }
        }
        root.addView(input)
        fun save(url: String) {
            homeUrl = url
            prefs.edit().putString("home_url", url).apply()
            dialog.dismiss()
            toast(if (url.isBlank()) "Главная: встроенная страница" else "Главная: ${hostOf(url)}")
        }
        root.addView(TextView(this).apply {
            text = "Сохранить"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(13), 0, dp(13))
            background = GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                colors = intArrayOf(getColor(R.color.red), getColor(R.color.amber))
                orientation = GradientDrawable.Orientation.LEFT_RIGHT
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10) }
            setOnClickListener {
                val raw = input.text.toString().trim()
                save(if (raw.isBlank() || raw.contains("://")) raw else "https://$raw")
            }
        })
        root.addView(TextView(this).apply {
            text = "Встроенная главная"
            textSize = 12.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(12), 0, dp(4))
            setOnClickListener { save("") }
        })
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setGravity(Gravity.BOTTOM)
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun pickFontScale() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(18))
            background = surface(24)
        }
        root.addView(sheetHeader("Размер текста", "для всех открытых сайтов") { dialog.dismiss() })
        val value = TextView(this).apply {
            text = "$fontScale%"
            textSize = 30f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(18), 0, dp(18))
        }
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
        }
        fun apply(next: Int) {
            fontScale = next.coerceIn(70, 180)
            prefs.edit().putInt("font_scale", fontScale).apply()
            tabs.forEach { it.webView.settings.textZoom = fontScale }
            value.text = "$fontScale%"
        }
        row.addView(TextView(this).apply {
            text = "A−"
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            background = rounded(R.color.soft, 14)
            layoutParams = LinearLayout.LayoutParams(dp(56), dp(46)).apply { marginEnd = dp(14) }
            setOnClickListener { apply(fontScale - 10) }
        })
        row.addView(TextView(this).apply {
            text = "A+"
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            background = rounded(R.color.soft, 14)
            layoutParams = LinearLayout.LayoutParams(dp(56), dp(46)).apply { marginStart = dp(14) }
            setOnClickListener { apply(fontScale + 10) }
        })
        root.addView(row)
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setGravity(Gravity.CENTER)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.82f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    /* ── Нижняя панель ───────────────────────────────────── */

    private fun buildBottomBar() {
        bottomBar.removeAllViews()
        bottomBar.addView(dockItem(R.drawable.ic_home, getString(R.string.home)) { navigate(homeTarget()) })
        bottomBar.addView(dockItem(R.drawable.ic_plus, "Новая") { createTab(null) })
        bottomBar.addView(dockItemWithBadge(R.drawable.ic_tabs, "Вкладки") { showTabs() })
        val menuItem = dockItem(R.drawable.ic_more, "Меню") { showMainMenu() }
        if (updateAvailable) {
            val wrap = FrameLayout(this).apply {
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            menuItem.layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            )
            wrap.addView(menuItem)
            wrap.addView(View(this).apply {
                layoutParams = FrameLayout.LayoutParams(dp(8), dp(8)).apply {
                    gravity = Gravity.TOP or Gravity.END
                    topMargin = dp(8)
                    marginEnd = dp(19)
                }
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(getColor(R.color.red))
                }
            })
            bottomBar.addView(wrap)
        } else {
            bottomBar.addView(menuItem)
        }
    }

    private fun reloadActiveTab() {
        val view = activeTab?.webView ?: return
        if (view.progress in 1..99) view.stopLoading() else view.reload()
    }

    private fun dockItem(iconRes: Int, label: String, action: (View) -> Unit): View {
        val item = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(0, dp(6), 0, dp(4))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            background = ripple()
            setOnClickListener { action(it) }
        }
        item.addView(ImageView(this).apply {
            setImageResource(iconRes)
            imageTintList = ColorStateList.valueOf(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(21), dp(21))
        })
        item.addView(TextView(this).apply {
            text = label
            textSize = 9.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(2), 0, 0)
        })
        return item
    }

    private fun dockItemWithBadge(iconRes: Int, label: String, action: () -> Unit): View {
        val wrap = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val inner = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(0, dp(6), 0, dp(4))
            background = ripple()
            setOnClickListener { action() }
        }
        inner.addView(ImageView(this).apply {
            setImageResource(iconRes)
            imageTintList = ColorStateList.valueOf(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(21), dp(21))
        })
        inner.addView(TextView(this).apply {
            text = label
            textSize = 9.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(2), 0, 0)
        })
        wrap.addView(inner, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        tabsBadge = TextView(this).apply {
            text = "1"
            textSize = 9f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(dp(4), 0, dp(4), 0)
            background = rounded(R.color.ink, 7)
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(15)).apply {
                gravity = Gravity.TOP or Gravity.END
                topMargin = dp(2)
                marginEnd = dp(18)
            }
        }
        wrap.addView(tabsBadge)
        return wrap
    }

    private fun ripple(): android.graphics.drawable.Drawable? {
        val value = android.util.TypedValue()
        theme.resolveAttribute(android.R.attr.selectableItemBackgroundBorderless, value, true)
        return if (value.resourceId != 0) getDrawable(value.resourceId) else null
    }

    /* ── Вкладки ─────────────────────────────────────────── */

    @SuppressLint("SetJavaScriptEnabled")
    private fun createTab(url: String?, select: Boolean = true, incognito: Boolean = false): Tab {
        if (tabs.size >= MAX_TABS) {
            toast("Слишком много вкладок — закройте лишние")
            return activeTab ?: tabs[0]
        }
        val webView = WebView(this)
        val tab = Tab(nextId++, webView, incognito = incognito, title = if (incognito) "Инкогнито" else "Главная страница")
        tabs.add(tab)
        webContainer.addView(
            webView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )
        metroAiChip?.bringToFront()
        configure(webView, tab)
        val target = url ?: homeTarget()
        if (isHome(target)) tab.title = "Главная страница"
        webView.loadUrl(target)
        if (select) selectTab(tab)
        renderChips()
        return tab
    }

    private fun configure(webView: WebView, tab: Tab) {
        @SuppressLint("SetJavaScriptEnabled")
        run {
            with(webView.settings) {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                loadsImagesAutomatically = true
                setSupportZoom(true)
                builtInZoomControls = true
                displayZoomControls = false
                loadWithOverviewMode = true
                useWideViewPort = true
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                allowFileAccess = true
                allowFileAccessFromFileURLs = true
                allowContentAccess = true
                setSupportMultipleWindows(true)
                val systemAgent = userAgentString ?: ""
                userAgentString = if (desktopMode) DESKTOP_UA else "$systemAgent Metrobrowser/$appVersion"
                textZoom = fontScale
            }
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        /* Metro AI: выделенный на странице текст приходит в приложение. */
        try {
            webView.addJavascriptInterface(MetroBridge(tab.id), "MetroAndroid")
        } catch (error: Exception) {
            /* интерфейс уже добавлен */
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                val scheme = uri.scheme?.lowercase() ?: return false
                if (scheme == "http" || scheme == "https" || scheme == "file" || scheme == "about" || scheme == "data" || scheme == "blob") {
                    return false
                }
                return openExternally(uri)
            }

            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                if (view == null) return true
                val broken = tabs.firstOrNull { it.webView === view }
                val url = broken?.url.orEmpty()
                val incognito = broken?.incognito ?: false
                tabs.removeAll { it.webView === view }
                try {
                    webContainer.removeView(view)
                    view.destroy()
                } catch (error: Exception) {
                    /* процесс уже завершён */
                }
                if (!isFinishing) {
                    createTab(url.ifBlank { homeTarget() }, incognito = incognito)
                    toast("Вкладка перезапущена после сбоя")
                }
                renderChips()
                saveSession()
                return true
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                tab.url = url ?: ""
                if (!url.isNullOrBlank() && !url.contains(".translate.goog") && tab.translated) {
                    tab.translated = false
                    tab.originalUrl = ""
                }
                progress.visibility = View.VISIBLE
                if (tab.id == activeId) {
                    translateButton.visibility = View.GONE
                    syncAddress()
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                tab.url = url ?: tab.url
                tab.title = view.title?.takeIf { it.isNotBlank() } ?: if (isHome(tab.url)) "Главная страница" else tab.url.ifBlank { "Новая вкладка" }
                injectSkin(view)
                if (tab.url.startsWith("http")) {
                    if (!tab.incognito) {
                        addHistory(tab.url, tab.title)
                        rememberUrl(tab.url, tab.title)
                    }
                    detectLanguage(tab)
                }
                if (tab.id == activeId) {
                    progress.visibility = View.GONE
                    syncAddress()
                    syncNavigation()
                    syncStar()
                    updateTranslateTint()
                    syncTranslateVisibility(tab)
                }
                renderChips()
                view.evaluateJavascript(METRO_SELECTION_SCRIPT, null)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                if (!request.isForMainFrame) return
                progress.visibility = View.GONE
                toast("Не удалось открыть: ${error.description}")
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onReceivedIcon(view: WebView, icon: Bitmap?) {
                tab.icon = icon
                renderChips()
            }

            override fun onProgressChanged(view: WebView, newProgress: Int) {
                progress.progress = newProgress
                progress.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onReceivedTitle(view: WebView, title: String?) {
                if (!title.isNullOrBlank()) {
                    tab.title = title
                    renderChips()
                }
            }

            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message,
            ): Boolean {
                if (isDialog) return false
                val newTab = createTab("about:blank")
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                transport.webView = newTab.webView
                resultMsg.sendToTarget()
                return true
            }

            @Suppress("DEPRECATION")
            override fun onShowFileChooser(
                webView: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: WebChromeClient.FileChooserParams,
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                }
                return try {
                    this@MainActivity.startActivityForResult(intent, REQ_FILE)
                    true
                } catch (error: ActivityNotFoundException) {
                    fileCallback = null
                    false
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            download(url, userAgent, contentDisposition, mimeType)
        }
    }

    private fun selectTab(tab: Tab) {
        if (!tabs.contains(tab)) return
        activeId = tab.id
        metroAiChip?.visibility = View.GONE
        tabs.forEach { it.webView.visibility = if (it.id == tab.id) View.VISIBLE else View.GONE }
        syncAddress()
        syncNavigation()
        syncStar()
        updateTranslateTint()
        syncTranslateVisibility(tab)
        renderChips()
        injectSkin(tab.webView)
        tab.webView.requestFocus()
    }

    private fun closeTab(tab: Tab) {
        val index = tabs.indexOf(tab)
        if (index < 0) return
        webContainer.removeView(tab.webView)
        try {
            tab.webView.destroy()
        } catch (error: Exception) {
            /* уже освобождён */
        }
        tabs.removeAt(index)
        groups.forEach { it.tabs.remove(tab.id) }
        groups.removeAll { it.tabs.isEmpty() }
        saveGroups()

        if (tabs.isEmpty()) {
            createTab(START_URL)
            return
        }
        if (activeId == tab.id) selectTab(tabs[(index - 1).coerceAtLeast(0)]) else renderChips()
        saveSession()
    }

    private fun injectSkin(webView: WebView) {
        val accent = String.format("#%06X", 0xFFFFFF and accentColor())
        val accent2 = String.format("#%06X", 0xFFFFFF and blendAccent(accentColor()))
        val skin = prefs.getString("ui_skin", "modern") ?: "modern"
        val gradient = if (prefs.getBoolean("ui_grad", true)) "linear-gradient(120deg, $accent, $accent2)" else accent
        val js = "(function(){var d=document.documentElement;d.dataset.skin='$skin';" +
            "d.style.setProperty('--accent','$accent');d.style.setProperty('--accent-2','$accent2');" +
            "d.style.setProperty('--accent-grad','$gradient');" +
            "var b=document.querySelector('.search__go');if(b){b.style.background='$gradient';}})();"
        try {
            webView.evaluateJavascript(js, null)
        } catch (error: Exception) {
            /* страница ещё не готова */
        }
    }

    private fun accentColor(): Int = prefs.getInt("ui_accent", getColor(R.color.red))

    private fun blendAccent(color: Int): Int =
        Color.rgb(
            (Color.red(color) + 255) / 2,
            (Color.green(color) + 200) / 2,
            (Color.blue(color) + 60) / 2,
        )

    private fun applyUiSkin() {
        applyChromeSurfaces()
        renderChips()
        tabs.forEach { injectSkin(it.webView) }
    }

    private fun closeAllTabs() {
        tabs.toList().forEach { tab ->
            webContainer.removeView(tab.webView)
            try {
                tab.webView.destroy()
            } catch (error: Exception) {
                /* уже освобождён */
            }
        }
        tabs.clear()
        groups.clear()
        saveGroups()
        createTab(START_URL)
    }

    private fun isHome(url: String?): Boolean =
        url.isNullOrBlank() || url == "about:blank" || url.startsWith(HOME_URL) || url.startsWith("$HOME_URL#")

    private fun tabUrlOrNull(tab: Tab?): String? {
        val url = tab?.url.orEmpty()
        return if (url.isBlank() || isHome(url)) null else url
    }

    private fun drawerSurface(): GradientDrawable = GradientDrawable().apply {
        setColor(getColor(R.color.panel))
        setStroke(dp(1), getColor(R.color.line))
    }

    private fun rounded(colorRes: Int, radius: Int, stroke: Boolean = false): GradientDrawable =
        GradientDrawable().apply {
            cornerRadius = dp(radius).toFloat()
            setColor(getColor(colorRes))
            if (stroke) setStroke(dp(1), getColor(R.color.line))
        }

    private fun surface(radius: Int): GradientDrawable =
        GradientDrawable().apply {
            cornerRadius = dp(radius).toFloat()
            if (glassMode) {
                /* Настоящее стекло: панели полупрозрачные, сквозь них видно
                   страницу, а тонкая кромка ловит «блик». */
                colors = intArrayOf(
                    withAlpha(getColor(R.color.panel), 0.66f),
                    withAlpha(getColor(R.color.panel), 0.44f),
                    withAlpha(getColor(R.color.soft), 0.32f),
                )
                orientation = GradientDrawable.Orientation.TL_BR
                setStroke(dp(1), withAlpha(getColor(R.color.ink), if (isDarkMode()) 0.24f else 0.12f))
            } else {
                setColor(getColor(R.color.panel))
                setStroke(dp(1), getColor(R.color.line))
            }
        }

    private fun withAlpha(color: Int, alpha: Float): Int =
        Color.argb((alpha * 255).toInt(), Color.red(color), Color.green(color), Color.blue(color))

    private fun isDarkMode(): Boolean =
        (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    /* «Жидкое стекло»: полупрозрачные панели браузера вместо плотных плашек. */
    private fun applyChromeSurfaces() {
        if (!::bottomBar.isInitialized || !::address.isInitialized) return
        if (glassMode) {
            address.background = GradientDrawable().apply {
                cornerRadius = dp(22).toFloat()
                colors = intArrayOf(
                    withAlpha(getColor(R.color.panel), 0.58f),
                    withAlpha(getColor(R.color.panel), 0.36f),
                )
                orientation = GradientDrawable.Orientation.LEFT_RIGHT
                setStroke(dp(1), withAlpha(getColor(R.color.ink), if (isDarkMode()) 0.26f else 0.14f))
            }
            bottomBar.background = GradientDrawable().apply {
                cornerRadius = dp(20).toFloat()
                colors = intArrayOf(
                    withAlpha(getColor(R.color.panel), 0.58f),
                    withAlpha(getColor(R.color.soft), 0.34f),
                )
                orientation = GradientDrawable.Orientation.BOTTOM_TOP
                setStroke(dp(1), withAlpha(getColor(R.color.ink), if (isDarkMode()) 0.22f else 0.1f))
            }
            bottomBar.elevation = dp(6).toFloat()
        } else {
            address.setBackgroundResource(R.drawable.bg_address)
            bottomBar.setBackgroundResource(R.drawable.bg_dock)
            bottomBar.elevation = dp(10).toFloat()
        }
    }

    private fun letterOf(tab: Tab): String {
        if (isHome(tab.url)) return "⌂"
        val text = tab.title.trim()
        return if (text.isEmpty()) "•" else text.substring(0, 1).uppercase()
    }

    private fun badge(text: String, size: Int, background: Int, foreground: Int): TextView =
        TextView(this).apply {
            this.text = text
            gravity = Gravity.CENTER
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(foreground))
            layoutParams = LinearLayout.LayoutParams(dp(size), dp(size))
            this.background = rounded(background, 8)
        }

    /* Верхняя панель телефона: квадратные значки всех вкладок.
       Потяните значок вниз — вкладка закроется. */
    private fun renderChips() {
        tabChips.removeAllViews()
        tabs.forEach { tabChips.addView(tabChip(it)) }
        if (::tabsBadge.isInitialized) tabsBadge.text = tabs.size.toString()
    }

    private fun tabChip(tab: Tab): View {
        val active = tab.id == activeId
        val accent = if (tab.incognito) R.color.indigo else R.color.amber
        val chip = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(40), dp(40)).apply { marginEnd = dp(6) }
            background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                if (glassMode) {
                    setColor(
                        withAlpha(
                            getColor(if (active) R.color.soft else R.color.panel),
                            if (active) 0.86f else 0.44f,
                        ),
                    )
                    setStroke(
                        dp(if (active) 2 else 1),
                        if (active) getColor(accent) else withAlpha(getColor(R.color.ink), 0.18f),
                    )
                } else {
                    setColor(getColor(if (active) R.color.soft else R.color.panel))
                    setStroke(dp(if (active) 2 else 1), getColor(if (active) accent else R.color.line))
                }
            }
            setOnClickListener { selectTab(tab) }
            setOnLongClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                showTabs()
                true
            }
        }
        chip.addView(ImageView(this).apply {
            val icon = tab.icon
            if (icon != null) {
                setImageBitmap(icon)
            } else {
                setImageResource(if (isHome(tab.url)) R.drawable.ic_home else R.drawable.ic_globe)
                imageTintList = ColorStateList.valueOf(getColor(R.color.ink))
            }
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(22), dp(22)).apply { gravity = Gravity.CENTER }
        })
        chip.addView(View(this).apply {
            layoutParams = FrameLayout.LayoutParams(dp(7), dp(7)).apply {
                gravity = Gravity.TOP or Gravity.END
                topMargin = dp(3)
                marginEnd = dp(3)
            }
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(
                    when {
                        tab.incognito -> getColor(R.color.indigo)
                        active -> getColor(R.color.amber)
                        else -> Color.TRANSPARENT
                    },
                )
            }
        })
        chip.setOnTouchListener(PullDownToClose(chip, tab))
        return chip
    }

    private inner class PullDownToClose(
        private val chip: View,
        private val tab: Tab,
    ) : View.OnTouchListener {
        private var startY = 0f
        private var startX = 0f
        private var pulled = 0f
        private var cancelled = false

        override fun onTouch(view: View, event: MotionEvent): Boolean {
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    startY = event.rawY
                    startX = event.rawX
                    pulled = 0f
                    cancelled = false
                    chip.animate().cancel()
                    chip.translationY = 0f
                    chip.alpha = 1f
                    return true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dy = event.rawY - startY
                    val dx = event.rawX - startX
                    if (!cancelled && Math.abs(dx) > dp(10) && Math.abs(dx) > Math.abs(dy)) {
                        cancelled = true
                        chip.translationY = 0f
                        chip.alpha = 1f
                        return false
                    }
                    if (dy > 0 && dy > Math.abs(dx)) {
                        pulled = dy
                        chip.translationY = dy.coerceAtMost(dp(46).toFloat())
                        chip.alpha = (1f - dy / dp(140)).coerceIn(0.4f, 1f)
                        view.parent?.requestDisallowInterceptTouchEvent(true)
                        return true
                    }
                    return true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    view.parent?.requestDisallowInterceptTouchEvent(false)
                    if (pulled > dp(30)) {
                        chip.animate()
                            .translationY(dp(90).toFloat())
                            .alpha(0f)
                            .setDuration(150)
                            .withEndAction {
                                closeTab(tab)
                                renderChips()
                            }
                            .start()
                    } else {
                        chip.animate().translationY(0f).alpha(1f).setDuration(140).start()
                        if (!cancelled && pulled < dp(6)) chip.performClick()
                    }
                    pulled = 0f
                    return true
                }
            }
            return false
        }
    }

    /* Кнопка перевода видна только на иностранной странице. */
    private fun isRussian(language: String): Boolean =
        language.startsWith("ru") || language.startsWith("be") || language.startsWith("uk")

    private fun syncTranslateVisibility(tab: Tab) {
        val foreign = tab.url.startsWith("http") && tab.language.isNotBlank() && !isRussian(tab.language)
        translateButton.visibility = if (foreign || tab.translated) View.VISIBLE else View.GONE
    }

    private fun detectLanguage(tab: Tab) {
        if (!tab.url.startsWith("http")) {
            tab.language = ""
            return
        }
        val script = "(function(){try{return ((document.documentElement.getAttribute('lang')||navigator.language||'').toString());}catch(e){return '';}})()"
        try {
            tab.webView.evaluateJavascript(script) { value ->
                val cleaned = value?.trim()?.trim('"')?.lowercase().orEmpty()
                if (cleaned.isEmpty()) return@evaluateJavascript
                tab.language = cleaned.take(2)
                if (tab.id == activeId) syncTranslateVisibility(tab)
            }
        } catch (error: Exception) {
            /* язык не определился — кнопку не показываем */
        }
    }

    private fun translateUrl(raw: String): String? {
        return try {
            val uri = Uri.parse(raw)
            val host = uri.host ?: return null
            if (host.endsWith(".translate.goog")) return raw
            val builder = Uri.Builder().scheme("https").authority(host.replace(".", "-") + ".translate.goog")
            uri.pathSegments.filter { it.isNotEmpty() }.forEach { builder.appendPath(it) }
            val query = uri.encodedQuery
            if (!query.isNullOrBlank()) {
                query.split("&").forEach { pair ->
                    val key = pair.substringBefore("=")
                    if (!key.startsWith("_x_tr_")) {
                        builder.appendQueryParameter(
                            Uri.decode(key),
                            Uri.decode(pair.substringAfter("=", "")),
                        )
                    }
                }
            }
            builder.appendQueryParameter("_x_tr_sl", "auto")
            builder.appendQueryParameter("_x_tr_tl", "ru")
            builder.appendQueryParameter("_x_tr_hl", "ru")
            builder.build().toString()
        } catch (error: Exception) {
            null
        }
    }

    private inner class SwipeDown(private val action: () -> Unit) : View.OnTouchListener {
        private val detector = GestureDetector(this@MainActivity, object : GestureDetector.SimpleOnGestureListener() {
            override fun onDown(event: MotionEvent): Boolean = true

            override fun onFling(start: MotionEvent?, end: MotionEvent, velocityX: Float, velocityY: Float): Boolean {
                if (start != null && end.y - start.y > dp(36) && Math.abs(velocityY) > Math.abs(velocityX)) {
                    action()
                    return true
                }
                return false
            }
        })

        override fun onTouch(view: View, event: MotionEvent): Boolean {
            detector.onTouchEvent(event)
            return false
        }
    }

    /* ── Адрес и автодополнение ──────────────────────────── */

    private var autoFill = false

    private fun installAddressBehaviour() {
        address.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                navigate(address.text.toString())
                hideKeyboard()
                true
            } else {
                false
            }
        }

        address.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit

            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                if (autoFill) return
                val text = s?.toString().orEmpty()
                if (count > 0 && text.isNotEmpty() && text.none { it.isWhitespace() } &&
                    text.all { it.isLetterOrDigit() } && text.length <= 24
                ) {
                    val hit = inlineComplete(text)
                    if (hit != null && hit.length > text.length) {
                        autoFill = true
                        address.setText(hit)
                        address.setSelection(text.length, hit.length)
                        autoFill = false
                        return
                    }
                }
                updateSuggestions(text)
            }

            override fun afterTextChanged(s: Editable?) = Unit
        })

        address.setOnItemClickListener { _, _, position, _ ->
            val value = address.adapter?.getItem(position)?.toString().orEmpty()
            if (value.isNotBlank()) {
                navigate(value)
                hideKeyboard()
            }
        }
    }

    private fun inlineComplete(text: String): String? {
        if (text.isEmpty()) return null
        val needle = text.lowercase()
        val match = urlCache.map { hostOf(it.url) }.firstOrNull { it.startsWith(needle) && it.length > needle.length }
            ?: seeds.firstOrNull { it.startsWith(needle) && it.length > needle.length }
        return match
    }

    private fun updateSuggestions(text: String) {
        val needle = text.trim().lowercase()
        if (needle.isEmpty() || needle.contains(' ')) {
            address.dismissDropDown()
            return
        }
        val rows = LinkedHashSet<String>()
        urlCache.forEach { entry ->
            val host = hostOf(entry.url)
            if (host.contains(needle) || entry.title.lowercase().contains(needle)) rows.add(host)
        }
        seeds.forEach { if (it.startsWith(needle) || it.contains(needle)) rows.add(it) }
        if (rows.isEmpty()) {
            address.dismissDropDown()
            return
        }
        address.setAdapter(
            ArrayAdapter(this, android.R.layout.simple_dropdown_item_1line, rows.take(6).toList()),
        )
        if (address.hasFocus() && !autoFill) address.showDropDown()
    }

    private fun syncAddress() {
        val tab = activeTab ?: return
        val home = isHome(tab.url)
        val value = if (home) "" else tab.url
        if (address.text.toString() != value) {
            autoFill = true
            address.setText(value)
            address.setSelection(address.text.length)
            autoFill = false
        }
        address.hint = getString(if (home) R.string.home_page else R.string.address_hint)
        title = when {
            home -> "Главная страница — Metrobrowser"
            tab.title.isBlank() -> "Metrobrowser"
            else -> "${tab.title} — Metrobrowser"
        }
    }

    private fun syncNavigation() {
        val webView = activeTab?.webView
        backButton.alpha = if (webView?.canGoBack() == true) 1f else 0.35f
        forwardButton.alpha = if (webView?.canGoForward() == true) 1f else 0.35f
    }

    private fun syncStar() {
        val url = activeTab?.url.orEmpty()
        val saved = bookmarks.any { it.url == url }
        starButton.imageTintList = ColorStateList.valueOf(getColor(if (saved) R.color.amber else R.color.muted))
    }

    private fun updateTranslateTint() {
        val on = activeTab?.translated == true
        translateButton.imageTintList = ColorStateList.valueOf(getColor(if (on) R.color.amber else R.color.muted))
    }

    private fun goBack() {
        val tab = activeTab ?: return
        if (tab.webView.canGoBack()) tab.webView.goBack() else if (tabs.size > 1) closeTab(tab)
    }

    private fun navigate(input: String) {
        val value = input.trim()
        if (value.isEmpty()) return
        val tab = activeTab ?: return
        tab.webView.loadUrl(toUrl(value))
        address.dismissDropDown()
    }

    private fun toUrl(input: String): String {
        if (looksLikeUrl(input)) {
            return when {
                input.startsWith("http://") || input.startsWith("https://") || input.startsWith("file://") -> input
                else -> "https://$input"
            }
        }
        return searchUrl(input)
    }

    private fun looksLikeUrl(value: String): Boolean {
        if (value.isEmpty() || value.any { it.isWhitespace() }) return false
        if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("file://")) return true
        val host = value.substringBefore('/').substringBefore('?').substringBefore('#')
        if (host.equals("localhost", true)) return true
        if (!host.matches(Regex("^[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$"))) return false
        return true
    }

    private fun searchUrl(query: String): String {
        val base = searchEngines[searchEngine] ?: searchEngines.values.first()
        val encoded = URLEncoder.encode(query, "UTF-8")
        return if (base.contains("metrosearch")) "$base$encoded&tab=web&page=1" else base + encoded
    }

    /* ── История, закладки, кэш адресов ──────────────────── */

    private fun toggleBookmark() {
        val tab = activeTab ?: return
        if (tab.url.isBlank() || !tab.url.startsWith("http")) {
            toast("Сначала откройте страницу")
            return
        }
        val existing = bookmarks.indexOfFirst { it.url == tab.url }
        if (existing >= 0) {
            bookmarks.removeAt(existing)
            toast("Убрано из закладок")
        } else {
            bookmarks.add(0, Entry(tab.url, tab.title))
            toast("Добавлено в закладки")
        }
        saveLists()
        syncStar()
    }

    private fun addHistory(url: String, title: String) {
        if (!url.startsWith("http")) return
        history.removeAll { it.url == url }
        history.add(0, Entry(url, title, System.currentTimeMillis()))
        while (history.size > 500) history.removeAt(history.size - 1)
        saveLists()
    }

    private fun rememberUrl(url: String, title: String) {
        if (!url.startsWith("http")) return
        urlCache.removeAll { it.url == url }
        urlCache.add(0, Entry(url, title, System.currentTimeMillis()))
        while (urlCache.size > 200) urlCache.removeAt(urlCache.size - 1)
        saveLists()
    }

    private fun loadLists() {
        history.clear()
        bookmarks.clear()
        urlCache.clear()
        history.addAll(decode(prefs.getString("history", null)))
        bookmarks.addAll(decode(prefs.getString("bookmarks", null)))
        urlCache.addAll(decode(prefs.getString("urlcache", null)))
        groups.clear()
        val rawGroups = prefs.getString("groups", null)
        if (!rawGroups.isNullOrBlank()) {
            try {
                val array = JSONArray(rawGroups)
                for (index in 0 until array.length()) {
                    val item = array.optJSONObject(index) ?: continue
                    val ids = mutableListOf<Int>()
                    val idsRaw = item.optJSONArray("tabs") ?: JSONArray()
                    for (slot in 0 until idsRaw.length()) ids.add(idsRaw.optInt(slot))
                    groups.add(
                        Group(
                            item.optString("id"),
                            item.optString("name", "Группа"),
                            item.optInt("color", groupColors[0]),
                            ids,
                        ),
                    )
                }
            } catch (error: Exception) {
                /* повреждённые данные групп просто игнорируем */
            }
        }
    }

    private fun decode(raw: String?): List<Entry> {
        if (raw.isNullOrBlank()) return emptyList()
        return try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                val item = array.optJSONObject(index) ?: return@mapNotNull null
                val url = item.optString("url")
                if (url.isBlank()) null else Entry(url, item.optString("title", url), item.optLong("time", 0L))
            }
        } catch (error: Exception) {
            emptyList()
        }
    }

    private fun saveLists() {
        prefs.edit()
            .putString("history", encode(history))
            .putString("bookmarks", encode(bookmarks))
            .putString("urlcache", encode(urlCache))
            .apply()
    }

    private fun saveGroups() {
        val array = JSONArray()
        groups.forEach { group ->
            val ids = JSONArray()
            group.tabs.forEach { ids.put(it) }
            array.put(
                JSONObject()
                    .put("id", group.id)
                    .put("name", group.name)
                    .put("color", group.color)
                    .put("tabs", ids),
            )
        }
        prefs.edit().putString("groups", array.toString()).apply()
    }

    private fun encode(list: List<Entry>): String {
        val array = JSONArray()
        list.forEach { entry ->
            array.put(JSONObject().put("url", entry.url).put("title", entry.title).put("time", entry.time))
        }
        return array.toString()
    }

    private fun saveSession() {
        val array = JSONArray()
        tabs.filter { !it.incognito }.forEach { tab ->
            array.put(JSONObject().put("url", tab.url).put("title", tab.title))
        }
        val sessionTabs = tabs.filter { !it.incognito }
        val activeIndex = sessionTabs.indexOfFirst { it.id == activeId }
        prefs.edit()
            .putString("session", array.toString())
            .putInt("active", activeIndex)
            .apply()
    }

    private fun restoreSession(): Boolean {
        val raw = prefs.getString("session", null) ?: return false
        val saved = try {
            val array = JSONArray(raw)
            (0 until array.length()).mapNotNull { index ->
                when (val item = array.opt(index)) {
                    is JSONObject -> item.optString("url").takeIf { it.isNotBlank() }
                        ?.let { url -> url to item.optString("title") }
                    is String -> item.takeIf { it.isNotBlank() }?.let { it to "" }
                    else -> null
                }
            }
        } catch (error: Exception) {
            return false
        }
        if (saved.isEmpty()) return false
        val wanted = prefs.getInt("active", -1).coerceAtLeast(0)
        /* Активная вкладка открывается сразу, остальные — небольшими порциями:
           так запуск после падения не создаёт десяток процессов разом. */
        val ordered = saved.take(10).sortedByIndex(wanted)
        ordered.forEachIndexed { index, pair ->
            if (index == 0) {
                createTab(pair.first, select = true)
            } else {
                uiHandler.postDelayed(
                    { if (!isFinishing) createTab(pair.first, select = false) },
                    index * 260L,
                )
            }
        }
        if (saved.size <= 1) {
            selectTab(tabs.getOrNull(0) ?: return false)
        }
        return true
    }

    /* Активная вкладка — первой, остальные сохраняют порядок. */
    private fun <T> List<T>.sortedByIndex(index: Int): List<T> {
        if (index <= 0 || index >= size) return this
        val list = toMutableList()
        val first = list.removeAt(index)
        list.add(0, first)
        return list
    }

    /* ── Группы вкладок ──────────────────────────────────── */

    private fun groupTabs(sourceId: Int, targetId: Int): Group? {
        if (sourceId == targetId) return null
        val target = tabs.firstOrNull { it.id == targetId } ?: return null
        var found = groups.firstOrNull { it.tabs.contains(targetId) }
        if (found == null) {
            found = Group(
                "g${System.currentTimeMillis()}",
                hostOf(target.url).ifBlank { "Группа" },
                groupColors[groups.size % groupColors.size],
                mutableListOf(targetId),
            )
            groups.add(found)
        }
        val group = found
        groups.filter { it.id != group.id }.forEach { it.tabs.remove(sourceId) }
        if (!group.tabs.contains(sourceId)) group.tabs.add(sourceId)
        groups.removeAll { it.tabs.isEmpty() }
        saveGroups()
        return group
    }

    private fun commitGroupName(group: Group, field: EditText) {
        val next = field.text.toString().trim().ifBlank { "Группа" }
        if (next == group.name) return
        group.name = next
        saveGroups()
        renderChips()
    }

    private fun ungroupTab(tabId: Int) {
        groups.forEach { it.tabs.remove(tabId) }
        groups.removeAll { it.tabs.size < 2 }
        saveGroups()
    }

    /* ── Все вкладки: квадратные карточки и группы ───────── */

    private fun showTabs() {
        if (tabs.isEmpty()) return
        if (tabsDialog?.isShowing == true) return
        val dialog = Dialog(this)
        tabsDialog = dialog
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        fun rebuild() {
            body.removeAllViews()
            val inGroup = groups.flatMap { it.tabs }.toSet()
            val loose = tabs.filter { !inGroup.contains(it.id) }
            if (loose.isNotEmpty()) {
                body.addView(sectionLabel("БЕЗ ГРУППЫ"))
                body.addView(tabGrid(loose, dialog) { rebuild() })
            }
            groups.toList().forEach { group ->
                body.addView(
                    groupBlock(group, dialog) { rebuild() },
                    LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT,
                    ).apply { bottomMargin = dp(10) },
                )
            }
            if (tabs.isEmpty()) {
                body.addView(TextView(this@MainActivity).apply {
                    text = "Вкладок нет"
                    textSize = 13f
                    gravity = Gravity.CENTER
                    setTextColor(getColor(R.color.muted))
                    setPadding(0, dp(30), 0, dp(30))
                })
            }
        }

        rebuild()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(10))
            background = surface(24)
        }

        root.addView(View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(42), dp(4)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                bottomMargin = dp(10)
            }
            background = GradientDrawable().apply {
                cornerRadius = dp(2).toFloat()
                setColor(getColor(R.color.line))
            }
        })

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(TextView(this).apply {
            text = "Вкладки"
            textSize = 20f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        head.addView(TextView(this).apply {
            text = "${tabs.size}"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            background = rounded(R.color.soft, 10)
            layoutParams = LinearLayout.LayoutParams(dp(26), dp(22)).apply { marginEnd = dp(8) }
        })
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(32), dp(32))
            background = rounded(R.color.soft, 10)
            setOnClickListener { dialog.dismiss() }
        })
        root.addView(head)

        root.addView(TextView(this).apply {
            text = "Зажмите карточку на секунду — откроются действия. Зажмите и перетащите на другую — получится группа."
            textSize = 11f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(3), 0, dp(10))
        })

        val scroll = ScrollView(this).apply { isFillViewport = true }
        scroll.addView(body)
        root.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        val foot = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(8), 0, 0)
        }
        foot.addView(TextView(this).apply {
            text = "+ Новая вкладка"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(12), 0, dp(12))
            background = rounded(R.color.ink, 13)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) }
            setOnClickListener {
                createTab(null)
                dialog.dismiss()
            }
        })
        foot.addView(TextView(this).apply {
            text = "Закрыть все"
            textSize = 12.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.red))
            setPadding(0, dp(12), 0, dp(12))
            background = rounded(R.color.soft, 13)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener {
                closeAllTabs()
                dialog.dismiss()
            }
        })
        root.addView(foot)

        dialog.setContentView(root)
        dialog.setOnDismissListener { if (tabsDialog === dialog) tabsDialog = null }
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.96f).toInt(),
            (resources.displayMetrics.heightPixels * 0.9f).toInt(),
        )
    }

    private fun tabGrid(list: List<Tab>, dialog: Dialog, rebuild: () -> Unit): View {
        val wrap = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        /* Пустое место сетки — сброс группы: перетащили карточку мимо других. */
        wrap.setOnDragListener { _, event ->
            when (event.action) {
                DragEvent.ACTION_DRAG_STARTED -> true
                DragEvent.ACTION_DROP -> {
                    val source = draggingTabId
                    draggingTabId = -1
                    if (source > 0 && groups.any { it.tabs.contains(source) }) {
                        ungroupTab(source)
                        toast("Вкладка вышла из группы")
                        renderChips()
                        rebuild()
                    }
                    true
                }
                DragEvent.ACTION_DRAG_ENDED -> {
                    draggingTabId = -1
                    true
                }
                else -> false
            }
        }
        list.chunked(2).forEach { pair ->
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            pair.forEachIndexed { index, tab ->
                row.addView(
                    tabTile(tab, dialog, rebuild),
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                        if (pair.size == 2 && index == 0) marginEnd = dp(8)
                    },
                )
            }
            if (pair.size == 1) {
                row.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f).apply { marginStart = dp(0) })
            }
            wrap.addView(
                row,
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    .apply { bottomMargin = dp(8) },
            )
        }
        return wrap
    }

    private fun tabTile(tab: Tab, dialog: Dialog, rebuild: () -> Unit): View {
        val active = tab.id == activeId
        val tile = FrameLayout(this).apply {
            background = GradientDrawable().apply {
                cornerRadius = dp(17).toFloat()
                setColor(getColor(if (active) R.color.panel else R.color.soft))
                setStroke(dp(if (active) 2 else 1), getColor(if (active) R.color.amber else R.color.line))
            }
            setPadding(dp(11), dp(10), dp(11), dp(11))
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }

        val iconBox = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(40), dp(40))
            background = GradientDrawable().apply {
                cornerRadius = dp(11).toFloat()
                setColor(getColor(if (tab.incognito) R.color.indigo else R.color.soft))
            }
        }
        iconBox.addView(ImageView(this).apply {
            val icon = tab.icon
            if (icon != null) {
                setImageBitmap(icon)
            } else {
                setImageResource(if (isHome(tab.url)) R.drawable.ic_home else R.drawable.ic_globe)
                imageTintList = ColorStateList.valueOf(getColor(if (tab.incognito) R.color.panel else R.color.ink))
            }
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(22), dp(22)).apply { gravity = Gravity.CENTER }
        })
        content.addView(iconBox)

        content.addView(TextView(this).apply {
            text = if (isHome(tab.url)) "Главная страница" else tab.title.ifBlank { "Страница" }
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, dp(8), 0, 0)
        })
        content.addView(TextView(this).apply {
            text = when {
                tab.incognito -> "инкогнито"
                isHome(tab.url) -> "встроенная страница"
                else -> hostOf(tab.url)
            }
            textSize = 10f
            setTextColor(if (tab.incognito) getColor(R.color.indigo) else getColor(R.color.muted))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, dp(2), 0, 0)
        })

        tile.addView(content)

        tile.addView(TextView(this).apply {
            text = "✕"
            textSize = 11.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(withAlpha(getColor(R.color.panel), 0.9f))
            }
            layoutParams = FrameLayout.LayoutParams(dp(26), dp(26)).apply {
                gravity = Gravity.TOP or Gravity.END
            }
            setOnClickListener {
                closeTab(tab)
                rebuild()
            }
        })

        installTileGestures(tile, tab, dialog, rebuild)
        return tile
    }

    private fun installTileGestures(tile: View, tab: Tab, dialog: Dialog, rebuild: () -> Unit) {
        var downX = 0f
        var downY = 0f
        var dragging = false
        var menuShown = false
        val openMenu = Runnable {
            if (!dragging && !menuShown) {
                menuShown = true
                tile.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                showTabActions(tile, tab, dialog) { rebuild() }
            }
        }

        tile.setOnClickListener {
            /* Двойной тап по карточке раньше закрывал уже закрытый диалог и
               ронял приложение. Гасим повторный клик и проверяем состояние. */
            val now = System.currentTimeMillis()
            if (now - lastTileTapAt < 350) return@setOnClickListener
            lastTileTapAt = now
            if (!dragging && !menuShown) {
                selectTab(tab)
                try {
                    if (dialog.isShowing) dialog.dismiss()
                } catch (error: Exception) {
                    /* диалог уже закрыт */
                }
            }
        }

        tile.setOnTouchListener { view, event ->
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX
                    downY = event.rawY
                    dragging = false
                    menuShown = false
                    uiHandler.removeCallbacks(openMenu)
                    uiHandler.postDelayed(openMenu, 800)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = Math.abs(event.rawX - downX)
                    val dy = Math.abs(event.rawY - downY)
                    if (!dragging && !menuShown && Math.hypot(dx.toDouble(), dy.toDouble()) > dp(18)) {
                        dragging = true
                        uiHandler.removeCallbacks(openMenu)
                        draggingTabId = tab.id
                        view.performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                        view.startDragAndDrop(
                            ClipData.newPlainText("tab", tab.id.toString()),
                            View.DragShadowBuilder(view),
                            tab.id,
                            0,
                        )
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    uiHandler.removeCallbacks(openMenu)
                    if (!dragging && !menuShown) view.performClick()
                    dragging = false
                    true
                }
                else -> false
            }
        }

        tile.setOnDragListener { view, event ->
            when (event.action) {
                DragEvent.ACTION_DRAG_STARTED -> true
                DragEvent.ACTION_DRAG_ENTERED -> {
                    if (draggingTabId != tab.id) view.alpha = 0.55f
                    true
                }
                DragEvent.ACTION_DRAG_EXITED -> {
                    view.alpha = 1f
                    true
                }
                DragEvent.ACTION_DROP -> {
                    val source = draggingTabId
                    draggingTabId = -1
                    view.alpha = 1f
                    if (source > 0 && source != tab.id) {
                        val group = groupTabs(source, tab.id)
                        if (group != null) {
                            toast("Создана группа «${group.name}»")
                            rebuild()
                            renderChips()
                        }
                    }
                    true
                }
                DragEvent.ACTION_DRAG_ENDED -> {
                    view.alpha = 1f
                    draggingTabId = -1
                    true
                }
                else -> false
            }
        }
    }

    private fun groupBlock(group: Group, dialog: Dialog, rebuild: () -> Unit): View {
        val block = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(10), dp(9), dp(10), dp(10))
            background = GradientDrawable().apply {
                cornerRadius = dp(19).toFloat()
                setColor(withAlpha(group.color, 0.12f))
                setStroke(dp(1), withAlpha(group.color, 0.42f))
            }
        }

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(11), dp(11)).apply { marginEnd = dp(8) }
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(group.color)
            }
        })
        val nameField = EditText(this).apply {
            setText(group.name)
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            setBackgroundColor(Color.TRANSPARENT)
            setSingleLine(true)
            setPadding(0, 0, dp(4), 0)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        nameField.setOnFocusChangeListener { _, hasFocus ->
            if (!hasFocus) commitGroupName(group, nameField)
        }
        nameField.setOnEditorActionListener { _, actionId, event ->
            val done = actionId == android.view.inputmethod.EditorInfo.IME_ACTION_DONE ||
                (event != null && event.keyCode == android.view.KeyEvent.KEYCODE_ENTER)
            if (done) {
                commitGroupName(group, nameField)
                nameField.clearFocus()
            }
            done
        }
        /* Страховка: имя сохраняется и без потери фокуса — через паузу после ввода. */
        nameField.addTextChangedListener(object : TextWatcher {
            private val saver = Runnable { commitGroupName(group, nameField) }
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(s: Editable?) {
                uiHandler.removeCallbacks(saver)
                uiHandler.postDelayed(saver, 600)
            }
        })
        head.addView(nameField)
        head.addView(TextView(this).apply {
            text = "${group.tabs.size}"
            textSize = 10f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(8).toFloat()
                setColor(withAlpha(group.color, 0.22f))
            }
            layoutParams = LinearLayout.LayoutParams(dp(22), dp(20)).apply { marginEnd = dp(6) }
        })
        head.addView(TextView(this).apply {
            text = "⋮"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            layoutParams = LinearLayout.LayoutParams(dp(30), dp(30))
            setOnClickListener { showGroupActions(group, dialog, rebuild) }
        })
        block.addView(head)

        val members = group.tabs.mapNotNull { id -> tabs.firstOrNull { it.id == id } }
        block.addView(tabGrid(members, dialog, rebuild))

        /* Перетаскивание вкладки в блок папки добавляет её в группу. */
        block.setOnDragListener { view, event ->
            when (event.action) {
                DragEvent.ACTION_DRAG_STARTED -> true
                DragEvent.ACTION_DRAG_ENTERED -> {
                    if (draggingTabId > 0) block.alpha = 0.7f
                    true
                }
                DragEvent.ACTION_DRAG_EXITED -> {
                    block.alpha = 1f
                    true
                }
                DragEvent.ACTION_DROP -> {
                    val source = draggingTabId
                    draggingTabId = -1
                    block.alpha = 1f
                    if (source > 0) {
                        addToGroup(source, group)
                        toast("Вкладка в группе «${group.name}»")
                        rebuild()
                        renderChips()
                    }
                    true
                }
                DragEvent.ACTION_DRAG_ENDED -> {
                    block.alpha = 1f
                    draggingTabId = -1
                    true
                }
                else -> false
            }
        }
        return block
    }

    private fun addToGroup(sourceId: Int, group: Group) {
        groups.filter { it.id != group.id }.forEach { it.tabs.remove(sourceId) }
        if (!group.tabs.contains(sourceId)) group.tabs.add(sourceId)
        groups.removeAll { it.tabs.isEmpty() }
        saveGroups()
    }

    private fun showGroupActions(group: Group, tabsDialog: Dialog, rebuild: () -> Unit) {
        val sheet = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(12), dp(16), dp(12))
            background = surface(20)
        }
        root.addView(TextView(this).apply {
            text = group.name
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        root.addView(TextView(this).apply {
            text = "Группа · ${group.tabs.size} вкладок"
            textSize = 10.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(2), 0, dp(8))
        })

        fun row(label: String, danger: Boolean = false, action: () -> Unit) {
            root.addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 13.5f
                setTextColor(getColor(if (danger) R.color.red else R.color.ink))
                setPadding(dp(8), dp(11), dp(8), dp(11))
                background = ripple()
                setOnClickListener {
                    sheet.dismiss()
                    action()
                }
            })
        }

        row("Дублировать все вкладки") {
            group.tabs.toList().forEach { id ->
                tabs.firstOrNull { it.id == id }?.let { createTab(tabUrlOrNull(it), select = false) }
            }
            rebuild()
            toast("Вкладки продублированы")
        }
        row("Добавить новую вкладку в группу") {
            val created = createTab(null)
            group.tabs.add(created.id)
            saveGroups()
            rebuild()
            toast("Добавлено в «${group.name}»")
        }
        row("Разгруппировать") {
            groups.remove(group)
            saveGroups()
            rebuild()
            renderChips()
            toast("Группа разгруппирована")
        }
        row("Закрыть группу", danger = true) {
            group.tabs.toList().forEach { id -> tabs.firstOrNull { it.id == id }?.let { closeTab(it) } }
            groups.remove(group)
            saveGroups()
            rebuild()
            renderChips()
        }

        sheet.setContentView(root)
        sheet.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        sheet.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(sheet)
        sheet.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.88f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun showTabActions(anchor: View, tab: Tab, dialog: Dialog, rebuild: () -> Unit) {
        val sheet = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(12))
            background = surface(20)
        }
        root.addView(TextView(this).apply {
            text = tab.title.ifBlank { "Вкладка" }
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        })
        root.addView(TextView(this).apply {
            text = if (isHome(tab.url)) "главная страница" else tab.url
            textSize = 10.5f
            setTextColor(getColor(R.color.muted))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, dp(2), 0, dp(6))
        })

        fun row(label: String, danger: Boolean = false, action: () -> Unit) {
            root.addView(TextView(this).apply {
                text = label
                textSize = 13.5f
                setTextColor(getColor(if (danger) R.color.red else R.color.ink))
                setPadding(dp(8), dp(11), dp(8), dp(11))
                background = ripple()
                setOnClickListener {
                    sheet.dismiss()
                    action()
                }
            })
        }

        row("Дублировать вкладку") { createTab(tabUrlOrNull(tab)) }
        row("Копировать адрес") { copyToClipboard(tab.url) }
        row("Обновить") { tab.webView.reload() }
        if (tab.url.startsWith("http")) {
            row(if (tab.translated) "Показать оригинал" else "Перевести на русский") {
                selectTab(tab)
                toggleTranslate()
            }
        }
        row(if (tab.url.startsWith("http") && bookmarks.any { it.url == tab.url }) "Убрать из закладок" else "В закладки") {
            selectTab(tab)
            toggleBookmark()
            rebuild()
        }
        if (groups.any { it.tabs.contains(tab.id) }) {
            row("Убрать из группы") {
                ungroupTab(tab.id)
                rebuild()
                renderChips()
            }
        }
        row("Объединить с другой вкладкой") {
            val other = tabs.firstOrNull { it.id != tab.id }
            if (other == null) {
                toast("Нужна ещё одна вкладка")
            } else {
                val group = groupTabs(tab.id, other.id)
                if (group != null) toast("Группа «${group.name}»")
                rebuild()
                renderChips()
            }
        }
        row("Закрыть вкладку", danger = true) { closeTab(tab) }

        sheet.setContentView(root)
        sheet.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        sheet.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(sheet)
        sheet.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.9f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun copyToClipboard(text: String) {
        if (text.isBlank()) {
            toast("Нечего копировать")
            return
        }
        val manager = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
        manager.setPrimaryClip(android.content.ClipData.newPlainText("Metrobrowser", text))
        toast("Адрес скопирован")
    }

    /* ── Полноэкранное меню ──────────────────────────────── */

    private val mobileUA: String
        get() = WebSettings.getDefaultUserAgent(this) + " Metrobrowser/$appVersion"

    private fun sectionLabel(text: String): TextView =
        TextView(this).apply {
            this.text = text
            textSize = 9.5f
            letterSpacing = 0.14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.muted))
            setPadding(dp(6), dp(14), 0, dp(6))
        }

    /* Панель нижней шторки: закруглены только верхние углы. */
    private fun sheetSurface(): GradientDrawable = GradientDrawable().apply {
        val r = dp(22).toFloat()
        setColor(getColor(R.color.panel))
        setStroke(dp(1), getColor(R.color.line))
        cornerRadii = floatArrayOf(r, r, r, r, 0f, 0f, 0f, 0f)
    }

    /* Показывает панель строго у нижнего края экрана: окно занимает весь
       экран, затемнение лежит под панелью, а сама панель выезжает снизу.
       Так шторка не может «зависнуть» посередине, как было у обычного
       плавающего Dialog. */
    private fun presentBottomSheet(dialog: Dialog, heightPx: Int, panel: View) {
        val host = FrameLayout(this)
        val scrim = View(this).apply {
            setBackgroundColor(0x66000000)
            setOnClickListener { dialog.dismiss() }
        }
        host.addView(
            scrim,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            ),
        )
        host.addView(
            panel,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                heightPx,
            ).apply { gravity = Gravity.BOTTOM },
        )
        dialog.setContentView(host)
        dialog.setCanceledOnTouchOutside(true)
        dialog.window?.apply {
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            setGravity(Gravity.TOP)
            setDimAmount(0f)
            setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        panel.translationY = heightPx.toFloat()
        dialog.setOnShowListener {
            panel.animate()
                .translationY(0f)
                .setDuration(260)
                .setInterpolator(android.view.animation.DecelerateInterpolator())
                .start()
        }
        safeShow(dialog)
        dialog.window?.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    }

    private fun sheetHandle(): View = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(dp(42), dp(4)).apply {
            gravity = Gravity.CENTER_HORIZONTAL
            bottomMargin = dp(10)
        }
        background = GradientDrawable().apply {
            cornerRadius = dp(2).toFloat()
            setColor(getColor(R.color.line))
        }
    }

    private fun sheetHeader(title: String, subtitle: String?, onClose: () -> Unit): View {
        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val texts = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        texts.addView(TextView(this@MainActivity).apply {
            text = title
            textSize = 21f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        if (!subtitle.isNullOrBlank()) texts.addView(TextView(this@MainActivity).apply {
            text = subtitle
            textSize = 11f
            setTextColor(getColor(R.color.muted))
        })
        head.addView(texts)
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34))
            background = rounded(R.color.soft, 11)
            setOnClickListener { onClose() }
        })
        return head
    }

    /* Квадратная иконка: во всём меню значки стоят в одинаковых квадратах. */
    private fun squareIcon(accent: Int, size: Int = 34): GradientDrawable =
        GradientDrawable().apply {
            cornerRadius = dp(9).toFloat()
            setColor(withAlpha(getColor(accent), if (isDarkMode()) 0.18f else 0.12f))
            setStroke(dp(1), withAlpha(getColor(accent), if (isDarkMode()) 0.32f else 0.24f))
            setSize(dp(size), dp(size))
        }

    private fun iconBox(iconRes: Int, accent: Int): View =
        FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(36), dp(36)).apply { marginEnd = dp(11) }
            background = squareIcon(accent, 36)
            addView(ImageView(this@MainActivity).apply {
                setImageResource(iconRes)
                imageTintList = ColorStateList.valueOf(getColor(accent))
                layoutParams = FrameLayout.LayoutParams(dp(19), dp(19)).apply { gravity = Gravity.CENTER }
            })
        }

    private fun menuCard(rows: List<View>): LinearLayout {
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = surface(19)
            setPadding(dp(4), dp(4), dp(4), dp(4))
        }
        rows.forEachIndexed { index, row ->
            if (index > 0) card.addView(divider())
            card.addView(row)
        }
        return card
    }

    private fun divider(): View = View(this).apply {
        layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 1).apply {
            marginStart = dp(54)
        }
        background = GradientDrawable().apply { setColor(withAlpha(getColor(R.color.line), 0.75f)) }
    }

    private fun menuRow(
        iconRes: Int,
        title: String,
        subtitle: String? = null,
        badge: String? = null,
        accent: Int = R.color.ink,
        trailing: View? = null,
        action: (() -> Unit)? = null,
    ): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(9), dp(9), dp(12), dp(9))
            background = ripple()
            if (action != null) setOnClickListener { action() }
        }
        row.addView(iconBox(iconRes, accent))
        val texts = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        texts.addView(TextView(this@MainActivity).apply {
            text = title
            textSize = 13.5f
            setTextColor(getColor(R.color.ink))
        })
        if (!subtitle.isNullOrBlank()) texts.addView(TextView(this@MainActivity).apply {
            text = subtitle
            textSize = 10.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(1), 0, 0)
        })
        row.addView(texts)
        if (badge != null) row.addView(TextView(this).apply {
            text = badge
            textSize = 9f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.red))
            setPadding(dp(7), dp(3), dp(7), dp(3))
            background = rounded(R.color.soft, 9)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { marginStart = dp(6) }
        })
        if (trailing != null) {
            row.addView(trailing, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { marginStart = dp(8) })
        } else if (action != null) {
            row.addView(TextView(this).apply {
                text = "›"
                textSize = 17f
                setTextColor(getColor(R.color.muted))
                setPadding(dp(6), 0, dp(2), 0)
            })
        }
        return row
    }

    private fun toggleSwitch(initial: Boolean, onChange: (Boolean) -> Unit): View {
        var state = initial
        val track = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(44), dp(26))
            setPadding(dp(3), dp(3), dp(3), dp(3))
        }
        fun paint() {
            track.background = GradientDrawable().apply {
                cornerRadius = dp(13).toFloat()
                setColor(getColor(if (state) R.color.green else R.color.line))
            }
            track.removeAllViews()
            track.addView(View(this).apply {
                layoutParams = FrameLayout.LayoutParams(dp(20), dp(20)).apply {
                    gravity = if (state) Gravity.END else Gravity.START
                }
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(getColor(R.color.panel))
                }
            })
        }
        paint()
        track.setOnClickListener {
            state = !state
            paint()
            track.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
            onChange(state)
        }
        return track
    }

    private fun toggleRow(
        iconRes: Int,
        title: String,
        subtitle: String?,
        initial: Boolean,
        accent: Int = R.color.ink,
        onChange: (Boolean) -> Unit,
    ): View {
        val control = toggleSwitch(initial, onChange)
        val row = menuRow(iconRes, title, subtitle, accent = accent, trailing = control)
        row.setOnClickListener { control.performClick() }
        return row
    }

    /* ── Metro AI (Android) ────────────────────────────────
       Выделили текст на странице — над контентом появляется кнопка Metro AI.
       Работает на устройстве, без отправки текста на сервер. */

    private fun createMetroAiChip() {
        val chip = TextView(this).apply {
            text = "✨ Metro AI"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.panel))
            setPadding(dp(16), dp(9), dp(16), dp(9))
            background = GradientDrawable().apply {
                cornerRadius = dp(22).toFloat()
                colors = intArrayOf(getColor(R.color.violet), getColor(R.color.indigo))
                orientation = GradientDrawable.Orientation.LEFT_RIGHT
            }
            elevation = dp(8).toFloat()
            visibility = View.GONE
            setOnClickListener {
                hideKeyboard()
                showMetroAi(selectedText)
            }
        }
        webContainer.addView(
            chip,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply {
                gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                bottomMargin = dp(18)
            },
        )
        metroAiChip = chip
    }

    private inner class MetroBridge(private val tabId: Int) {
        @android.webkit.JavascriptInterface
        fun selection(text: String) {
            uiHandler.post { onMetroSelection(tabId, text) }
        }
    }

    private fun onMetroSelection(tabId: Int, text: String) {
        if (tabId != activeId) return
        val value = text.trim()
        if (value.isEmpty()) {
            selectedText = ""
            metroAiChip?.visibility = View.GONE
            return
        }
        if (value.length > 6000) return
        selectedText = value
        val chip = metroAiChip ?: return
        if (chip.visibility != View.VISIBLE) {
            chip.visibility = View.VISIBLE
            chip.alpha = 0f
            chip.animate().alpha(1f).setDuration(160).start()
        }
    }

    private fun showMetroAi(initial: String) {
        val dialog = Dialog(this, R.style.MetroSheetWindow)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(15), dp(9), dp(15), dp(16))
            background = surface(26)
        }
        root.addView(sheetHandle())
        root.addView(sheetHeader("Metro AI", "настоящая нейросеть: переписывает текст целиком") { dialog.dismiss() })

        val input = EditText(this).apply {
            setText(initial)
            hint = "Вставьте или напишите текст"
            textSize = 14f
            minLines = 5
            maxLines = 9
            gravity = Gravity.TOP
            setTextColor(getColor(R.color.ink))
            setHintTextColor(getColor(R.color.muted))
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = rounded(R.color.soft, 15)
        }
        root.addView(
            input,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(10) },
        )

        val status = TextView(this).apply {
            text = "Выберите действие — Metro AI подумает и вернёт готовый текст"
            textSize = 11f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(8), 0, 0)
        }
        root.addView(status)

        val output = TextView(this).apply {
            textSize = 13.5f
            setTextColor(getColor(R.color.ink))
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = rounded(R.color.soft, 15)
            setTextIsSelectable(true)
            visibility = View.GONE
        }
        root.addView(
            output,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(8) },
        )

        var busy = false
        var hasResult = false

        lateinit var applyBtn: TextView
        lateinit var copyBtn: TextView

        fun runTask(task: String) {
            if (busy) return
            val text = input.text.toString().trim()
            if (text.isEmpty()) {
                toast("Введите текст")
                input.requestFocus()
                return
            }
            busy = true
            hasResult = false
            applyBtn.isEnabled = false
            applyBtn.alpha = 0.5f
            output.visibility = View.VISIBLE
            output.text = "Metro AI думает…"
            status.text = "Запрос к нейросети"
            Thread {
                val reply = MetroAi.ask(task, text)
                runOnUiThread {
                    busy = false
                    if (reply.ok) {
                        output.text = reply.text
                        status.text = "Готово · нажмите «Заменить», чтобы вставить текст в поле"
                        hasResult = true
                        applyBtn.isEnabled = true
                        applyBtn.alpha = 1f
                    } else {
                        output.text = "Не получилось получить ответ. Проверьте интернет и попробуйте ещё раз."
                        status.text = reply.error
                    }
                }
            }.start()
        }

        val actions = listOf(
            "Улучшить" to "improve",
            "Исправить" to "fix",
            "Сократить" to "shorten",
            "Официально" to "official",
            "Дружелюбно" to "friendly",
        )
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(10), 0, 0)
        }
        actions.forEachIndexed { index, pair ->
            row.addView(TextView(this).apply {
                text = pair.first
                textSize = 11f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.ink))
                setPadding(dp(3), dp(10), dp(3), dp(10))
                background = rounded(R.color.soft, 13)
                setOnClickListener { runTask(pair.second) }
            }, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                if (index < actions.size - 1) marginEnd = dp(5)
            })
        }
        root.addView(row)

        val foot = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(8), 0, 0)
        }
        applyBtn = TextView(this).apply {
            text = "Заменить"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(11), 0, dp(11))
            background = rounded(R.color.ink, 13)
            isEnabled = false
            alpha = 0.5f
            setOnClickListener {
                if (!hasResult) {
                    toast("Сначала получите ответ Metro AI")
                    return@setOnClickListener
                }
                input.setText(output.text.toString())
                input.setSelection(input.text.length)
                toast("Текст заменён")
            }
        }
        copyBtn = TextView(this).apply {
            text = "Копировать"
            textSize = 12f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(11), 0, dp(11))
            background = rounded(R.color.soft, 13)
            setOnClickListener {
                if (!hasResult) {
                    toast("Сначала получите ответ Metro AI")
                    return@setOnClickListener
                }
                copyToClipboard(output.text.toString())
                toast("Скопировано")
            }
        }
        foot.addView(
            applyBtn,
            LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) },
        )
        foot.addView(copyBtn, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        root.addView(foot)

        root.addView(TextView(this).apply {
            text = "Текст отправляется в нейросеть по HTTPS. Не вставляйте пароли и коды."
            textSize = 9.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(8), 0, 0)
        })

        root.background = sheetSurface()
        presentBottomSheet(
            dialog,
            (resources.displayMetrics.heightPixels * 0.66f).toInt(),
            root,
        )
    }


    /* ── Аккаунт (Firebase REST) ─────────────────────────── */

    private fun loadAccount() {
        accountToken = prefs.getString("acc_token", "").orEmpty()
        accountRefresh = prefs.getString("acc_refresh", "").orEmpty()
        accountEmail = prefs.getString("acc_email", "").orEmpty()
        accountUid = prefs.getString("acc_uid", "").orEmpty()
        accountVerified = prefs.getBoolean("acc_verified", false)
        accountName = prefs.getString("acc_name", "").orEmpty()
        accountAvatar = prefs.getString("acc_avatar", "").orEmpty()
        accountPhoto = prefs.getString("acc_photo", "").orEmpty()
        if (accountRefresh.isNotBlank()) refreshAccountState()
    }

    private fun saveAccount(email: String, token: String, refresh: String, uid: String, verified: Boolean) {
        accountEmail = email
        accountToken = token
        accountRefresh = refresh
        accountUid = uid
        accountVerified = verified
        prefs.edit()
            .putString("acc_token", token)
            .putString("acc_refresh", refresh)
            .putString("acc_email", email)
            .putString("acc_uid", uid)
            .putBoolean("acc_verified", verified)
            .apply()
    }

    private fun clearAccount() {
        accountToken = ""
        accountRefresh = ""
        accountEmail = ""
        accountUid = ""
        accountVerified = false
        accountName = ""
        accountAvatar = ""
        accountPhoto = ""
        prefs.edit()
            .remove("acc_token")
            .remove("acc_refresh")
            .remove("acc_email")
            .remove("acc_uid")
            .remove("acc_verified")
            .remove("acc_name")
            .remove("acc_avatar")
            .remove("acc_photo")
            .apply()
    }

    private fun accountTitle(): String {
        if (accountToken.isBlank()) return "Гость"
        val name = accountName.ifBlank { accountEmail.substringBefore("@") }.ifBlank { "друг" }
        return "Здравствуйте, $name"
    }


    private fun accountSubtitle(): String = when {
        accountToken.isBlank() -> "Войти в аккаунт"
        accountVerified -> "аккаунт подтверждён"
        else -> "подтвердите e-mail"
    }

    private fun refreshAccountState() {
        val token = accountToken
        val refresh = accountRefresh
        if (token.isBlank() && refresh.isBlank()) return
        Thread {
            var result = if (token.isNotBlank()) FirebaseAccount.lookup(token) else FirebaseAccount.Result(false, null)
            var activeToken = token
            if (!result.ok && refresh.isNotBlank()) {
                val refreshed = FirebaseAccount.refresh(refresh)
                val newToken = refreshed.body?.optString("id_token").orEmpty()
                if (refreshed.ok && newToken.isNotBlank()) {
                    activeToken = newToken
                    result = FirebaseAccount.lookup(newToken)
                }
            }
            if (result.ok) {
                val user = result.body?.optJSONArray("users")?.optJSONObject(0)
                val verified = user?.optBoolean("emailVerified", false) ?: accountVerified
                val email = user?.optString("email").orEmpty().ifBlank { accountEmail }
                val profile = FirebaseAccount.loadProfile(activeToken, accountUid)
                val name = profile.body?.optString("name").orEmpty().ifBlank { accountName }
                val avatar = profile.body?.optString("avatar").orEmpty().ifBlank { accountAvatar }
                runOnUiThread {
                    saveAccount(email, activeToken, accountRefresh, accountUid, verified)
                    saveProfileLocal(name, avatar)
                }
            }
        }.start()
    }

    private fun field(hint: String, password: Boolean = false): EditText =
        EditText(this).apply {
            this.hint = hint
            textSize = 14f
            setTextColor(getColor(R.color.ink))
            setHintTextColor(getColor(R.color.muted))
            setPadding(dp(12), dp(11), dp(12), dp(11))
            background = rounded(R.color.soft, 14)
            inputType = if (password) {
                android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
            } else {
                android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            }
        }

    private fun primaryButton(label: String, action: () -> Unit): TextView =
        TextView(this).apply {
            text = label
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(13), 0, dp(13))
            background = rounded(R.color.ink, 14)
            setOnClickListener { action() }
        }

    private fun saveProfileLocal(name: String, avatar: String) {
        accountName = name
        accountAvatar = avatar
        prefs.edit().putString("acc_name", name).putString("acc_avatar", avatar).apply()
    }

    private fun avatarGlyph(): String = accountAvatar.ifBlank { "M" }

    private fun showAccountSheet() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(15), dp(9), dp(15), dp(18))
            background = surface(26)
        }
        root.addView(sheetHandle())
        root.addView(sheetHeader("Аккаунт", "Metrobrowser ID") { dialog.dismiss() })

        if (accountToken.isNotBlank()) {
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(12), dp(12), dp(12), dp(12))
                background = rounded(R.color.soft, 18)
            }
            val cardAvatar = avatarView(48, if (accountAvatar.isBlank()) 18f else 23f)
            cardAvatar.layoutParams = LinearLayout.LayoutParams(dp(48), dp(48)).apply { marginEnd = dp(12) }
            card.addView(cardAvatar)
            val texts = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            texts.addView(TextView(this).apply {
                text = accountTitle()
                textSize = 15f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(getColor(R.color.ink))
            })
            texts.addView(TextView(this).apply {
                text = accountEmail
                textSize = 10.5f
                setTextColor(getColor(R.color.muted))
            })
            texts.addView(TextView(this).apply {
                text = if (accountVerified) "e-mail подтверждён" else "подтвердите e-mail"
                textSize = 10.5f
                setTextColor(if (accountVerified) getColor(R.color.green) else getColor(R.color.amber))
            })
            card.addView(texts)
            root.addView(
                card,
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    .apply { topMargin = dp(10) },
            )
            root.addView(menuRow(R.drawable.ic_key, "Сменить пароль", "нужен старый пароль") {
                dialog.dismiss()
                showChangePassword()
            })
            root.addView(menuRow(R.drawable.ic_star, "Сменить аватар", "эмодзи или своё фото") {
                dialog.dismiss()
                showAvatarPicker()
            })
            if (!accountVerified) {
                root.addView(menuRow(R.drawable.ic_globe, "Подтвердить e-mail", "пришлём письмо ещё раз") {
                    Thread {
                        val sent = FirebaseAccount.sendVerification(accountToken)
                        runOnUiThread {
                            toast(if (sent.ok) "Письмо отправлено" else sent.error)
                            if (sent.ok) dialog.dismiss()
                        }
                    }.start()
                })
            }
            root.addView(menuRow(R.drawable.ic_trash, "Удалить аккаунт", accent = R.color.red) {
                dialog.dismiss()
                confirmDeleteAccount()
            })
            root.addView(menuRow(R.drawable.ic_globe, "Выйти") {
                clearAccount()
                toast("Вы вышли")
                dialog.dismiss()
            })
        } else {
            var registerMode = false
            val avatarChoices = listOf("🦕", "🤖", "🚇", "🐱", "🚀", "🦊", "🐼", "🦉")
            var pickedAvatar = avatarChoices.random()

            root.addView(TextView(this).apply {
                text = "Давайте познакомимся"
                textSize = 15f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(getColor(R.color.ink))
                setPadding(0, dp(10), 0, dp(2))
            })
            root.addView(TextView(this).apply {
                text = "Metrobrowser ID — один аккаунт на всех устройствах: закладки, пароли и настройки."
                textSize = 11.5f
                setTextColor(getColor(R.color.muted))
                setPadding(0, 0, 0, dp(4))
            })

            val tabs = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(8), 0, dp(2))
            }
            fun paintTab(view: TextView, active: Boolean) {
                view.background = if (active) rounded(R.color.ink, 12) else rounded(R.color.soft, 12)
                view.setTextColor(if (active) getColor(R.color.panel) else getColor(R.color.muted))
            }
            fun tabView(label: String): TextView = TextView(this).apply {
                text = label
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setPadding(0, dp(10), 0, dp(10))
            }
            val loginTab = tabView("Вход")
            val registerTab = tabView("Регистрация")
            tabs.addView(loginTab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(6)
            })
            tabs.addView(registerTab, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
            root.addView(tabs)

            val nameEdit = field("Имя")
            val avatarsRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(6), 0, 0)
            }
            val avatarChips = mutableListOf<TextView>()
            avatarChoices.forEachIndexed { index, emoji ->
                val chip = TextView(this).apply {
                    text = emoji
                    textSize = 17f
                    gravity = Gravity.CENTER
                    setPadding(0, dp(5), 0, dp(5))
                    background = if (emoji == pickedAvatar) rounded(R.color.violet, 12) else rounded(R.color.soft, 12)
                    setOnClickListener {
                        pickedAvatar = emoji
                        avatarChips.forEach { it.background = rounded(R.color.soft, 12) }
                        background = rounded(R.color.violet, 12)
                    }
                }
                avatarChips.add(chip)
                avatarsRow.addView(chip, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (index < avatarChoices.size - 1) marginEnd = dp(4)
                })
            }
            val nameBlock = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                addView(nameEdit, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
                addView(TextView(this@MainActivity).apply {
                    text = "Аватар — по желанию"
                    textSize = 10.5f
                    setTextColor(getColor(R.color.muted))
                    setPadding(0, dp(9), 0, 0)
                })
                addView(avatarsRow)
            }
            root.addView(
                nameBlock,
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    .apply { topMargin = dp(8) },
            )

            val email = field("E-mail")
            val pass = field("Пароль", password = true)
            val note = TextView(this).apply {
                text = ""
                textSize = 11f
                setTextColor(getColor(R.color.muted))
                setPadding(0, dp(7), 0, 0)
            }

            fun submit() {
                val mail = email.text.toString().trim()
                val password = pass.text.toString()
                val name = nameEdit.text.toString().trim()
                if (registerMode && name.isEmpty()) {
                    note.text = "Укажите имя — оно будет видно в браузере"
                    return
                }
                if (!android.util.Patterns.EMAIL_ADDRESS.matcher(mail).matches()) {
                    note.text = "Введите корректный e-mail"
                    return
                }
                if (password.length < 6) {
                    note.text = "Пароль минимум 6 символов"
                    return
                }
                val registering = registerMode
                note.text = "Подключаемся…"
                Thread {
                    val result = if (registering) FirebaseAccount.signUp(mail, password) else FirebaseAccount.signIn(mail, password)
                    val body = result.body
                    if (!result.ok || body == null) {
                        runOnUiThread { note.text = result.error }
                        return@Thread
                    }
                    val token = body.optString("idToken")
                    val refresh = body.optString("refreshToken")
                    val uid = body.optString("localId")
                    if (registering) {
                        FirebaseAccount.saveProfile(token, uid, mail, name.ifBlank { mail.substringBefore("@") }, pickedAvatar)
                        val sent = FirebaseAccount.sendVerification(token)
                        runOnUiThread {
                            saveAccount(mail, token, refresh, uid, false)
                            saveProfileLocal(name.ifBlank { mail.substringBefore("@") }, pickedAvatar)
                            note.text = if (sent.ok) {
                                "Аккаунт создан. Письмо отправлено — подтвердите e-mail."
                            } else {
                                "Аккаунт создан. ${sent.error}"
                            }
                        }
                        repeat(60) {
                            Thread.sleep(4000)
                            val look = FirebaseAccount.lookup(token)
                            val verified = look.body?.optJSONArray("users")?.optJSONObject(0)
                                ?.optBoolean("emailVerified", false) ?: false
                            if (verified) {
                                runOnUiThread {
                                    saveAccount(mail, token, refresh, uid, true)
                                    toast("E-mail подтверждён, вход выполнен")
                                    dialog.dismiss()
                                }
                                return@Thread
                            }
                        }
                    } else {
                        val look = FirebaseAccount.lookup(token)
                        val verified = look.body?.optJSONArray("users")?.optJSONObject(0)
                            ?.optBoolean("emailVerified", false) ?: false
                        val profile = FirebaseAccount.loadProfile(token, uid)
                        val name = profile.body?.optString("name").orEmpty().ifBlank { mail.substringBefore("@") }
                        val avatar = profile.body?.optString("avatar").orEmpty()
                        runOnUiThread {
                            saveAccount(mail, token, refresh, uid, verified)
                            saveProfileLocal(name, avatar)
                            toast("Вход выполнен")
                            dialog.dismiss()
                        }
                    }
                }.start()
            }

            val action = primaryButton("Войти") { submit() }

            fun applyMode(register: Boolean) {
                registerMode = register
                paintTab(loginTab, !register)
                paintTab(registerTab, register)
                nameBlock.visibility = if (register) View.VISIBLE else View.GONE
                action.text = if (register) "Создать аккаунт" else "Войти"
                note.text = ""
            }
            loginTab.setOnClickListener { applyMode(false) }
            registerTab.setOnClickListener { applyMode(true) }
            applyMode(false)

            root.addView(email, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(10) })
            root.addView(pass, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(8) })
            root.addView(note)
            root.addView(action, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(10) })

            root.addView(TextView(this).apply {
                text = "Забыли пароль? Прислать письмо со ссылкой"
                textSize = 11.5f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.violet))
                setPadding(0, dp(12), 0, 0)
                setOnClickListener {
                    val mail = email.text.toString().trim()
                    if (!android.util.Patterns.EMAIL_ADDRESS.matcher(mail).matches()) {
                        note.text = "Сначала введите e-mail"
                        return@setOnClickListener
                    }
                    note.text = "Отправляем письмо…"
                    Thread {
                        val sent = FirebaseAccount.sendReset(mail)
                        runOnUiThread {
                            note.text = if (sent.ok) "Письмо отправлено на $mail" else sent.error
                        }
                    }.start()
                }
            })
            root.addView(TextView(this).apply {
                text = "Пропустить"
                textSize = 12f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.muted))
                setPadding(0, dp(10), 0, 0)
                setOnClickListener { dialog.dismiss() }
            })
        }

        val scroll = ScrollView(this)
        scroll.addView(root)
        dialog.setContentView(scroll)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setGravity(Gravity.BOTTOM)
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels - dp(16)).coerceAtLeast(dp(280)),
            (resources.displayMetrics.heightPixels * 0.74f).toInt(),
        )
    }

    private fun showChangePassword() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(14), dp(18), dp(18))
            background = surface(24)
        }
        root.addView(sheetHeader("Сменить пароль", "старый пароль обязателен") { dialog.dismiss() })
        val oldField = field("Старый пароль", password = true)
        root.addView(
            oldField,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(12) },
        )
        val newField = field("Новый пароль", password = true)
        root.addView(
            newField,
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(8) },
        )
        val note = TextView(this).apply {
            text = "Если старый пароль забыт, выйдите и нажмите «Забыли пароль?»"
            textSize = 10.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(8), 0, 0)
        }
        root.addView(note)
        root.addView(
            primaryButton("Сохранить") {
                val old = oldField.text.toString()
                val next = newField.text.toString()
                if (old.isEmpty()) {
                    note.text = "Введите старый пароль"
                    return@primaryButton
                }
                if (next.length < 6) {
                    note.text = "Новый пароль минимум 6 символов"
                    return@primaryButton
                }
                note.text = "Проверяем старый пароль…"
                Thread {
                    val check = FirebaseAccount.signIn(accountEmail, old)
                    if (!check.ok) {
                        runOnUiThread { note.text = check.error }
                        return@Thread
                    }
                    val result = FirebaseAccount.changePassword(accountToken, next)
                    runOnUiThread {
                        if (result.ok) {
                            result.body?.optString("idToken")?.takeIf { it.isNotBlank() }?.let {
                                saveAccount(accountEmail, it, accountRefresh, accountUid, accountVerified)
                            }
                            toast("Пароль изменён")
                            dialog.dismiss()
                        } else {
                            note.text = result.error
                        }
                    }
                }.start()
            },
            LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                .apply { topMargin = dp(12) },
        )
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels - dp(40)).coerceAtLeast(dp(260)),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }


    private fun confirmDeleteAccount() {
        android.app.AlertDialog.Builder(this)
            .setTitle("Удалить аккаунт?")
            .setMessage("Аккаунт и данные входа будут удалены безвозвратно.")
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Удалить") { _, _ ->
                Thread {
                    val result = FirebaseAccount.deleteAccount(accountToken)
                    runOnUiThread {
                        if (result.ok || result.error.contains("Сессия истекла")) {
                            clearAccount()
                            toast("Аккаунт удалён")
                        } else {
                            toast(result.error)
                        }
                    }
                }.start()
            }
            .show()
    }

    private fun showMainMenu() {
        val dialog = Dialog(this, R.style.MetroSheetWindow)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(18), dp(18), dp(20))
            background = drawerSurface()
        }

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val headAvatar = avatarView(42, if (accountToken.isNotBlank() && accountAvatar.isNotBlank()) 22f else 19f)
        headAvatar.layoutParams = LinearLayout.LayoutParams(dp(42), dp(42)).apply { marginEnd = dp(11) }
        head.addView(headAvatar)
        val titles = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        titles.addView(TextView(this@MainActivity).apply {
            text = accountTitle()
            textSize = 19f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        titles.addView(TextView(this@MainActivity).apply {
            text = accountSubtitle()
            textSize = 10.5f
            setTextColor(getColor(R.color.muted))
        })
        head.addView(titles)
        head.setOnClickListener {
            dialog.dismiss()
            showAccountSheet()
        }
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34))
            background = rounded(R.color.soft, 11)
            setOnClickListener { dialog.dismiss() }
        })
        root.addView(head)

        /* Обновление: в самом верху меню — заметная строка, а не спрятанный пункт. */
        if (updateAvailable) {
            val banner = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(14), dp(11), dp(12), dp(11))
                background = GradientDrawable().apply {
                    cornerRadius = dp(16).toFloat()
                    colors = intArrayOf(
                        withAlpha(getColor(R.color.red), 0.16f),
                        withAlpha(getColor(R.color.amber), 0.12f),
                    )
                    orientation = GradientDrawable.Orientation.LEFT_RIGHT
                    setStroke(dp(1), withAlpha(getColor(R.color.red), 0.3f))
                }
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                ).apply { topMargin = dp(8) }
            }
            val texts = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            }
            texts.addView(TextView(this@MainActivity).apply {
                text = "Вышло обновление"
                textSize = 13.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(getColor(R.color.ink))
            })
            texts.addView(TextView(this@MainActivity).apply {
                text = latestVersionName.ifBlank { "Metrobrowser" } + " · Metroharta Corporation"
                textSize = 10.5f
                setTextColor(getColor(R.color.muted))
            })
            banner.addView(texts)
            banner.addView(TextView(this).apply {
                text = "Обновиться"
                textSize = 11.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.panel))
                setPadding(dp(13), dp(8), dp(13), dp(8))
                background = GradientDrawable().apply {
                    cornerRadius = dp(11).toFloat()
                    colors = intArrayOf(getColor(R.color.red), getColor(R.color.amber))
                    orientation = GradientDrawable.Orientation.LEFT_RIGHT
                }
                setOnClickListener {
                    dialog.dismiss()
                    showUpdateCenter()
                }
            })
            root.addView(banner)
        }

        /* Каждый пункт меню — квадрат: иконка сверху, подпись снизу. */
        fun tileRow(items: List<View>) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(6), 0, 0)
            }
            items.forEachIndexed { index, tile ->
                tile.layoutParams = LinearLayout.LayoutParams(
                    0,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    1f,
                ).apply { if (index < items.size - 1) marginEnd = dp(6) }
                row.addView(tile)
            }
            root.addView(row)
        }

        fun tile(iconRes: Int, label: String, accent: Int, dot: Boolean = false, action: () -> Unit): View {
            val box = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(0, dp(11), 0, dp(9))
                background = surface(16)
                setOnClickListener { action() }
            }
            val iconWrap = FrameLayout(this).apply {
                layoutParams = LinearLayout.LayoutParams(dp(38), dp(38))
                background = squareIcon(accent, 38)
            }
            iconWrap.addView(ImageView(this).apply {
                setImageResource(iconRes)
                imageTintList = ColorStateList.valueOf(getColor(accent))
                layoutParams = FrameLayout.LayoutParams(dp(20), dp(20)).apply { gravity = Gravity.CENTER }
            })
            if (dot) {
                iconWrap.addView(View(this).apply {
                    layoutParams = FrameLayout.LayoutParams(dp(8), dp(8)).apply {
                        gravity = Gravity.TOP or Gravity.END
                    }
                    background = GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setColor(getColor(R.color.red))
                    }
                })
            }
            box.addView(iconWrap)
            box.addView(TextView(this).apply {
                text = label
                textSize = 9.5f
                maxLines = 1
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.muted))
                setPadding(0, dp(5), 0, 0)
            })
            return box
        }

        root.addView(sectionLabel("ЧАСТО ИСПОЛЬЗУЕТСЯ"))
        tileRow(
            listOf(
                tile(R.drawable.ic_plus, "Новая", R.color.ink) { dialog.dismiss(); createTab(null) },
                tile(R.drawable.ic_text, "Стиль", R.color.violet) { dialog.dismiss(); showCustomize() },
                tile(R.drawable.ic_square_tabs, "Вкладки", R.color.ink) { dialog.dismiss(); showTabs() },
                tile(R.drawable.ic_history, "История", R.color.blue) { dialog.dismiss(); showHistory() },
                tile(R.drawable.ic_star, "Закладки", R.color.amber) { dialog.dismiss(); showBookmarks() },
            ),
        )
        root.addView(sectionLabel("ИНСТРУМЕНТЫ"))
        tileRow(
            listOf(
                tile(R.drawable.ic_download, "Загрузки", R.color.green) { dialog.dismiss(); showDownloadCenter() },
                tile(R.drawable.ic_share, "Поделиться", R.color.indigo) { dialog.dismiss(); sharePage() },
                tile(R.drawable.ic_incognito, "Инкогнито", R.color.violet) { dialog.dismiss(); openIncognito() },
                tile(R.drawable.ic_text, "Metro AI", R.color.red) { dialog.dismiss(); showMetroAi("") },
                tile(
                    R.drawable.ic_settings,
                    "Параметры",
                    R.color.muted,
                    dot = updateAvailable,
                ) { dialog.dismiss(); showSettings() },
            ),
        )
        root.addView(sectionLabel("НАСТРОЙКИ И ДАННЫЕ"))
        val lastRow = mutableListOf<View>()
        lastRow.add(tile(R.drawable.ic_trash, "Удалить данные", R.color.red) { dialog.dismiss(); showClearData() })
        lastRow.add(tile(R.drawable.ic_globe, "Найти", R.color.muted) { dialog.dismiss(); showFind() })
        if (activeTab?.url?.startsWith("http") == true) {
            lastRow.add(
                tile(R.drawable.ic_translate, "Перевод", R.color.amber) {
                    dialog.dismiss()
                    toggleTranslate()
                },
            )
        }
        lastRow.add(tile(R.drawable.ic_key, "Пароли", R.color.violet) {
            dialog.dismiss()
            createTab("file:///android_asset/vault.html")
        })
        tileRow(lastRow)

        /* Версия в подвале открывает «О браузере»: плитка освобождена
           под менеджер паролей. */
        root.addView(TextView(this).apply {
            text = "Metrobrowser $appVersion · MetroSearch · данные остаются на устройстве"
            textSize = 9.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(14), 0, 0)
            setOnClickListener { dialog.dismiss(); showAbout() }
        })

        /* Меню — настоящая нижняя шторка: панель всегда у нижнего края
           экрана, с ручкой сверху и закруглёнными верхними углами.
           Боковая панель справа остаётся только в версии для ПК. */
        root.background = null
        root.addView(sheetHandle(), 0)
        val scroll = ScrollView(this).apply {
            isFillViewport = true
            addView(root)
            background = sheetSurface()
        }
        presentBottomSheet(
            dialog,
            minOf((resources.displayMetrics.heightPixels * 0.88f).toInt(), dp(760)),
            scroll,
        )
    }

    /* ── Аватар ─────────────────────────────────────────── */

    private fun avatarView(size: Int, emojiSize: Float): View {
        val holder = FrameLayout(this)
        holder.background = rounded(R.color.soft, 16)
        val bitmap = accountPhotoBitmap()
        if (bitmap != null) {
            holder.addView(ImageView(this).apply {
                setImageBitmap(bitmap)
                scaleType = ImageView.ScaleType.CENTER_CROP
                layoutParams = FrameLayout.LayoutParams(dp(size), dp(size))
            })
        } else {
            holder.addView(TextView(this).apply {
                text = if (accountToken.isNotBlank()) avatarGlyph() else "M"
                textSize = emojiSize
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.ink))
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
            })
        }
        return holder
    }

    private fun accountPhotoBitmap(): Bitmap? {
        if (accountPhoto.isBlank()) return null
        return try {
            val raw = accountPhoto.substringAfter(",", accountPhoto)
            val bytes = Base64.decode(raw, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (error: Exception) {
            null
        }
    }

    private fun showAvatarPicker() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(24)
        }
        root.addView(sheetHeader("Аватар", "Metro ID") { dialog.dismiss() })

        if (accountPhoto.isNotBlank()) {
            val preview = accountPhotoBitmap()
            if (preview != null) {
                root.addView(ImageView(this).apply {
                    setImageBitmap(preview)
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    layoutParams = LinearLayout.LayoutParams(dp(84), dp(84)).apply {
                        gravity = Gravity.CENTER_HORIZONTAL
                        topMargin = dp(6)
                        bottomMargin = dp(10)
                    }
                    background = rounded(R.color.soft, 20)
                })
            }
        }

        val choices = listOf("🦕", "🤖", "🚇", "🐱", "🚀", "🦊", "🐼", "🦉")
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        choices.forEachIndexed { index, emoji ->
            val chip = TextView(this).apply {
                text = emoji
                textSize = 21f
                gravity = Gravity.CENTER
                setPadding(0, dp(8), 0, dp(8))
                background = rounded(if (emoji == accountAvatar) R.color.soft else R.color.panel, 14)
                setOnClickListener {
                    accountAvatar = emoji
                    accountPhoto = ""
                    prefs.edit().putString("acc_photo", "").apply()
                    saveProfileLocal(accountName, emoji)
                    pushAvatar(emoji, "")
                    toast("Аватар обновлён")
                    renderChips()
                    dialog.dismiss()
                }
            }
            row.addView(
                chip,
                LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (index < choices.size - 1) marginEnd = dp(4)
                },
            )
        }
        root.addView(row)

        root.addView(menuRow(R.drawable.ic_share, "Загрузить фото", "сожмём до 180×180") {
            dialog.dismiss()
            pickAccountPhoto()
        })
        if (accountPhoto.isNotBlank()) {
            root.addView(menuRow(R.drawable.ic_trash, "Убрать фото", accent = R.color.red) {
                accountPhoto = ""
                prefs.edit().putString("acc_photo", "").apply()
                pushAvatar(accountAvatar, "")
                toast("Фото убрано")
                renderChips()
                dialog.dismiss()
            })
        }

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun pushAvatar(avatar: String, photo: String) {
        if (accountToken.isBlank() || accountUid.isBlank()) {
            toast("Войдите, чтобы сохранить профиль")
            return
        }
        Thread {
            FirebaseAccount.saveProfile(
                accountToken,
                accountUid,
                accountEmail,
                accountName.ifBlank { accountEmail.substringBefore("@") },
                avatar,
            )
            if (photo.isNotBlank()) FirebaseAccount.saveProfilePhoto(accountToken, accountUid, photo)
            runOnUiThread { toast("Профиль сохранён") }
        }.start()
    }

    private fun pickAccountPhoto() {
        val intent = Intent(Intent.ACTION_GET_CONTENT).apply { type = "image/*" }
        try {
            startActivityForResult(intent, PHOTO_PICK)
        } catch (error: Exception) {
            toast("Не удалось открыть галерею")
        }
    }

    /* ── Кастомизация ───────────────────────────────────── */

    private fun showCustomize() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(12), dp(18), dp(18))
            background = surface(24)
        }
        root.addView(sheetHeader("Кастомизация", "цвет, градиент и фон") { dialog.dismiss() })

        root.addView(sectionLabel("ЦВЕТ"))
        val presets = listOf(
            "Метро" to "#D8321F", "Океан" to "#0F7BD6", "Ночь" to "#7B6CFF",
            "Лес" to "#1F8A53", "Сакура" to "#E8547F", "Закат" to "#F2622E",
            "Лаванда" to "#8A6CF0", "Кибер" to "#F51D8C", "Кофе" to "#8A5A34",
            "Арктика" to "#3F8FD6",
        )
        presets.chunked(5).forEach { chunk ->
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            chunk.forEachIndexed { index, pair ->
                val color = try {
                    Color.parseColor(pair.second)
                } catch (error: Exception) {
                    getColor(R.color.red)
                }
                val chip = TextView(this).apply {
                    text = pair.first
                    textSize = 9.5f
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setTextColor(Color.WHITE)
                    setPadding(0, dp(10), 0, dp(10))
                    background = GradientDrawable().apply {
                        cornerRadius = dp(12).toFloat()
                        setColor(color)
                    }
                    setOnClickListener {
                        prefs.edit().putInt("ui_accent", color).apply()
                        applyUiSkin()
                        dialog.dismiss()
                        toast("Цвет «" + pair.first + "»")
                    }
                }
                row.addView(
                    chip,
                    LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                        if (index < chunk.size - 1) marginEnd = dp(4)
                    },
                )
            }
            root.addView(
                row,
                LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
                    .apply { topMargin = dp(5) },
            )
        }

        root.addView(sectionLabel("ОФОРМЛЕНИЕ"))
        root.addView(
            menuCard(
                listOf(
                    toggleRow(
                        R.drawable.ic_desktop,
                        "Тема «2009»",
                        "стекло и глянец прошлой эпохи",
                        (prefs.getString("ui_skin", "modern") ?: "modern") == "2009",
                        R.color.blue,
                    ) { on ->
                        prefs.edit().putString("ui_skin", if (on) "2009" else "modern").apply()
                        applyUiSkin()
                        toast(if (on) "Тема «2009» включена" else "Современный вид")
                    },
                    toggleRow(
                        R.drawable.ic_text,
                        "Градиенты",
                        "перелив цвета на кнопках главной",
                        prefs.getBoolean("ui_grad", true),
                        R.color.amber,
                    ) { on ->
                        prefs.edit().putBoolean("ui_grad", on).apply()
                        applyUiSkin()
                    },
                    menuRow(R.drawable.ic_home, "Фон главной", "своё фото или готовые обои", accent = R.color.green) {
                        dialog.dismiss()
                        openHomeWallpapers()
                    },
                    menuRow(R.drawable.ic_trash, "Сбросить оформление", "вернуть исходные цвета", accent = R.color.red) {
                        prefs.edit().remove("ui_accent").remove("ui_skin").remove("ui_grad").apply()
                        applyUiSkin()
                        dialog.dismiss()
                        toast("Оформление сброшено")
                    },
                ),
            ),
        )

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.94f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun openHomeWallpapers() {
        val tab = activeTab ?: return
        if (!isHome(tab.url)) {
            toast("Сначала откройте главную страницу")
            return
        }
        tab.webView.evaluateJavascript("document.getElementById('wallBtn').click()", null)
    }

    /* ── Параметры ───────────────────────────────────────── */

    private fun themeLabel(): String = when (prefs.getString("theme", "system")) {
        "light" -> "светлая"
        "dark" -> "тёмная"
        "2009" -> "2009 theme"
        else -> "как в системе"
    }

    private fun showSettings() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(15), dp(9), dp(15), dp(18))
            background = surface(26)
        }
        root.addView(sheetHandle())
        root.addView(sheetHeader("Параметры", "Metrobrowser $appVersion") { dialog.dismiss() })

        root.addView(sectionLabel("ВНЕШНИЙ ВИД"))
        root.addView(
            menuCard(
                listOf(
                    menuRow(R.drawable.ic_settings, "Тема", themeLabel(), accent = R.color.violet) {
                        dialog.dismiss()
                        pickTheme()
                    },
                    menuRow(R.drawable.ic_text, "Кастомизация", "цвет, градиент и фон", accent = R.color.indigo) {
                        dialog.dismiss()
                        showCustomize()
                    },
                    menuRow(
                        R.drawable.ic_desktop,
                        "2009 theme",
                        if ((prefs.getString("ui_skin", "modern") ?: "modern") == "2009") "включена" else "стекло и глянец",
                        accent = R.color.blue,
                    ) {
                        dialog.dismiss()
                        showCustomize()
                    },
                    toggleRow(
                        R.drawable.ic_desktop,
                        "Жидкое стекло",
                        "полупрозрачные панели во всём браузере",
                        glassMode,
                        R.color.blue,
                    ) { setGlassMode(it) },
                ),
            ),
        )

        root.addView(sectionLabel("БРАУЗЕР"))
        root.addView(
            menuCard(
                listOf(
                    menuRow(R.drawable.ic_globe, "Поисковая система", searchEngine, accent = R.color.indigo) {
                        dialog.dismiss()
                        pickEngine()
                    },
                    menuRow(R.drawable.ic_home, "Главная страница", homeLabel(), accent = R.color.green) {
                        dialog.dismiss()
                        pickHomePage()
                    },
                    menuRow(
                        R.drawable.ic_text,
                        "Размер текста",
                        "$fontScale% для всех сайтов",
                        accent = R.color.ink,
                    ) {
                        dialog.dismiss()
                        pickFontScale()
                    },
                ),
            ),
        )

        root.addView(sectionLabel("ДАННЫЕ"))
        root.addView(
            menuCard(
                listOf(
                    menuRow(
                        R.drawable.ic_trash,
                        "Приватность и данные",
                        "удалить историю и куки за период",
                        accent = R.color.red,
                    ) {
                        dialog.dismiss()
                        showClearData()
                    },
                    menuRow(
                        R.drawable.ic_update,
                        "Центр обновления",
                        "проверить новую версию",
                        badge = if (updateAvailable) "new" else null,
                        accent = R.color.blue,
                    ) {
                        dialog.dismiss()
                        showUpdateCenter()
                    },
                ),
            ),
        )

        root.addView(TextView(this).apply {
            text = "Настройки применяются сразу и сохраняются на устройстве."
            textSize = 9.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(14), 0, 0)
        })

        val scroll = ScrollView(this)
        scroll.addView(root)
        dialog.setContentView(scroll)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setGravity(Gravity.BOTTOM)
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels - dp(16)).coerceAtLeast(dp(280)),
            (resources.displayMetrics.heightPixels * 0.9f).toInt(),
        )
    }

    private fun pickTheme() {
        val current = prefs.getString("theme", "system")
        val sheet = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = surface(22)
        }
        root.addView(sheetHeader("Тема", "оформление браузера") { sheet.dismiss() })
        listOf(
            "system" to "Как в системе",
            "light" to "Светлая",
            "dark" to "Тёмная",
        ).forEach { (value, label) ->
            root.addView(TextView(this).apply {
                text = if (value == current) "✓  $label" else "     $label"
                textSize = 14f
                typeface = if (value == current) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                setTextColor(getColor(R.color.ink))
                setPadding(dp(10), dp(13), dp(10), dp(13))
                background = ripple()
                setOnClickListener {
                    prefs.edit().putString("theme", value).apply()
                    sheet.dismiss()
                    recreate()
                }
            })
        }
        sheet.setContentView(root)
        sheet.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        sheet.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(sheet)
        sheet.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.88f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun pickEngine() {
        val sheet = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = surface(22)
        }
        root.addView(sheetHeader("Поисковая система", "используется для запросов в адресной строке") { sheet.dismiss() })
        searchEngines.keys.forEach { name ->
            root.addView(TextView(this).apply {
                text = if (name == searchEngine) "✓  $name" else "     $name"
                textSize = 14f
                typeface = if (name == searchEngine) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                setTextColor(getColor(R.color.ink))
                setPadding(dp(10), dp(13), dp(10), dp(13))
                background = ripple()
                setOnClickListener {
                    if (name == searchEngine) {
                        sheet.dismiss()
                        return@setOnClickListener
                    }
                    if (name == "MetroSearch") {
                        searchEngine = name
                        prefs.edit().putString("engine", name).apply()
                        sheet.dismiss()
                        toast("Поиск: MetroSearch")
                        return@setOnClickListener
                    }
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Другой поисковик")
                        .setMessage(
                            "Команда Metroharta Corporation не рекомендует переходить на другие " +
                                "поисковики, так как там могут быть мошенники. MetroSearch проверен " +
                                "и не показывает рекламные подмены.",
                        )
                        .setNegativeButton("Остаться на MetroSearch") { _, _ ->
                            sheet.dismiss()
                        }
                        .setPositiveButton("Всё равно переключить") { _, _ ->
                            searchEngine = name
                            prefs.edit().putString("engine", name).apply()
                            sheet.dismiss()
                            toast("Поиск: $name")
                        }
                        .show()
                }
            })
        }
        sheet.setContentView(root)
        sheet.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        sheet.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(sheet)
        sheet.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.88f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun showTranslateInfo() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(22)
        }
        root.addView(sheetHeader("Язык и перевод", "работает без лишних кнопок") { dialog.dismiss() })
        root.addView(TextView(this).apply {
            text = "Кнопка перевода скрыта и появляется только тогда, когда страница " +
                "написана не на русском языке. Перевод открывает страницу через " +
                "переводчик Google и не ломает вёрстку исходного сайта: нажмите " +
                "кнопку ещё раз, чтобы вернуться к оригиналу."
            textSize = 12.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(10), 0, dp(4))
        })
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.9f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun setDesktopMode(value: Boolean) {
        desktopMode = value
        prefs.edit().putBoolean("desktop", value).apply()
        tabs.forEach { tab ->
            tab.webView.settings.userAgentString = if (value) DESKTOP_UA else mobileUA
        }
        activeTab?.webView?.reload()
        toast(if (value) "Включена версия для ПК" else "Включена мобильная версия")
    }

    private fun setGlassMode(value: Boolean) {
        glassMode = value
        prefs.edit().putBoolean("glass", value).apply()
        applyChromeSurfaces()
        renderChips()
        toast(if (value) "Жидкое стекло включено" else "Жидкое стекло выключено")
    }

    private fun openIncognito() {
        val tab = createTab(START_URL, incognito = true)
        tab.title = "Инкогнито"
        renderChips()
        toast("Инкогнито: история и адреса не сохраняются")
    }

    /* ── Расширения ──────────────────────────────────────── */

    private fun showExtensions() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(24)
        }
        root.addView(sheetHeader("Расширения", "магазин дополнений") { dialog.dismiss() })

        root.addView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(14), dp(22), dp(14), dp(22))
            background = surface(18)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(12) }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_extensions)
                imageTintList = ColorStateList.valueOf(getColor(R.color.violet))
                layoutParams = LinearLayout.LayoutParams(dp(38), dp(38))
            })
            addView(TextView(this@MainActivity).apply {
                text = "Пока нет установленных расширений"
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.ink))
                setPadding(0, dp(12), 0, 0)
            })
            addView(TextView(this@MainActivity).apply {
                text = "Скоро здесь можно будет устанавливать расширения из Chrome Web Store. " +
                    "Раздел уже готов и появится в одном из ближайших обновлений."
                textSize = 11.5f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.muted))
                setPadding(0, dp(6), 0, 0)
            })
        })

        root.addView(TextView(this).apply {
            text = "Скоро"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(13), 0, dp(13))
            background = GradientDrawable().apply {
                cornerRadius = dp(13).toFloat()
                colors = intArrayOf(getColor(R.color.violet), getColor(R.color.indigo))
                orientation = GradientDrawable.Orientation.LEFT_RIGHT
            }
            setOnClickListener { toast("Расширения появятся в следующем обновлении") }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(12) }
        })

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    /* ── Удаление данных ─────────────────────────────────── */

    private fun showClearData() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(24)
        }
        root.addView(sheetHeader("Удалить данные", "выберите период") { dialog.dismiss() })
        root.addView(TextView(this).apply {
            text = "История и адреса удаляются за выбранный период. За всё время " +
                "дополнительно очищаются куки, кэш и данные сайтов. Закладки сохраняются."
            textSize = 11f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(4), 0, dp(10))
        })

        val rows = mutableListOf<View>()
        listOf(
            Triple("За последний час", 3_600_000L, R.color.blue),
            Triple("За сутки", 86_400_000L, R.color.green),
            Triple("За неделю", 604_800_000L, R.color.amber),
        ).forEach { (label, period, accent) ->
            rows.add(
                menuRow(R.drawable.ic_history, label, "история и адреса", accent = accent) {
                    dialog.dismiss()
                    clearUserData(period)
                },
            )
        }
        rows.add(
            menuRow(
                R.drawable.ic_desktop,
                "Версия для ПК",
                if (desktopMode) "включена: сайты как на компьютере" else "показать сайт как на компьютере",
                accent = R.color.blue,
            ) {
                desktopMode = !desktopMode
                prefs.edit().putBoolean("desktop", desktopMode).apply()
                tabs.forEach { configure(it.webView, it) }
                activeTab?.webView?.reload()
                toast(if (desktopMode) "Версия для ПК включена" else "Мобильная версия сайтов")
                dialog.dismiss()
            },
        )
        rows.add(
            menuRow(
                R.drawable.ic_trash,
                "За всё время",
                "история, куки, кэш и данные сайтов",
                accent = R.color.red,
            ) {
                dialog.dismiss()
                confirmClearAll()
            },
        )
        root.addView(menuCard(rows))

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun confirmClearAll() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(22)
        }
        root.addView(TextView(this).apply {
            text = "Удалить всё?"
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        root.addView(TextView(this).apply {
            text = "История, адреса, куки и кэш будут очищены. Закладки и настройки останутся."
            textSize = 12f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(8), 0, dp(14))
        })
        root.addView(TextView(this).apply {
            text = "Удалить всё"
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(12), 0, dp(12))
            background = GradientDrawable().apply {
                cornerRadius = dp(12).toFloat()
                setColor(getColor(R.color.red))
            }
            setOnClickListener {
                dialog.dismiss()
                clearUserData(null)
            }
        })
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.88f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun clearUserData(period: Long?) {
        val historyBefore = history.size
        val cacheBefore = urlCache.size
        if (period == null) {
            history.clear()
            urlCache.clear()
            try {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
            } catch (error: Exception) {
                /* куки могли быть уже очищены */
            }
            try {
                WebStorage.getInstance().deleteAllData()
            } catch (error: Exception) {
                /* нет доступа к хранилищу */
            }
            tabs.forEach { tab ->
                try {
                    tab.webView.clearCache(true)
                    tab.webView.clearFormData()
                } catch (error: Exception) {
                    /* вкладка уже закрыта */
                }
            }
        } else {
            val cutoff = System.currentTimeMillis() - period
            history.removeAll { it.time >= cutoff }
            urlCache.removeAll { it.time >= cutoff }
        }
        saveLists()
        val removedHistory = historyBefore - history.size
        val removedCache = cacheBefore - urlCache.size
        toast(
            if (period == null) {
                "Данные удалены · история: $removedHistory, адреса: $removedCache"
            } else {
                "Удалено за период · история: $removedHistory, адреса: $removedCache"
            },
        )
    }

    /* ── Загрузки ────────────────────────────────────────── */

    private fun showDownloadCenter() {
        val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(15), dp(9), dp(15), dp(16))
            background = surface(26)
        }
        root.addView(sheetHandle())
        root.addView(sheetHeader("Загрузки", "прогресс и открытие файлов") { dialog.dismiss() })

        val list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(this)
        scroll.addView(list)
        root.addView(
            scroll,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f,
            ).apply { topMargin = dp(4) },
        )

        val refresh = object : Runnable {
            override fun run() {
                if (!dialog.isShowing) return
                list.removeAllViews()
                var count = 0
                try {
                    manager.query(DownloadManager.Query()).use { cursor ->
                        while (cursor.moveToNext() && count < 25) {
                            count++
                            list.addView(downloadRow(manager, cursor))
                        }
                    }
                } catch (error: Exception) {
                    /* менеджер загрузок недоступен */
                }
                if (count == 0) {
                    list.addView(TextView(this@MainActivity).apply {
                        text = "Здесь появятся скачанные файлы: обновления, документы, картинки."
                        textSize = 12.5f
                        gravity = Gravity.CENTER
                        setTextColor(getColor(R.color.muted))
                        setPadding(dp(18), dp(34), dp(18), dp(34))
                    })
                }
                list.addView(TextView(this@MainActivity).apply {
                    text = "Системные загрузки"
                    textSize = 12.5f
                    gravity = Gravity.CENTER
                    setTextColor(getColor(R.color.ink))
                    setPadding(0, dp(11), 0, dp(11))
                    background = rounded(R.color.soft, 12)
                    setOnClickListener {
                        try {
                            startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
                        } catch (error: Exception) {
                            toast("Загрузки: папка Download")
                        }
                    }
                })
                uiHandler.postDelayed(this, 900)
            }
        }

        dialog.setOnDismissListener { uiHandler.removeCallbacks(refresh) }
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.window?.setGravity(Gravity.BOTTOM)
        dialog.window?.setWindowAnimations(R.style.MetroSheetAnim)
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels - dp(16)).coerceAtLeast(dp(280)),
            (resources.displayMetrics.heightPixels * 0.88f).toInt(),
        )
        uiHandler.post(refresh)
    }

    private fun downloadRow(manager: DownloadManager, cursor: android.database.Cursor): View {
        val id = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_ID))
        val title = cursor.getString(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE)) ?: "Файл"
        val status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
        val total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
        val done = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
        val mimeIndex = cursor.getColumnIndex(DownloadManager.COLUMN_MEDIA_TYPE)
        val mime = if (mimeIndex >= 0) cursor.getString(mimeIndex) else null
        val percent = if (total > 0) ((done * 100) / total).toInt() else 0
        val label = when (status) {
            DownloadManager.STATUS_SUCCESSFUL -> "готово · нажмите, чтобы открыть"
            DownloadManager.STATUS_RUNNING -> "$percent% · скачивается"
            DownloadManager.STATUS_PENDING -> "в очереди"
            DownloadManager.STATUS_PAUSED -> "приостановлено"
            else -> "ошибка загрузки"
        }
        val color = when (status) {
            DownloadManager.STATUS_SUCCESSFUL -> R.color.green
            DownloadManager.STATUS_RUNNING -> R.color.blue
            DownloadManager.STATUS_PAUSED -> R.color.amber
            DownloadManager.STATUS_PENDING -> R.color.muted
            else -> R.color.red
        }

        val row = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(10), dp(9), dp(10), dp(9))
            background = ripple()
            setOnClickListener {
                if (status != DownloadManager.STATUS_SUCCESSFUL) {
                    toast("Файл ещё не скачан")
                    return@setOnClickListener
                }
                try {
                    val uri = manager.getUriForDownloadedFile(id)
                    if (uri == null) {
                        toast("Файл не найден")
                        return@setOnClickListener
                    }
                    startActivity(
                        Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, mime ?: "*/*")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        },
                    )
                } catch (error: Exception) {
                    toast("Не удалось открыть файл")
                }
            }
        }
        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        top.addView(iconBox(R.drawable.ic_download, color))
        val texts = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        texts.addView(TextView(this@MainActivity).apply {
            text = title
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        })
        texts.addView(TextView(this@MainActivity).apply {
            text = label
            textSize = 10.5f
            setTextColor(getColor(color))
        })
        top.addView(texts)
        row.addView(top)

        if (status == DownloadManager.STATUS_RUNNING || status == DownloadManager.STATUS_PENDING) {
            row.addView(ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                max = 100
                progress = percent
                progressTintList = ColorStateList.valueOf(getColor(R.color.blue))
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    dp(4),
                ).apply { topMargin = dp(7) }
            })
        }
        return row
    }

    private fun showFind() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(8), dp(10), dp(8))
            background = surface(16)
        }
        val field = EditText(this).apply {
            hint = "Найти на странице"
            textSize = 13f
            setTextColor(getColor(R.color.ink))
            setHintTextColor(getColor(R.color.muted))
            setBackgroundColor(Color.TRANSPARENT)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        root.addView(field)
        var last = ""
        fun run(back: Boolean = false) {
            val view = activeTab?.webView ?: return
            val text = field.text.toString()
            if (text.isEmpty()) {
                view.clearMatches()
                return
            }
            view.findAllAsync(text)
            if (text == last) view.findNext(back)
            else last = text
        }
        root.addView(TextView(this).apply {
            text = "↑"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(dp(8), dp(4), dp(8), dp(4))
            setOnClickListener { run(true) }
        })
        root.addView(TextView(this).apply {
            text = "↓"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(dp(8), dp(4), dp(8), dp(4))
            setOnClickListener { run() }
        })
        field.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEARCH || actionId == EditorInfo.IME_ACTION_DONE) {
                run()
                true
            } else {
                false
            }
        }
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
        dialog.window?.setGravity(Gravity.TOP)
        field.requestFocus()
        dialog.setOnDismissListener { activeTab?.webView?.clearMatches() }
    }

    /* ── Перевод страницы ────────────────────────────────── */

    /* Перевод через прокси translate.goog: работает в WebView без CORS-ошибок. */
    private fun toggleTranslate() {
        val tab = activeTab ?: return
        if (!tab.url.startsWith("http")) {
            toast("Сначала откройте страницу")
            return
        }
        if (tab.translated) {
            val original = tab.originalUrl.ifBlank { tab.url }
            tab.translated = false
            tab.originalUrl = ""
            translatedTabId = -1
            updateTranslateTint()
            translateButton.visibility = View.GONE
            tab.webView.loadUrl(original)
            toast("Показан оригинал страницы")
            return
        }
        val target = translateUrl(tab.url)
        if (target == null) {
            toast("Не удалось перевести страницу")
            return
        }
        tab.originalUrl = tab.url
        tab.translated = true
        translatedTabId = tab.id
        updateTranslateTint()
        tab.webView.loadUrl(target)
        toast("Переводим на русский…")
    }

    /* ── Центр обновления ────────────────────────────────── */

    private var updateAvailable = false
    private var updateBusy = false
    private var latestApkUrl = APK_URL
    private var latestVersionName = ""
    private var lastUpdateSource = ""
    private var lastUpdateAt = 0L
    private var lastUpdateError = ""

    private data class UpdateInfo(
        val version: String,
        val versionCode: Long,
        val apkUrl: String,
        val notes: String,
        val source: String,
        val checkedAt: Long,
        val otherVersions: Map<String, String> = emptyMap(),
    )

    /* Проверка идёт в фоне и не блокирует интерфейс. */
    private fun checkForUpdates(showDialog: Boolean) {
        if (updateBusy) return
        updateBusy = true
        Thread {
            val info = fetchUpdateInfo()
            runOnUiThread {
                updateBusy = false
                if (isFinishing || isDestroyed) return@runOnUiThread
                lastUpdateAt = System.currentTimeMillis()
                if (info != null) {
                    lastUpdateSource = info.source
                    lastUpdateError = ""
                    latestApkUrl = info.apkUrl
                    latestVersionName = info.version
                    updateAvailable = isNewerVersion(info)
                } else {
                    lastUpdateError = "нет ответа ни от одного адреса"
                    updateAvailable = false
                }
                buildBottomBar()
                if (showDialog) showUpdateDialog(info)
            }
        }.start()
    }

    /* Манифест версий лежит в трёх местах: GitHub, GitHub Pages и jsDelivr.
       Достаточно ответа любого из них — поэтому проверка работает и там,
       где GitHub напрямую недоступен. */
    private fun fetchUpdateInfo(): UpdateInfo? {
        val stamp = System.currentTimeMillis() / 60000L
        val sources = listOf(
            "$VERSION_URL?t=$stamp",
            "https://1metroharta.github.io/metrobrowser/version.json?t=$stamp",
            "https://cdn.jsdelivr.net/gh/1metroharta/metrobrowser@main/docs/version.json?t=$stamp",
            "$LEGACY_VERSION_URL?t=$stamp",
            "https://cdn.jsdelivr.net/gh/1metroharta/metrobrowser@main/package.json?t=$stamp",
        )
        for (source in sources) {
            val body = httpGet(source) ?: continue
            val parsed = parseUpdate(body, source)
            if (parsed != null) return parsed
        }
        /* Последний шанс: API релизов отдаёт прямую ссылку на APK. */
        val releaseApk = fetchReleaseApkUrl()
        if (releaseApk != null) {
            return UpdateInfo(
                version = "",
                versionCode = 0L,
                apkUrl = releaseApk,
                notes = "",
                source = "https://api.github.com (релиз android-latest)",
                checkedAt = System.currentTimeMillis(),
            )
        }
        return null
    }

    private fun httpGet(url: String): String? {
        var connection: HttpURLConnection? = null
        return try {
            connection = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 6000
                readTimeout = 7000
                instanceFollowRedirects = true
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "Metrobrowser/$appVersion (Android)")
                setRequestProperty("Cache-Control", "no-cache")
            }
            if (connection.responseCode !in 200..299) return null
            connection.inputStream.bufferedReader().use { it.readText() }
        } catch (error: Exception) {
            null
        } finally {
            try {
                connection?.disconnect()
            } catch (error: Exception) {
                /* соединение уже закрыто */
            }
        }
    }

    private fun parseUpdate(body: String, source: String): UpdateInfo? {
        return try {
            val root = JSONObject(body)
            val android = root.optJSONObject("android")
            val version = android?.optString("version").orEmpty()
                .ifBlank { root.optString("version") }
            if (version.isBlank()) return null
            val code = android?.optLong("versionCode", 0L) ?: 0L
            val url = android?.optString("url").orEmpty().ifBlank { APK_URL }
            val notes = root.optString("notes").orEmpty()
            val other = mutableMapOf<String, String>()
            for ((key, label) in listOf(
                "desktop" to "Windows",
                "linux" to "Linux",
                "ios" to "iPhone",
            )) {
                root.optJSONObject(key)?.optString("version")?.takeIf { it.isNotBlank() }?.let { other[label] = it }
            }
            UpdateInfo(version, code, url, notes, source, System.currentTimeMillis(), other)
        } catch (error: Exception) {
            null
        }
    }

    private fun fetchReleaseApkUrl(): String? {
        val body = httpGet("https://api.github.com/repos/1metroharta/metrobrowser/releases/tags/android-latest")
            ?: return null
        return try {
            val assets = JSONObject(body).optJSONArray("assets") ?: return null
            for (index in 0 until assets.length()) {
                val asset = assets.optJSONObject(index) ?: continue
                val name = asset.optString("name")
                if (name.endsWith(".apk", ignoreCase = true)) {
                    asset.optString("browser_download_url").takeIf { it.startsWith("http") }?.let { return it }
                }
            }
            null
        } catch (error: Exception) {
            null
        }
    }

    /* versionCode надёжнее строки: сравнение не ломается на «1.10» и «1.9». */
    private fun isNewerVersion(info: UpdateInfo): Boolean {
        if (info.versionCode > 0L) return info.versionCode > appVersionCode
        if (info.version.isBlank()) return false
        return compareVersions(info.version, appVersion) > 0
    }

    private fun compareVersions(a: String, b: String): Int {
        fun parts(value: String): List<Int> =
            value.replace(Regex("[^0-9.]"), "")
                .split(".")
                .map { it.toIntOrNull() ?: 0 }
        val left = parts(a)
        val right = parts(b)
        for (index in 0 until maxOf(left.size, right.size)) {
            val diff = (left.getOrNull(index) ?: 0) - (right.getOrNull(index) ?: 0)
            if (diff != 0) return diff
        }
        return 0
    }

    /* Сначала проверяем и только потом показываем окно — иначе на долю секунды
       открывалось «не удалось проверить», а сверху появлялось второе окно. */
    private fun showUpdateCenter() {
        toast("Проверяем обновления…")
        checkForUpdates(true)
    }

    private fun sourceHost(source: String): String = try {
        Uri.parse(source).host?.removePrefix("www.") ?: source
    } catch (error: Exception) {
        source
    }

    private fun showUpdateDialog(info: UpdateInfo?) {
        val hasUpdate = info != null && isNewerVersion(info)
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(22)
        }
        root.addView(sheetHeader("Центр обновления", "Metrobrowser $appVersion") { dialog.dismiss() })

        val hero = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
            background = GradientDrawable().apply {
                cornerRadius = dp(16).toFloat()
                colors = intArrayOf(
                    withAlpha(getColor(R.color.blue), if (hasUpdate) 0.18f else 0.1f),
                    withAlpha(getColor(R.color.violet), if (hasUpdate) 0.12f else 0.06f),
                )
                orientation = GradientDrawable.Orientation.TL_BR
                setStroke(dp(1), withAlpha(getColor(R.color.blue), 0.24f))
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10) }
        }
        hero.addView(TextView(this@MainActivity).apply {
            text = when {
                hasUpdate -> "Доступна версия ${info?.version}"
                info != null -> "У вас самая новая версия"
                else -> "Не удалось проверить обновления"
            }
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        hero.addView(TextView(this@MainActivity).apply {
            text = when {
                hasUpdate -> "Скачается APK ${info?.version} и установится поверх текущей версии."
                info != null -> "Проверено только что · обновление не требуется."
                else -> "Нет ответа от сервера версий. Проверьте интернет и повторите."
            }
            textSize = 11.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(4), 0, 0)
        })
        root.addView(hero)

        if (!info?.notes.isNullOrBlank()) {
            root.addView(TextView(this).apply {
                text = info?.notes
                textSize = 11.5f
                setTextColor(getColor(R.color.ink))
                setPadding(dp(12), dp(10), dp(12), dp(10))
                background = rounded(R.color.soft, 12)
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                ).apply { topMargin = dp(8) }
            })
        }

        val infoCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = rounded(R.color.soft, 12)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10) }
        }
        fun infoRow(label: String, value: String) {
            val row = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(0, dp(3), 0, dp(3))
            }
            row.addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 12f
                setTextColor(getColor(R.color.muted))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            })
            row.addView(TextView(this@MainActivity).apply {
                text = value
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(getColor(R.color.ink))
            })
            infoCard.addView(row)
        }
        infoRow("Установлено", "$appVersion (${appVersionCode})")
        infoRow("Последняя версия", info?.version?.ifBlank { "неизвестна" } ?: "нет данных")
        if (info != null) infoRow("Сборка", if (info.versionCode > 0L) info.versionCode.toString() else "по версии")
        info?.otherVersions?.forEach { (label, version) -> infoRow(label, version) }
        infoRow("Источник", if (info != null) sourceHost(info.source) else "недоступен")
        if (lastUpdateAt > 0L) {
            val minutes = ((System.currentTimeMillis() - lastUpdateAt) / 60000L).coerceAtLeast(0L)
            infoRow("Проверено", if (minutes < 1) "только что" else "$minutes мин назад")
        }
        root.addView(infoCard)

        if (hasUpdate) {
            root.addView(TextView(this).apply {
                text = "Обновиться до ${info?.version}"
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.panel))
                setPadding(0, dp(14), 0, dp(14))
                background = GradientDrawable().apply {
                    cornerRadius = dp(14).toFloat()
                    colors = intArrayOf(getColor(R.color.red), getColor(R.color.amber))
                    orientation = GradientDrawable.Orientation.LEFT_RIGHT
                }
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                ).apply { topMargin = dp(12) }
                setOnClickListener {
                    latestApkUrl = info?.apkUrl?.ifBlank { APK_URL } ?: APK_URL
                    latestVersionName = info?.version.orEmpty()
                    dialog.dismiss()
                    startApkUpdate()
                }
            })
        }

        root.addView(TextView(this).apply {
            text = "Проверить снова"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(12), 0, dp(12))
            background = rounded(R.color.soft, 13)
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
            ).apply { topMargin = dp(10) }
            setOnClickListener {
                dialog.dismiss()
                checkForUpdates(true)
            }
        })

        root.addView(TextView(this).apply {
            text = "Открыть страницу загрузки"
            textSize = 11.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(10), 0, dp(2))
            setOnClickListener {
                dialog.dismiss()
                openExternally(Uri.parse(RELEASES_URL))
            }
        })

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.92f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun startApkUpdate() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            toast("Разрешите установку приложений для Metrobrowser")
            try {
                startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:$packageName"),
                    ),
                )
            } catch (error: Exception) {
                toast("Откройте настройки и разрешите установку неизвестных приложений")
            }
            return
        }
        if (latestApkUrl.isBlank()) {
            toast("Ссылка на обновление не найдена — откройте страницу загрузки")
            openExternally(Uri.parse(RELEASES_URL))
            return
        }
        try {
            /* Старый файл мог остаться от прошлой попытки: DownloadManager
               дописывал бы в него, и установщик снова запускал старый APK. */
            File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "metrobrowser-update.apk").delete()
            val request = DownloadManager.Request(Uri.parse(latestApkUrl)).apply {
                setTitle(if (latestVersionName.isBlank()) "Metrobrowser" else "Metrobrowser $latestVersionName")
                setMimeType("application/vnd.android.package-archive")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setAllowedOverMetered(true)
                addRequestHeader("User-Agent", "Metrobrowser/$appVersion (Android)")
                setDestinationInExternalFilesDir(
                    this@MainActivity,
                    Environment.DIRECTORY_DOWNLOADS,
                    "metrobrowser-update.apk",
                )
            }
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            downloadId = manager.enqueue(request)
            toast("Скачивается обновление…")
        } catch (error: Exception) {
            toast("Не удалось начать загрузку — открываю страницу загрузки")
            openExternally(Uri.parse(RELEASES_URL))
        }
    }

    private fun installUpdate() {
        val file = File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "metrobrowser-update.apk")
        if (!file.exists() || file.length() == 0L) {
            toast("Файл обновления не найден")
            return
        }
        /* Проверяем скачанный APK до запуска установщика: если там старая
           версия, Android молча отклоняет установку поверх новой. */
        val archive = packageManager.getPackageArchiveInfo(file.absolutePath, 0)
        if (archive == null || archive.packageName != packageName) {
            file.delete()
            toast("Файл обновления повреждён — попробуйте ещё раз")
            return
        }
        val archiveCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            archive.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            archive.versionCode.toLong()
        }
        if (archiveCode <= appVersionCode) {
            file.delete()
            toast("Сервер отдал старую сборку — обновление станет доступно позже")
            return
        }
        try {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(intent)
            toast("Подтвердите установку в системном окне")
        } catch (error: Exception) {
            toast("Не удалось запустить установщик обновления")
        }
    }

    /* ── Списки и «О браузере» ───────────────────────────── */

    private fun showBookmarks() {
        showListPage(
            "Закладки",
            bookmarks,
            onOpen = { navigate(it.url) },
            onClear = {
                bookmarks.clear()
                saveLists()
                syncStar()
            },
        )
    }

    private fun showHistory() {
        showListPage(
            "История",
            history.take(80),
            onOpen = { navigate(it.url) },
            onClear = {
                history.clear()
                saveLists()
            },
        )
    }

    private fun showDownloads() {
        try {
            startActivity(Intent(DownloadManager.ACTION_VIEW_DOWNLOADS))
        } catch (error: Exception) {
            toast("Загрузки: папка Download")
        }
    }

    private fun showListPage(titleText: String, entries: List<Entry>, onOpen: (Entry) -> Unit, onClear: () -> Unit) {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(14), dp(14), dp(12))
            background = surface(22)
        }
        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(TextView(this).apply {
            text = titleText
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        head.addView(TextView(this).apply {
            text = "Очистить"
            textSize = 11.5f
            setTextColor(getColor(R.color.red))
            setPadding(dp(8), dp(6), dp(8), dp(6))
            background = rounded(R.color.soft, 9)
            setOnClickListener {
                onClear()
                dialog.dismiss()
                toast("Удалено")
            }
        })
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(32), dp(32)).apply { marginStart = dp(4) }
            setOnClickListener { dialog.dismiss() }
        })
        root.addView(head)

        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(8), 0, 0)
        }
        if (entries.isEmpty()) {
            list.addView(TextView(this).apply {
                text = "Пока пусто"
                textSize = 13f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.muted))
                setPadding(0, dp(30), 0, dp(30))
            })
        }
        entries.forEach { entry ->
            list.addView(LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(6), dp(8), dp(6), dp(8))
                background = ripple()
                setOnClickListener {
                    dialog.dismiss()
                    onOpen(entry)
                }
                addView(badge(entry.title.trim().take(1).uppercase().ifBlank { "•" }, 30, R.color.soft, R.color.ink))
                addView(LinearLayout(this@MainActivity).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(10), 0, 0, 0)
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                    addView(TextView(this@MainActivity).apply {
                        text = entry.title
                        textSize = 13f
                        maxLines = 1
                        ellipsize = TextUtils.TruncateAt.END
                        setTextColor(getColor(R.color.ink))
                    })
                    addView(TextView(this@MainActivity).apply {
                        text = entry.url
                        textSize = 10.5f
                        maxLines = 1
                        ellipsize = TextUtils.TruncateAt.END
                        setTextColor(getColor(R.color.muted))
                    })
                })
            })
        }
        val scroll = ScrollView(this)
        scroll.addView(list)
        root.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.94f).toInt(),
            (resources.displayMetrics.heightPixels * 0.8f).toInt(),
        )
    }

    private fun showAbout() {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(20), dp(20), dp(16))
            background = surface(22)
        }
        root.addView(TextView(this).apply {
            text = "Metrobrowser $appVersion"
            textSize = 20f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        root.addView(TextView(this).apply {
            text = "Браузер проекта Metro.\n\n" +
                "• Квадратные значки вкладок вверху: тап — переключение, потяните вниз — закрыть.\n" +
                "• Экран вкладок: зажмите карточку на секунду — действия, перетащите на другую — группа.\n" +
                "• Полноэкранное меню: версия для ПК, размер текста, инкогнито, загрузки.\n" +
                "• Параметры: тема, поиск, жидкое стекло, центр обновления, удаление данных.\n" +
                "• Переводчик показывается только на иностранных страницах.\n" +
                "• Адреса запоминаются: «g» дополняется до google.com.\n" +
                "• Центр обновления ставит новую версию поверх старой.\n\n" +
                "Поиск по умолчанию — MetroSearch. Данные остаются на устройстве."
            textSize = 12.5f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(10), 0, dp(12))
        })
        root.addView(TextView(this).apply {
            text = "Открыть сайт проекта"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(11), 0, dp(11))
            background = rounded(R.color.ink, 12)
            setOnClickListener {
                dialog.dismiss()
                navigate("https://1metroharta.github.io/metrobrowser/")
            }
        })
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.9f).toInt(),
            ViewGroup.LayoutParams.WRAP_CONTENT,
        )
    }

    private fun sharePage() {
        val tab = activeTab ?: return
        if (tab.url.isBlank()) return
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, "${tab.title}\n${tab.url}")
        }
        startActivity(Intent.createChooser(intent, "Поделиться"))
    }

    /* ── Загрузки ────────────────────────────────────────── */

    private fun download(url: String, userAgent: String?, contentDisposition: String?, mimeType: String?) {
        if (url.startsWith("data:")) {
            toast("Такие файлы пока не поддерживаются")
            return
        }
        try {
            val request = DownloadManager.Request(Uri.parse(url))
            request.setMimeType(mimeType)
            if (!userAgent.isNullOrBlank()) request.addRequestHeader("User-Agent", userAgent)
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            val name = URLUtil.guessFileName(url, contentDisposition, mimeType)
            request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            manager.enqueue(request)
            toast("Загрузка: $name")
        } catch (error: Exception) {
            toast("Не удалось скачать файл")
        }
    }

    /* ── Служебное ───────────────────────────────────────── */

    private fun openExternally(uri: Uri): Boolean {
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (error: ActivityNotFoundException) {
            toast("Нет приложения для этой ссылки")
            true
        }
    }

    private fun handleIntent(intent: Intent?) {
        val data = intent?.data ?: return
        val scheme = data.scheme?.lowercase()
        if (scheme == "http" || scheme == "https") navigate(data.toString())
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onStart() {
        super.onStart()
        if (!receiverRegistered) {
            try {
                val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    registerReceiver(downloadReceiver, filter, Context.RECEIVER_EXPORTED)
                } else {
                    @Suppress("UnspecifiedRegisterReceiverFlag")
                    registerReceiver(downloadReceiver, filter)
                }
                receiverRegistered = true
            } catch (error: Exception) {
                /* без приёмника обновление просто не запустится само */
            }
        }
    }

    override fun onStop() {
        if (receiverRegistered) {
            try {
                unregisterReceiver(downloadReceiver)
            } catch (error: Exception) {
                /* уже снят */
            }
            receiverRegistered = false
        }
        super.onStop()
    }

    override fun onPause() {
        saveSession()
        activeTab?.webView?.onPause()
        saveSession()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        activeTab?.webView?.onResume()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val tab = activeTab
        if (tab != null && tab.webView.canGoBack()) {
            tab.webView.goBack()
            return
        }
        if (tabs.size > 1 && tab != null) {
            closeTab(tab)
            return
        }
        saveSession()
        super.onBackPressed()
    }

    override fun onDestroy() {
        saveSession()
        tabs.forEach {
            try {
                it.webView.destroy()
            } catch (error: Exception) {
                /* уже освобождён */
            }
        }
        tabs.clear()
        super.onDestroy()
    }

    private fun handlePhotoResult(resultCode: Int, data: Intent?) {
        if (resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        try {
            val input = contentResolver.openInputStream(uri) ?: return
            val original = BitmapFactory.decodeStream(input)
            input.close()
            if (original == null) {
                toast("Не удалось прочитать фото")
                return
            }
            val scaled = Bitmap.createScaledBitmap(original, 180, 180, true)
            val out = java.io.ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 78, out)
            val base64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            accountPhoto = "data:image/jpeg;base64,$base64"
            prefs.edit().putString("acc_photo", accountPhoto).apply()
            pushAvatar(accountAvatar, accountPhoto)
            toast("Фото профиля обновлено")
            showAccountSheet()
        } catch (error: Exception) {
            toast("Не удалось обработать фото")
        }
    
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == PHOTO_PICK) {
            handlePhotoResult(resultCode, data)
            return
        }
        if (requestCode != REQ_FILE) {
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        val callback = fileCallback ?: return
        fileCallback = null
        val uri = if (resultCode == RESULT_OK) data?.data else null
        callback.onReceiveValue(if (uri != null) arrayOf(uri) else null)
    }

    private fun hideKeyboard() {
        try {
            val manager = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
            manager.hideSoftInputFromWindow(address.windowToken, 0)
        } catch (error: Exception) {
            /* клавиатура уже скрыта */
        }
        address.clearFocus()
    }

    /* Страховка от падений: диалог не показывается на закрывающемся экране,
       а необработанная ошибка сохраняется, чтобы её можно было разобрать. */
    private fun safeShow(dialog: Dialog) {
        if (isFinishing || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.JELLY_BEAN_MR1 && isDestroyed)) return
        applyGlassWindow(dialog.window)
        try {
            dialog.show()
        } catch (error: Exception) {
            toast("Не удалось открыть окно")
        }
    }

    /* «Жидкое стекло» для окон: системное размытие фона (Android 12+)
       и мягкое затемнение вместо плотной шторки. */
    private fun applyGlassWindow(window: android.view.Window?) {
        if (!glassMode || window == null) return
        try {
            window.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            window.setDimAmount(0.34f)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = getSystemService(android.view.WindowManager::class.java)
                if (manager != null && manager.isCrossWindowBlurEnabled) {
                    window.addFlags(android.view.WindowManager.LayoutParams.FLAG_BLUR_BEHIND)
                    val params = window.attributes
                    params.blurBehindRadius = dp(28)
                    window.attributes = params
                }
            }
        } catch (error: Exception) {
            /* размытие не поддерживается — панели остаются полупрозрачными */
        }
    }

    private fun installCrashGuard() {
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            try {
                prefs.edit().putString("last_crash", error.stackTraceToString().take(6000)).apply()
            } catch (inner: Exception) {
                /* не мешаем падению */
            }
            previous?.uncaughtException(thread, error)
        }
    }

    private fun hostOf(url: String): String = try {
        Uri.parse(url).host?.removePrefix("www.") ?: url
    } catch (error: Exception) {
        url
    }

    private fun toast(message: String) {
        try {
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
        } catch (error: Exception) {
            /* окно уже закрыто */
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        /* Главная страница лежит внутри APK, поэтому открывается без интернета. */
        private const val HOME_URL = "file:///android_asset/home.html"
        private const val START_URL = HOME_URL
        private const val SEARCH_URL = "https://1metroharta.github.io/metrosearch/"
        private const val VERSION_URL = "https://raw.githubusercontent.com/1metroharta/metrobrowser/main/docs/version.json"
        private const val LEGACY_VERSION_URL = "https://raw.githubusercontent.com/1metroharta/metrobrowser/main/package.json"
        /* Релиз android-latest всегда перезаписывается свежей сборкой (см. android.yml). */
        private const val APK_URL = "https://github.com/1metroharta/metrobrowser/releases/download/android-latest/metrobrowser.apk"
        private const val RELEASES_URL = "https://github.com/1metroharta/metrobrowser/releases"
        private const val DESKTOP_UA =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) " +
                "Chrome/124.0.0.0 Safari/537.36 Metrobrowser/1.5"
        private const val REQ_FILE = 41

        /* Следит за выделением текста на странице и отдаёт его в приложение. */
        private val METRO_SELECTION_SCRIPT = """
            (function () {
              if (window.__mbSelectionHook) return;
              window.__mbSelectionHook = true;
              var last = '';
              setInterval(function () {
                try {
                  var sel = window.getSelection ? window.getSelection() : null;
                  var text = sel ? String(sel) : '';
                  if (text !== last) {
                    last = text;
                    if (window.MetroAndroid && window.MetroAndroid.selection) {
                      window.MetroAndroid.selection(text);
                    }
                  }
                } catch (e) {}
              }, 400);
            })();
        """.trimIndent()
    }
}
