package io.github.metroharta.metrobrowser

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Dialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.text.TextUtils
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
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.PopupMenu
import android.widget.ProgressBar
import android.widget.ScrollView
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
                userAgentString = userAgentString + " Metrobrowser/1.1"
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

    /* Верхняя панель телефона: только иконка активной вкладки и их число.
       Нажатие — все вкладки, свайп вниз — закрыть текущую. */
    private fun renderChips() {
        tabChips.removeAllViews()
        val tab = activeTab ?: return
        val chip = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(5), dp(3), dp(10), dp(3))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(38))
            background = rounded(R.color.panel, 13, stroke = true)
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
        tabChips.addView(chip)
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

    /* ── Адрес, навигация ────────────────────────────────── */

    private fun syncAddress() {
        val tab = activeTab ?: return
        val home = isHome(tab.url)
        val value = if (home) "" else tab.url
        if (address.text.toString() != value) {
            address.setText(value)
            address.setSelection(address.text.length)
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

    /* Меню «три точки»: раскрывается из правого нижнего угла в левый верхний
       и закрывается свайпом вниз. */
    private fun showMenu(anchor: View) {
        val dialog = Dialog(this, android.R.style.Theme_Translucent_NoTitleBar_Fullscreen)
        val root = FrameLayout(this).apply { setBackgroundColor(Color.argb(190, 8, 10, 14)) }
        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(12), dp(18), dp(18))
            background = GradientDrawable().apply {
                cornerRadius = dp(24).toFloat()
                setColor(getColor(R.color.panel))
            }
        }
        root.addView(
            panel,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )

        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(6), 0, dp(8))
        }
        head.addView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = "Metrobrowser"
                textSize = 17f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(getColor(R.color.ink))
            })
            addView(TextView(this@MainActivity).apply {
                text = "версия 1.1 · MetroSearch"
                textSize = 11f
                setTextColor(getColor(R.color.muted))
            })
        })
        head.addView(TextView(this).apply {
            text = "✕"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(36), dp(36))
            background = rounded(R.color.chrome, 11)
            setOnClickListener { closeMenu(panel, dialog) }
        })
        panel.addView(head)

        val body = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(6), 0, 0)
        }
        val rows = listOf(
            "История" to "◷",
            "Закладки" to "★",
            "Новая вкладка" to "+",
            "Дублировать" to "⧉",
            "Обновить" to "⟳",
            "MetroSearch" to "M",
            "Поделиться" to "↗",
            "О браузере" to "i",
        )
        var pair = 0
        while (pair < rows.size) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            for (slot in 0..1) {
                val entry = rows.getOrNull(pair + slot)
                if (entry == null) {
                    row.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
                } else {
                    row.addView(tile(entry.second, entry.first) {
                        closeMenu(panel, dialog, then = {
                            when (entry.first) {
                                "История" -> showHistory()
                                "Закладки" -> showBookmarks()
                                "Новая вкладка" -> createTab(null)
                                "Дублировать" -> createTab(tabUrlOrNull(activeTab))
                                "Обновить" -> activeTab?.webView?.reload()
                                "MetroSearch" -> navigate(SEARCH_URL)
                                "Поделиться" -> sharePage()
                                else -> showAbout()
                            }
                        })
                    })
                }
            }
            body.addView(row)
            pair += 2
        }

        val scroll = ScrollView(this)
        scroll.addView(body)
        panel.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
        panel.addView(
            TextView(this).apply {
                text = "Смахните вниз по полоске сверху, чтобы закрыть"
                textSize = 10.5f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.muted))
                setPadding(0, dp(6), 0, 0)
            },
        )
        panel.addView(
            TextView(this).apply {
                text = "▬"
                textSize = 14f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.line))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(18))
                setOnTouchListener(SwipeDown { closeMenu(panel, dialog) })
            },
            0,
        )

        dialog.setContentView(root)
        dialog.show()
        panel.post {
            panel.pivotX = panel.width.toFloat()
            panel.pivotY = panel.height.toFloat()
            panel.scaleX = 0.3f
            panel.scaleY = 0.3f
            panel.alpha = 0f
            panel.animate().scaleX(1f).scaleY(1f).alpha(1f)
                .setDuration(330)
                .setInterpolator(DecelerateInterpolator())
                .start()
        }
    }

    private fun closeMenu(panel: View, dialog: Dialog, then: (() -> Unit)? = null) {
        panel.animate().scaleX(0.3f).scaleY(0.3f).alpha(0f)
            .setDuration(210)
            .setInterpolator(AccelerateInterpolator())
            .withEndAction {
                dialog.dismiss()
                then?.invoke()
            }
            .start()
    }

    private fun tile(glyph: String, label: String, action: () -> Unit): View =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(6), dp(10), dp(6), dp(10))
            background = rounded(R.color.background, 16, stroke = true)
            layoutParams = LinearLayout.LayoutParams(0, dp(86), 1f).apply {
                marginEnd = dp(8)
                bottomMargin = dp(8)
            }
            setOnClickListener { action() }
            addView(TextView(this@MainActivity).apply {
                text = glyph
                textSize = 17f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.ink))
            })
            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 11.5f
                gravity = Gravity.CENTER
                setTextColor(getColor(R.color.ink))
                setPadding(0, dp(3), 0, 0)
            })
        }

    /* Все вкладки: вытянутые карточки с меню «три точки». */
    private fun showTabs() {
        if (tabs.isEmpty()) return
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(10))
            background = GradientDrawable().apply {
                cornerRadius = dp(22).toFloat()
                setColor(getColor(R.color.panel))
            }
        }
        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(TextView(this).apply {
            text = "Вкладки · ${tabs.size}"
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

        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(10), 0, 0)
        }
        val ordered = tabs.toList()
        var index = 0
        while (index < ordered.size) {
            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            for (column in 0..1) {
                val item = ordered.getOrNull(index + column)
                if (item != null) row.addView(tabCard(item, dialog))
                else row.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
            }
            list.addView(row)
            index += 2
        }
        val scroll = ScrollView(this)
        scroll.addView(list)
        root.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        root.addView(TextView(this).apply {
            text = "+  Новая вкладка"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(12), 0, dp(10))
            setOnClickListener {
                createTab(null)
                dialog.dismiss()
            }
        })

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.show()
        dialog.window?.setLayout(
            (resources.displayMetrics.widthPixels * 0.94f).toInt(),
            (resources.displayMetrics.heightPixels * 0.86f).toInt(),
        )
    }

    private fun tabCard(tab: Tab, dialog: Dialog): View {
        val active = tab.id == activeId
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(11), dp(10), dp(8), dp(10))
            layoutParams = LinearLayout.LayoutParams(0, dp(156), 1f).apply {
                marginEnd = dp(8)
                bottomMargin = dp(8)
            }
            background = GradientDrawable().apply {
                cornerRadius = dp(15).toFloat()
                setColor(getColor(if (active) R.color.background else R.color.chrome))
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
        top.addView(badge(letterOf(tab), 26, R.color.ink, R.color.panel))
        top.addView(TextView(this).apply {
            text = if (isHome(tab.url)) "главная" else hostOf(tab.url)
            textSize = 10f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setTextColor(getColor(R.color.muted))
            setPadding(dp(7), 0, dp(4), 0)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        top.addView(TextView(this).apply {
            text = "⋯"
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.muted))
            layoutParams = LinearLayout.LayoutParams(dp(26), dp(26))
            setOnClickListener { showTabActions(it, tab, dialog) }
        })
        card.addView(top)
        card.addView(TextView(this).apply {
            text = tab.title.ifBlank { "Главная страница" }
            textSize = 13f
            maxLines = 4
            ellipsize = TextUtils.TruncateAt.END
            setTextColor(getColor(R.color.ink))
            setPadding(0, dp(9), 0, 0)
        })
        return card
    }

    private fun showTabActions(anchor: View, tab: Tab, dialog: Dialog) {
        val saved = tab.url.startsWith("http") && bookmarks.any { it.url == tab.url }
        val popup = PopupMenu(this, anchor)
        popup.menu.add(0, 1, 0, "Дублировать вкладку")
        popup.menu.add(0, 2, 1, "Обновить")
        popup.menu.add(0, 3, 2, if (saved) "Убрать из закладок" else "В закладки")
        popup.menu.add(0, 4, 3, "Копировать адрес")
        popup.menu.add(0, 5, 4, "Закрыть другие")
        popup.menu.add(0, 6, 5, "Закрыть вкладку")
        popup.setOnMenuItemClickListener { item ->
            dialog.dismiss()
            when (item.itemId) {
                1 -> createTab(tabUrlOrNull(tab))
                2 -> tab.webView.reload()
                3 -> {
                    selectTab(tab)
                    toggleBookmark()
                    renderChips()
                }
                4 -> copyToClipboard(tab.url)
                5 -> tabs.toList().filter { it.id != tab.id }.forEach { closeTab(it) }
                6 -> closeTab(tab)
            }
            true
        }
        popup.show()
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
            history.take(60),
            onOpen = { navigate(it.url) },
            onClear = {
                history.clear()
                saveLists()
            },
        )
    }

    /* Полноценный экран списка вместо маленького диалога. */
    private fun showListPage(titleText: String, entries: List<Entry>, onOpen: (Entry) -> Unit, onClear: () -> Unit) {
        val dialog = Dialog(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(16), dp(16), dp(12))
            background = GradientDrawable().apply {
                cornerRadius = dp(22).toFloat()
                setColor(getColor(R.color.panel))
            }
        }
        val head = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        head.addView(TextView(this).apply {
            text = titleText
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        })
        head.addView(TextView(this).apply {
            text = "Очистить"
            textSize = 12f
            setTextColor(getColor(R.color.red))
            setPadding(dp(8), dp(6), dp(8), dp(6))
            setOnClickListener {
                onClear()
                dialog.dismiss()
                toast("Удалено")
            }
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
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(8), dp(9), dp(8), dp(9))
                setOnClickListener {
                    dialog.dismiss()
                    onOpen(entry)
                }
            }
            row.addView(badge(entry.title.trim().take(1).uppercase().ifBlank { "•" }, 30, R.color.chrome, R.color.ink))
            row.addView(LinearLayout(this).apply {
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
            list.addView(row)
        }
        val scroll = ScrollView(this)
        scroll.addView(list)
        root.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.show()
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
            background = GradientDrawable().apply {
                cornerRadius = dp(22).toFloat()
                setColor(getColor(R.color.panel))
            }
        }
        root.addView(TextView(this).apply {
            text = "Metrobrowser 1.1"
            textSize = 20f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(getColor(R.color.ink))
        })
        root.addView(TextView(this).apply {
            text = "Браузер проекта Metro.\n\n" +
                "Поиск по умолчанию — MetroSearch.\n" +
                "Главная страница встроена в приложение: обои и закреплённые страницы " +
                "хранятся в Local Storage и работают без интернета.\n\n" +
                "Новое в 1.1: карточки вкладок с меню «три точки», меню из правого нижнего угла, " +
                "иконка вкладки сверху — смахните вниз, чтобы закрыть."
            textSize = 13f
            setTextColor(getColor(R.color.muted))
            setPadding(0, dp(10), 0, dp(14))
        })
        root.addView(TextView(this).apply {
            text = "Открыть MetroSearch"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(getColor(R.color.panel))
            setPadding(0, dp(11), 0, dp(11))
            background = rounded(R.color.ink, 12)
            setOnClickListener {
                dialog.dismiss()
                navigate(SEARCH_URL)
            }
        })
        dialog.setContentView(root)
        dialog.window?.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
        dialog.show()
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
        /* Главная страница лежит внутри APK, поэтому открывается без интернета. */
        private const val HOME_URL = "file:///android_asset/home.html"
        private const val START_URL = HOME_URL
        private const val SEARCH_URL = "https://1metroharta.github.io/metrosearch/"
        private const val REQ_FILE = 41
    }
}
