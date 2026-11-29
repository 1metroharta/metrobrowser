package io.github.metroharta.metrobrowser

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.text.TextUtils
import android.view.View
import android.view.ViewGroup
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
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

class MainActivity : Activity() {

    private data class Tab(
        val id: Int,
        val webView: WebView,
        var title: String = "Новая вкладка",
        var url: String = "",
    )

    private data class Entry(val url: String, val title: String)

    private lateinit var prefs: SharedPreferences
    private lateinit var address: EditText
    private lateinit var progress: ProgressBar
    private lateinit var webContainer: FrameLayout
    private lateinit var tabChips: LinearLayout
    private lateinit var starButton: ImageButton
    private lateinit var backButton: ImageButton
    private lateinit var forwardButton: ImageButton

    private val tabs = mutableListOf<Tab>()
    private var activeId = 0
    private var nextId = 1

    private val history = mutableListOf<Entry>()
    private val bookmarks = mutableListOf<Entry>()

    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val activeTab: Tab?
        get() = tabs.firstOrNull { it.id == activeId }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        prefs = getSharedPreferences("metrobrowser", MODE_PRIVATE)
        loadLists()

        address = findViewById(R.id.address)
        progress = findViewById(R.id.progress)
        webContainer = findViewById(R.id.webContainer)
        tabChips = findViewById(R.id.tabChips)
        starButton = findViewById(R.id.star)
        backButton = findViewById(R.id.back)
        forwardButton = findViewById(R.id.forward)

        findViewById<ImageButton>(R.id.newTab).setOnClickListener { createTab(null) }
        findViewById<ImageButton>(R.id.reload).setOnClickListener { activeTab?.webView?.let { if (it.progress < 100) it.stopLoading() else it.reload() } }
        findViewById<ImageButton>(R.id.home).setOnClickListener { navigate(START_URL) }
        findViewById<ImageButton>(R.id.back).setOnClickListener { goBack() }
        findViewById<ImageButton>(R.id.forward).setOnClickListener { activeTab?.webView?.let { if (it.canGoForward()) it.goForward() } }
        findViewById<ImageButton>(R.id.tabs).setOnClickListener { showTabs() }
        findViewById<ImageButton>(R.id.more).setOnClickListener { showMenu(it) }
        starButton.setOnClickListener { toggleBookmark() }

        address.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                navigate(address.text.toString())
                hideKeyboard()
                true
            } else {
                false
            }
        }

        if (!restoreSession()) createTab(START_URL)
        handleIntent(intent)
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
        webView.loadUrl(url ?: START_URL)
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
                allowFileAccess = false
                allowContentAccess = true
                setSupportMultipleWindows(true)
                userAgentString = userAgentString + " Metrobrowser/1.0"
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
                progress.visibility = View.VISIBLE
                if (tab.id == activeId) syncAddress()
            }

            override fun onPageFinished(view: WebView, url: String?) {
                tab.url = url ?: tab.url
                tab.title = view.title?.takeIf { it.isNotBlank() } ?: tab.url.ifBlank { "Новая вкладка" }
                addHistory(tab.url, tab.title)
                if (tab.id == activeId) {
                    progress.visibility = View.GONE
                    syncAddress()
                    syncNavigation()
                    syncStar()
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
        renderChips()
        tab.webView.requestFocus()
    }

    private fun closeTab(tab: Tab) {
        val index = tabs.indexOf(tab)
        if (index < 0) return
        tab.webView.stopLoading()
        webContainer.removeView(tab.webView)
        tab.webView.destroy()
        tabs.removeAt(index)

        if (tabs.isEmpty()) {
            createTab(START_URL)
            return
        }
        if (activeId == tab.id) selectTab(tabs[(index - 1).coerceAtLeast(0)])
        else renderChips()
        saveSession()
    }

    private fun renderChips() {
        tabChips.removeAllViews()
        tabs.forEach { tab ->
            val active = tab.id == activeId
            val chip = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = android.view.Gravity.CENTER_VERTICAL
                setPadding(dp(10), 0, dp(6), 0)
                layoutParams = LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    dp(32),
                ).apply { marginEnd = dp(4) }
                background = GradientDrawable().apply {
                    cornerRadius = dp(9).toFloat()
                    setColor(if (active) getColor(R.color.panel) else Color.TRANSPARENT)
                    if (active) setStroke(dp(1), getColor(R.color.line))
                }
                setOnClickListener { selectTab(tab) }
            }

            val label = TextView(this).apply {
                text = tab.title
                maxWidth = dp(116)
                ellipsize = TextUtils.TruncateAt.END
                setSingleLine(true)
                textSize = 12.5f
                setTextColor(getColor(if (active) R.color.ink else R.color.muted))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            }

            val close = TextView(this).apply {
                text = "✕"
                textSize = 12f
                setPadding(dp(7), 0, dp(2), 0)
                setTextColor(getColor(R.color.muted))
                setOnClickListener { closeTab(tab) }
            }

            chip.addView(label)
            chip.addView(close)
            tabChips.addView(chip)
        }
    }

    /* ── Адрес, навигация ────────────────────────────────── */

    private fun syncAddress() {
        val tab = activeTab ?: return
        val value = tab.url
        if (address.text.toString() != value) {
            address.setText(value)
            address.setSelection(address.text.length)
        }
        title = if (tab.title.isBlank()) "Metrobrowser" else "${tab.title} — Metrobrowser"
    }

    private fun syncNavigation() {
        val webView = activeTab?.webView
        backButton.alpha = if (webView?.canGoBack() == true) 1f else 0.35f
        forwardButton.alpha = if (webView?.canGoForward() == true) 1f else 0.35f
    }

    private fun syncStar() {
        val url = activeTab?.url.orEmpty()
        val saved = bookmarks.any { it.url == url }
        starButton.imageTintList = ColorStateList.valueOf(getColor(if (saved) R.color.amber else R.color.ink))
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
    }

    private fun toUrl(input: String): String {
        if (looksLikeUrl(input)) {
            return if (input.startsWith("http://") || input.startsWith("https://")) input else "https://$input"
        }
        return searchUrl(input)
    }

    private fun looksLikeUrl(value: String): Boolean {
        if (value.isEmpty() || value.any { it.isWhitespace() }) return false
        if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("file://")) return true
        val host = value.substringBefore('/').substringBefore('?').substringBefore('#')
        return host.contains('.') && !host.startsWith(".") && !host.endsWith(".")
    }

    private fun searchUrl(query: String): String =
        "$SEARCH_URL?q=" + URLEncoder.encode(query, "UTF-8") + "&tab=web&page=1"

    /* ── Закладки и история ──────────────────────────────── */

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

    private fun loadLists() {
        val storedHistory = prefs.getString("history", null)
        val storedBookmarks = prefs.getString("bookmarks", null)
        history.clear()
        bookmarks.clear()
        history.addAll(decode(storedHistory))
        bookmarks.addAll(decode(storedBookmarks))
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
            .apply()
    }

    private fun encode(list: List<Entry>): String {
        val array = JSONArray()
        list.forEach { entry ->
            array.put(JSONObject().put("url", entry.url).put("title", entry.title))
        }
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

    /* ── Меню и диалоги ──────────────────────────────────── */

    private fun showMenu(anchor: View) {
        val popup = PopupMenu(this, anchor)
        popup.menu.add(0, 1, 0, "Новая вкладка")
        popup.menu.add(0, 2, 1, "Обновить")
        popup.menu.add(0, 3, 2, "Закладки")
        popup.menu.add(0, 4, 3, "История")
        popup.menu.add(0, 5, 4, "Найти в MetroSearch")
        popup.menu.add(0, 6, 5, "Поделиться страницей")
        popup.menu.add(0, 7, 6, "Закрыть вкладку")
        popup.menu.add(0, 8, 7, "О браузере")

        popup.setOnMenuItemClickListener { item ->
            when (item.itemId) {
                1 -> createTab(null)
                2 -> activeTab?.webView?.reload()
                3 -> showBookmarks()
                4 -> showHistory()
                5 -> navigate(SEARCH_URL)
                6 -> sharePage()
                7 -> activeTab?.let { closeTab(it) }
                8 -> showAbout()
            }
            true
        }
        popup.show()
    }

    private fun showTabs() {
        if (tabs.isEmpty()) return
        val titles = tabs.map { "${if (it.id == activeId) "• " else ""}${it.title}" }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Вкладки")
            .setItems(titles) { _, which ->
                tabs.getOrNull(which)?.let { selectTab(it) }
            }
            .setNeutralButton("Закрыть текущую") { _, _ -> activeTab?.let { closeTab(it) } }
            .setNegativeButton("Новая") { _, _ -> createTab(null) }
            .show()
    }

    private fun showBookmarks() {
        if (bookmarks.isEmpty()) {
            toast("Закладок пока нет")
            return
        }
        val titles = bookmarks.map { it.title.take(70) }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Закладки")
            .setItems(titles) { _, which ->
                bookmarks.getOrNull(which)?.let { navigate(it.url) }
            }
            .setNeutralButton("Очистить") { _, _ ->
                bookmarks.clear()
                saveLists()
                syncStar()
                toast("Закладки удалены")
            }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun showHistory() {
        if (history.isEmpty()) {
            toast("История пуста")
            return
        }
        val titles = history.take(60).map { "${it.title.take(52)} — ${hostOf(it.url)}" }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("История")
            .setItems(titles) { _, which ->
                history.getOrNull(which)?.let { navigate(it.url) }
            }
            .setNeutralButton("Очистить") { _, _ ->
                history.clear()
                saveLists()
                toast("История удалена")
            }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun showAbout() {
        AlertDialog.Builder(this)
            .setTitle("Metrobrowser 1.0")
            .setMessage(
                "Браузер проекта Metro.\n\n" +
                    "Поиск по умолчанию — MetroSearch.\n" +
                    "Стартовая страница: " + START_URL + "\n\n" +
                    "Вкладки, закладки, история, загрузки, поиск по странице — " +
                    "всё хранится только на этом устройстве.",
            )
            .setPositiveButton("Открыть MetroSearch") { _, _ -> navigate(SEARCH_URL) }
            .setNegativeButton("Закрыть", null)
            .show()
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
        tabs.forEach { it.webView.destroy() }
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
        val manager = getSystemService(INPUT_METHOD_SERVICE) as InputMethodManager
        manager.hideSoftInputFromWindow(address.windowToken, 0)
        address.clearFocus()
    }

    private fun hostOf(url: String): String = try {
        Uri.parse(url).host?.removePrefix("www.") ?: url
    } catch (error: Exception) {
        url
    }

    private fun toast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        private const val START_URL = "https://1metroharta.github.io/metrobrowser/start/"
        private const val SEARCH_URL = "https://1metroharta.github.io/metrosearch/"
        private const val REQ_FILE = 41
    }
}
