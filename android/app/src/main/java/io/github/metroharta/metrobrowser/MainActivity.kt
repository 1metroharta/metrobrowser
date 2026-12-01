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
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.provider.Settings
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.view.DragEvent
import android.view.GestureDetector
import android.view.Gravity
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
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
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
    )

    private data class Entry(val url: String, val title: String)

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

    private val groupColors = intArrayOf(
        Color.parseColor("#D8321F"),
        Color.parseColor("#E8A013"),
        Color.parseColor("#1C7A5E"),
        Color.parseColor("#3D6AD6"),
        Color.parseColor("#7B3A8F"),
        Color.parseColor("#0F8B8D"),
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

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("metrobrowser", MODE_PRIVATE)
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

        findViewById<ImageButton>(R.id.newTab).setOnClickListener { createTab(null) }
        findViewById<ImageButton>(R.id.back).setOnClickListener { goBack() }
        findViewById<ImageButton>(R.id.forward).setOnClickListener {
            activeTab?.webView?.let { if (it.canGoForward()) it.goForward() }
        }
        starButton.setOnClickListener { toggleBookmark() }
        translateButton.setOnClickListener { toggleTranslate() }

        installAddressBehaviour()
        buildBottomBar()
        installCrashGuard()

        if (!restoreSession()) createTab(START_URL)
        handleIntent(intent)

        bottomBar.post { checkForUpdates(false) }
    }

    /* ── Нижняя панель ───────────────────────────────────── */

    private fun buildBottomBar() {
        bottomBar.removeAllViews()
        bottomBar.addView(dockItem(R.drawable.ic_home, getString(R.string.home)) { navigate(START_URL) })
        bottomBar.addView(dockItem(R.drawable.ic_reload, "Обновить") {
            val view = activeTab?.webView ?: return@dockItem
            if (view.progress < 100) view.stopLoading() else view.reload()
        })
        bottomBar.addView(dockItemWithBadge(R.drawable.ic_tabs, "Вкладки") { showTabs() })
        bottomBar.addView(dockItem(R.drawable.ic_more, "Меню") { view -> showMenu(view) })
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
    private fun createTab(url: String?, select: Boolean = true): Tab {
        val webView = WebView(this)
        val tab = Tab(nextId++, webView)
        tabs.add(tab)
        webContainer.addView(
            webView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )
        configure(webView, tab)
        val target = url ?: START_URL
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
                userAgentString = userAgentString + " Metrobrowser/1.2"
            }
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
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

            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                tab.url = url ?: ""
                translatedTabId = -1
                progress.visibility = View.VISIBLE
                if (tab.id == activeId) syncAddress()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                tab.url = url ?: tab.url
                tab.title = view.title?.takeIf { it.isNotBlank() } ?: if (isHome(tab.url)) "Главная страница" else tab.url.ifBlank { "Новая вкладка" }
                if (tab.url.startsWith("http")) {
                    addHistory(tab.url, tab.title)
                    rememberUrl(tab.url, tab.title)
                }
                if (tab.id == activeId) {
                    progress.visibility = View.GONE
                    syncAddress()
                    syncNavigation()
                    syncStar()
                    updateTranslateTint()
                }
                renderChips()
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                if (!request.isForMainFrame) return
                progress.visibility = View.GONE
                toast("Не удалось открыть: ${error.description}")
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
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
        activeId = tab.id
        tabs.forEach { it.webView.visibility = if (it.id == tab.id) View.VISIBLE else View.GONE }
        syncAddress()
        syncNavigation()
        syncStar()
        updateTranslateTint()
        renderChips()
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
        if (translatedTabId == tab.id) translatedTabId = -1

        if (tabs.isEmpty()) {
            createTab(START_URL)
            return
        }
        if (activeId == tab.id) selectTab(tabs[(index - 1).coerceAtLeast(0)]) else renderChips()
        saveSession()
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
        translatedTabId = -1
        createTab(START_URL)
    }

    private fun isHome(url: String?): Boolean =
        url.isNullOrBlank() || url == "about:blank" || url.startsWith(HOME_URL) || url.startsWith("$HOME_URL#")

    private fun tabUrlOrNull(tab: Tab?): String? {
        val url = tab?.url.orEmpty()
        return if (url.isBlank() || isHome(url)) null else url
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
            setColor(getColor(R.color.panel))
            setStroke(dp(1), getColor(R.color.line))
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

    /* Верхняя панель телефона: иконка активной вкладки и их число. */
    private fun renderChips() {
        tabChips.removeAllViews()
        val tab = activeTab ?: return
        val group = groups.firstOrNull { it.tabs.contains(tab.id) }
        val chip = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(5), dp(3), dp(10), dp(3))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(38))
            background = surface(13)
            setOnClickListener { showTabs() }
            setOnTouchListener(SwipeDown { closeTab(tab) })
        }
        chip.addView(badge(letterOf(tab), 26, R.color.ink, R.color.panel))
        chip.addView(TextView(this).apply {
            text = tabs.size.toString()
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            setPadding(dp(8), 0, 0, 0)
        })
        if (group != null) {
            chip.addView(View(this).apply {
                layoutParams = LinearLayout.LayoutParams(dp(8), dp(8)).apply { marginStart = dp(6) }
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(group.color)
                }
            })
        }
        tabChips.addView(chip)
        if (::tabsBadge.isInitialized) tabsBadge.text = tabs.size.toString()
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
        val tab = activeTab
        val on = tab != null && translatedTabId == tab.id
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

    private fun searchUrl(query: String): String =
        "$SEARCH_URL?q=" + URLEncoder.encode(query, "UTF-8") + "&tab=web&page=1"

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
        history.add(0, Entry(url, title))
        while (history.size > 500) history.removeAt(history.size - 1)
        saveLists()
    }

    private fun rememberUrl(url: String, title: String) {
        if (!url.startsWith("http")) return
        urlCache.removeAll { it.url == url }
        urlCache.add(0, Entry(url, title))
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
                if (url.isBlank()) null else Entry(url, item.optString("title", url))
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
        list.forEach { entry -> array.put(JSONObject().put("url", entry.url).put("title", entry.title)) }
        return array.toString()
    }

    private fun saveSession() {
        val array = JSONArray()
        tabs.forEach { array.put(it.url) }
        prefs.edit().putString("session", array.toString()).putInt("active", activeId).apply()
    }

    private fun restoreSession(): Boolean {
        val raw = prefs.getString("session", null) ?: return false
        val urls = try {
            val array = JSONArray(raw)
            (0 until array.length()).map { array.optString(it) }.filter { it.isNotBlank() }
        } catch (error: Exception) {
            return false
        }
        if (urls.isEmpty()) return false
        urls.take(12).forEach { createTab(it, select = false) }
        val wanted = prefs.getInt("active", -1)
        selectTab(tabs.firstOrNull { it.id == wanted } ?: tabs.last())
        return true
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

    private fun ungroupTab(tabId: Int) {
        groups.forEach { it.tabs.remove(tabId) }
        groups.removeAll { it.tabs.size < 2 }
        saveGroups()
    }

    /* ── Все вкладки: карточки и группы ──────────────────── */

    private fun showTabs() {
        if (tabs.isEmpty()) return
        val dialog = Dialog(this)
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

        fun rebuild() {
            body.removeAllViews()
            val inGroup = groups.flatMap { it.tabs }.toSet()

            tabs.filter { !inGroup.contains(it.id) }.forEach { body.addView(tabCard(it, dialog, { rebuild() }), cardParams()) }

            groups.forEach { group ->
                body.addView(groupBlock(group, dialog, { rebuild() }), LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                ).apply { bottomMargin = dp(8) })
            }
        }

        rebuild()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(14), dp(14), dp(10))
            background = surface(22)
        }

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(TextView(this).apply {
            text = "Вкладки"
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34))
            setOnClickListener { dialog.dismiss() }
        })
        root.addView(head)

        root.addView(TextView(this).apply {
            text = "Зажмите вкладку и перетащите на другую — получится группа. Удержание без движения откроет действия."
            textSize = 11f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(2), 0, dp(8))
        })

        val scroll = ScrollView(this)
        scroll.addView(body)
        root.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        val foot = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(8), 0, 0)
        }
        foot.addView(TextView(this).apply {
            text = "+ Новая вкладка"
            textSize = 12.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(11), 0, dp(11))
            background = rounded(R.color.soft, 12)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) }
            setOnClickListener {
                createTab(null)
                dialog.dismiss()
            }
        })
        foot.addView(TextView(this).apply {
            text = "Закрыть все вкладки"
            textSize = 12.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.red))
            setPadding(0, dp(11), 0, dp(11))
            background = rounded(R.color.soft, 12)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener {
                closeAllTabs()
                dialog.dismiss()
            }
        })
        root.addView(foot)

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        safeShow(dialog)
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.95f).toInt(),
            (resources.displayMetrics.heightPixels * 0.88f).toInt(),
        )
    }

    private fun cardParams() = LinearLayout.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.WRAP_CONTENT,
    ).apply { bottomMargin = dp(7) }

    private fun groupBlock(group: Group, dialog: Dialog, rebuild: () -> Unit): View {
        val block = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            background = rounded(R.color.soft, 16)
        }

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(9), dp(9)).apply { marginEnd = dp(7) }
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(group.color)
            }
        })
        val nameField = EditText(this).apply {
            setText(group.name)
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            setBackgroundColor(Color.TRANSPARENT)
            setSingleLine(true)
            setPadding(0, 0, dp(4), 0)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        nameField.setOnFocusChangeListener { _, hasFocus ->
            if (!hasFocus) {
                group.name = nameField.text.toString().ifBlank { "Группа" }
                saveGroups()
                renderChips()
            }
        }
        head.addView(nameField)
        head.addView(TextView(this).apply {
            text = "Закрыть группу"
            textSize = 10.5f
            setTextColor(getColor(R.color.red))
            setPadding(dp(6), dp(4), dp(6), dp(4))
            setOnClickListener {
                group.tabs.toList().forEach { id -> tabs.firstOrNull { it.id == id }?.let { closeTab(it) } }
                groups.remove(group)
                saveGroups()
                rebuild()
                renderChips()
            }
        })
        block.addView(head)

        group.tabs.toList().forEach { id ->
            tabs.firstOrNull { it.id == id }?.let { block.addView(tabCard(it, dialog, { rebuild() }), cardParams()) }
        }
        return block
    }

    private fun tabCard(tab: Tab, dialog: Dialog, rebuild: () -> Unit): View {
        val active = tab.id == activeId
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(10), dp(9), dp(10), dp(8))
            background = GradientDrawable().apply {
                cornerRadius = dp(14).toFloat()
                setColor(getColor(R.color.panel))
                setStroke(dp(if (active) 2 else 1), getColor(if (active) R.color.amber else R.color.line))
            }
            setOnClickListener {
                selectTab(tab)
                dialog.dismiss()
            }
        }

        val top = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        top.addView(badge(letterOf(tab), 28, R.color.ink, R.color.panel))
        top.addView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(9), 0, dp(6), 0)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = tab.title.ifBlank { "Главная страница" }
                textSize = 13f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setTextColor(getColor(R.color.ink))
            })
            addView(TextView(this@MainActivity).apply {
                text = if (isHome(tab.url)) "главная страница" else hostOf(tab.url)
                textSize = 10f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setTextColor(getColor(R.color.muted))
            })
        })
        top.addView(TextView(this).apply {
            text = "⋮"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(30), dp(30))
            background = rounded(R.color.soft, 9)
            setOnClickListener { showTabActions(it, tab, dialog, { rebuild() }) }
        })
        card.addView(top)

        val actions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(7), 0, 0)
        }
        actions.addView(TextView(this).apply {
            text = "Закрыть вкладку"
            textSize = 11.5f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.red))
            setPadding(0, dp(7), 0, dp(7))
            background = rounded(R.color.soft, 9)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { closeTab(tab) }
        })
        card.addView(actions)

        /* Удержание начинает перетаскивание, отпускание без попадания — меню. */
        card.setOnLongClickListener {
            draggingTabId = tab.id
            card.performHapticFeedback(android.view.HapticFeedbackConstants.LONG_PRESS)
            card.startDragAndDrop(
                ClipData.newPlainText("tab", tab.id.toString()),
                View.DragShadowBuilder(card),
                tab.id,
                0,
            )
            true
        }
        card.setOnDragListener { view, event ->
            when (event.action) {
                DragEvent.ACTION_DRAG_STARTED -> true
                DragEvent.ACTION_DRAG_ENTERED -> {
                    if (draggingTabId != tab.id) {
                        view.background = GradientDrawable().apply {
                            cornerRadius = dp(14).toFloat()
                            setColor(getColor(R.color.soft))
                            setStroke(dp(2), getColor(R.color.red))
                        }
                    }
                    true
                }
                DragEvent.ACTION_DRAG_EXITED -> {
                    view.background = GradientDrawable().apply {
                        cornerRadius = dp(14).toFloat()
                        setColor(getColor(R.color.panel))
                        setStroke(dp(if (active) 2 else 1), getColor(if (active) R.color.amber else R.color.line))
                    }
                    true
                }
                DragEvent.ACTION_DROP -> {
                    val source = draggingTabId
                    draggingTabId = -1
                    val group = groupTabs(source, tab.id)
                    if (group != null) {
                        toast("Группа «${group.name}»")
                        rebuild()
                        renderChips()
                    }
                    true
                }
                DragEvent.ACTION_DRAG_ENDED -> {
                    if (!event.result && draggingTabId == tab.id) {
                        draggingTabId = -1
                        showTabActions(view, tab, dialog, { rebuild() })
                    }
                    true
                }
                else -> false
            }
        }
        return card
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
        row("Перевести страницу") {
            selectTab(tab)
            toggleTranslate()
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

    /* ── Компактное меню ─────────────────────────────────── */

    private fun showMenu(anchor: View) {
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(12), dp(12), dp(10))
            background = surface(22)
            elevation = dp(16).toFloat()
        }

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = "Metrobrowser"
                textSize = 15f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(getColor(R.color.ink))
            })
            addView(TextView(this@MainActivity).apply {
                text = "версия $appVersion · MetroSearch"
                textSize = 10.5f
                setTextColor(getColor(R.color.muted))
            })
        })
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 15f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(32), dp(32))
            background = rounded(R.color.soft, 10)
        })
        panel.addView(head)

        var popup: PopupWindow? = null
        head.getChildAt(1).setOnClickListener { popup?.dismiss() }

        val quick = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(0, dp(10), 0, dp(8))
        }
        fun quickTile(glyph: String, label: String, action: () -> Unit) {
            quick.addView(LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                setPadding(0, dp(9), 0, dp(8))
                background = rounded(R.color.soft, 12)
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(5) }
                setOnClickListener {
                    popup?.dismiss()
                    action()
                }
                addView(TextView(this@MainActivity).apply {
                    text = glyph
                    textSize = 15f
                    setTextColor(getColor(R.color.ink))
                })
                addView(TextView(this@MainActivity).apply {
                    text = label
                    textSize = 10f
                    setTextColor(getColor(R.color.muted))
                    setPadding(0, dp(3), 0, 0)
                })
            })
        }
        quickTile("+", "Новая") { createTab(null) }
        quickTile("◷", "История") { showHistory() }
        quickTile("★", "Закладки") { showBookmarks() }
        quickTile("↓", "Загрузки") { showDownloads() }
        panel.addView(quick)

        val rows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        panel.addView(rows)

        fun menuRow(glyph: String, title: String, note: String?, badgeText: String? = null, action: () -> Unit) {
            rows.addView(LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(6), dp(10), dp(6), dp(10))
                background = ripple()
                setOnClickListener {
                    popup?.dismiss()
                    action()
                }
                addView(TextView(this@MainActivity).apply {
                    text = glyph
                    textSize = 13f
                    gravity = Gravity.CENTER
                    setTextColor(getColor(R.color.ink))
                    layoutParams = LinearLayout.LayoutParams(dp(26), dp(26))
                    background = rounded(R.color.soft, 8)
                })
                addView(LinearLayout(this@MainActivity).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(dp(10), 0, dp(6), 0)
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                    addView(TextView(this@MainActivity).apply {
                        text = title
                        textSize = 13f
                        setTextColor(getColor(R.color.ink))
                    })
                    if (note != null) addView(TextView(this@MainActivity).apply {
                        text = note
                        textSize = 10.5f
                        setTextColor(getColor(R.color.muted))
                    })
                })
                if (badgeText != null) addView(TextView(this@MainActivity).apply {
                    text = badgeText
                    textSize = 9.5f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(getColor(R.color.red))
                    setPadding(dp(7), dp(3), dp(7), dp(3))
                    background = rounded(R.color.soft, 9)
                })
            })
        }

        val translated = activeTab != null && translatedTabId == activeTab?.id
        menuRow("文", "Перевести страницу", if (translated) "показать оригинал" else "на русский, в реальном времени") { toggleTranslate() }
        menuRow("↓", "Центр обновления", "проверить новую версию из GitHub", if (updateAvailable) "new" else null) { showUpdateCenter() }
        menuRow("⌕", "Найти на странице", null) { showFind() }
        menuRow("M", "MetroSearch", "поиск проекта") { navigate(SEARCH_URL) }
        menuRow("↗", "Поделиться", null) { sharePage() }
        menuRow("i", "О браузере", "$appVersion · что нового") { showAbout() }

        val width = (resources.displayMetrics.widthPixels * 0.94f).toInt().coerceAtMost(dp(360))
        popup = PopupWindow(panel, width, ViewGroup.LayoutParams.WRAP_CONTENT, true).apply {
            isOutsideTouchable = true
            setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            elevation = dp(18).toFloat()
        }
        popup.showAtLocation(anchor, Gravity.BOTTOM or Gravity.END, dp(8), dp(88))
        panel.pivotX = panel.width.toFloat()
        panel.pivotY = panel.height.toFloat()
        panel.scaleX = 0.9f
        panel.scaleY = 0.9f
        panel.alpha = 0f
        panel.animate().scaleX(1f).scaleY(1f).alpha(1f).setDuration(200).setInterpolator(DecelerateInterpolator()).start()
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

    private fun toggleTranslate() {
        val tab = activeTab ?: return
        if (isHome(tab.url)) {
            toast("Сначала откройте страницу")
            return
        }
        val script = try {
            assets.open("translate.js").bufferedReader().use { it.readText() }
        } catch (error: Exception) {
            toast("Скрипт перевода не встроен")
            return
        }
        try {
            tab.webView.evaluateJavascript(script) { value ->
                val on = value?.contains("on") == true && value?.contains("off") != true
                translatedTabId = if (on) tab.id else -1
                updateTranslateTint()
                toast(if (on) "Страница переведена на русский" else "Показан оригинал страницы")
            }
        } catch (error: Exception) {
            toast("Не удалось перевести страницу")
        }
    }

    /* ── Центр обновления ────────────────────────────────── */

    private var updateAvailable = false

    private fun checkForUpdates(showDialog: Boolean) {
        Thread {
            val latest = fetchLatestVersion()
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                val hasUpdate = latest != null && compareVersions(latest, appVersion) > 0
                updateAvailable = hasUpdate
                if (showDialog) showUpdateDialog(latest, hasUpdate)
            }
        }.start()
    }

    private fun fetchLatestVersion(): String? {
        return try {
            val connection = URL(VERSION_URL).openConnection() as HttpURLConnection
            connection.connectTimeout = 8000
            connection.readTimeout = 8000
            connection.setRequestProperty("Accept", "application/json")
            val text = connection.inputStream.bufferedReader().use { it.readText() }
            connection.disconnect()
            JSONObject(text).optString("version").takeIf { it.isNotBlank() }
        } catch (error: Exception) {
            null
        }
    }

    private fun compareVersions(a: String, b: String): Int {
        val left = a.split(".").map { it.toIntOrNull() ?: 0 }
        val right = b.split(".").map { it.toIntOrNull() ?: 0 }
        for (index in 0 until maxOf(left.size, right.size)) {
            val diff = (left.getOrNull(index) ?: 0) - (right.getOrNull(index) ?: 0)
            if (diff != 0) return diff
        }
        return 0
    }

    private fun showUpdateCenter() {
        showUpdateDialog(null, false)
        checkForUpdates(true)
    }

    private fun showUpdateDialog(latest: String?, hasUpdate: Boolean) {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(16), dp(18), dp(16))
            background = surface(22)
        }
        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(TextView(this).apply {
            text = "Центр обновления"
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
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

        val info = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = rounded(R.color.soft, 12)
        }
        fun infoRow(label: String, value: String) {
            info.addView(TextView(this).apply {
                text = "$label: $value"
                textSize = 12.5f
                setTextColor(getColor(R.color.ink))
                setPadding(0, dp(2), 0, dp(2))
            })
        }
        infoRow("Установлено", appVersion)
        infoRow("Последняя доступная", latest ?: "нет данных")
        root.addView(info)

        root.addView(TextView(this).apply {
            text = when {
                latest == null -> "Не удалось проверить обновления. Проверьте интернет и попробуйте снова."
                hasUpdate -> "Доступна новая версия. Нажмите «Обновиться» — APK скачается и установится поверх текущей версии, удалять приложение не нужно."
                else -> "У вас самая новая версия. Обновление не требуется."
            }
            textSize = 12f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(10), 0, dp(10))
        })

        if (hasUpdate) {
            root.addView(TextView(this).apply {
                text = "Обновиться до $latest"
                textSize = 13.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.panel))
                setPadding(0, dp(13), 0, dp(13))
                background = GradientDrawable().apply {
                    cornerRadius = dp(13).toFloat()
                    setColor(getColor(R.color.red))
                }
                setOnClickListener {
                    dialog.dismiss()
                    startApkUpdate()
                }
            })
        }

        root.addView(TextView(this).apply {
            text = "Проверить снова"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(12), 0, dp(12))
            background = rounded(R.color.soft, 13)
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
        try {
            /* Старый файл мог остаться от прошлой попытки: DownloadManager
               дописывал бы в него, и установщик снова запускал старый APK. */
            File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "metrobrowser-update.apk").delete()
            val request = DownloadManager.Request(Uri.parse(APK_URL)).apply {
                setTitle("Metrobrowser $appVersion")
                setMimeType("application/vnd.android.package-archive")
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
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
            toast("Не удалось начать загрузку обновления")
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
                "• Группы вкладок: зажмите вкладку и перетащите на другую.\n" +
                "• У каждой вкладки кнопка «Закрыть вкладку», внизу — «Закрыть все».\n" +
                "• Главная страница: конструктор, погода, новости, матчи.\n" +
                "• Перевод страниц в реальном времени.\n" +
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

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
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
        try {
            dialog.show()
        } catch (error: Exception) {
            toast("Не удалось открыть окно")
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
        private const val VERSION_URL = "https://raw.githubusercontent.com/1metroharta/metrobrowser/main/package.json"
        /* Релиз android-latest всегда перезаписывается свежей сборкой (см. android.yml). */
        private const val APK_URL = "https://github.com/1metroharta/metrobrowser/releases/download/android-latest/metrobrowser.apk"
        private const val RELEASES_URL = "https://github.com/1metroharta/metrobrowser/releases"
        private const val REQ_FILE = 41
    }
}
