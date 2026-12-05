import UIKit
import WebKit

/* Metrobrowser для iOS: вкладки, адресная строка с поиском MetroSearch,
   закладки, история, загрузки и поиск по странице. */

final class BrowserViewController: UIViewController {

    // MARK: - Константы

    private enum Constants {
        /* Главная страница лежит в бандле и отдаётся по схеме mbhome://. */
        static let homeURL = HomeSchemeHandler.url
        static let startURL = HomeSchemeHandler.url
        static let searchURL = "https://1metroharta.github.io/metrosearch/"
        static let maxHistory = 500
    }

    private enum Palette {
        static let background = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.055, green: 0.063, blue: 0.078, alpha: 1)
                : UIColor(red: 0.965, green: 0.957, blue: 0.933, alpha: 1)
        }
        static let chrome = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.078, green: 0.09, blue: 0.114, alpha: 1)
                : UIColor(red: 0.937, green: 0.925, blue: 0.89, alpha: 1)
        }
        static let panel = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.09, green: 0.106, blue: 0.133, alpha: 1)
                : UIColor(red: 1, green: 0.992, blue: 0.973, alpha: 1)
        }
        static let ink = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.949, green: 0.937, blue: 0.902, alpha: 1)
                : UIColor(red: 0.067, green: 0.075, blue: 0.094, alpha: 1)
        }
        static let muted = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.596, green: 0.627, blue: 0.682, alpha: 1)
                : UIColor(red: 0.42, green: 0.435, blue: 0.478, alpha: 1)
        }
        static let line = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.149, green: 0.169, blue: 0.204, alpha: 1)
                : UIColor(red: 0.886, green: 0.871, blue: 0.82, alpha: 1)
        }
        static let red = UIColor(red: 0.847, green: 0.196, blue: 0.122, alpha: 1)
        static let amber = UIColor(red: 0.91, green: 0.627, blue: 0.075, alpha: 1)
    }

    private struct Entry: Codable {
        let url: String
        let title: String
    }

    private static let seedHosts = [
        "google.com", "youtube.com", "github.com", "ru.wikipedia.org", "yandex.ru",
        "mail.ru", "vk.com", "ozon.ru", "wildberries.ru", "avito.ru", "kinopoisk.ru",
        "dzen.ru", "rutube.ru", "t.me", "lenta.ru", "ria.ru", "gosuslugi.ru",
        "1metroharta.github.io",
    ]

    private final class Page {
        let id: Int
        let webView: WKWebView
        var title: String = "Новая вкладка"
        var url: String = ""
        var progressObservation: NSKeyValueObservation?
        var titleObservation: NSKeyValueObservation?

        init(id: Int, webView: WKWebView) {
            self.id = id
            self.webView = webView
        }
    }

    // MARK: - Состояние

    private let webContainer = UIView()
    private let addressField = UITextField()
    private let progressView = UIProgressView(progressViewStyle: .bar)
    private let backButton = UIButton(type: .system)
    private let forwardButton = UIButton(type: .system)
    private let starButton = UIButton(type: .system)
    private let menuButton = UIButton(type: .system)
    private let tabChip = UIButton(type: .system)

    private var pages: [Page] = []
    private var activePageId = 0
    private var nextPageId = 1
    private var history: [Entry] = []
    private var bookmarks: [Entry] = []
    private var urlCache: [Entry] = []
    private var downloads: [ObjectIdentifier: URL] = [:]

    private var activePage: Page? {
        pages.first { $0.id == activePageId }
    }

    // MARK: - Жизненный цикл

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Palette.background
        loadLists()
        buildInterface()
        if !restoreSession() {
            _ = createPage(loadStart: true)
        }
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(persistSession),
            name: UIApplication.didEnterBackgroundNotification,
            object: nil
        )
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        view.backgroundColor = Palette.background
    }

    // MARK: - Интерфейс

    private func buildInterface() {
        let addressBar = UIView()
        addressBar.backgroundColor = Palette.background

        addressField.translatesAutoresizingMaskIntoConstraints = false
        addressField.backgroundColor = Palette.panel
        addressField.layer.cornerRadius = 20
        addressField.layer.borderWidth = 1
        addressField.layer.borderColor = Palette.line.cgColor
        addressField.textColor = Palette.ink
        addressField.tintColor = Palette.red
        addressField.font = .systemFont(ofSize: 14)
        addressField.placeholder = "Адрес или запрос в MetroSearch"
        addressField.autocapitalizationType = .none
        addressField.autocorrectionType = .no
        addressField.keyboardType = .webSearch
        addressField.returnKeyType = .go
        addressField.clearButtonMode = .whileEditing
        addressField.delegate = self
        addressField.leftView = UIView(frame: CGRect(x: 0, y: 0, width: 14, height: 1))
        addressField.leftViewMode = .always
        addressBar.addSubview(addressField)

        let reloadButton = iconButton("arrow.clockwise", action: #selector(reloadTapped))
        starButton.setImage(icon("star"), for: .normal)
        starButton.addTarget(self, action: #selector(starTapped), for: .touchUpInside)
        starButton.tintColor = Palette.ink
        [reloadButton, starButton].forEach {
            $0.translatesAutoresizingMaskIntoConstraints = false
            addressBar.addSubview($0)
        }

        NSLayoutConstraint.activate([
            addressField.leadingAnchor.constraint(equalTo: addressBar.leadingAnchor, constant: 12),
            addressField.centerYAnchor.constraint(equalTo: addressBar.centerYAnchor),
            addressField.heightAnchor.constraint(equalToConstant: 40),
            addressField.trailingAnchor.constraint(equalTo: reloadButton.leadingAnchor, constant: -6),
            reloadButton.widthAnchor.constraint(equalToConstant: 34),
            reloadButton.heightAnchor.constraint(equalToConstant: 40),
            reloadButton.centerYAnchor.constraint(equalTo: addressBar.centerYAnchor),
            reloadButton.trailingAnchor.constraint(equalTo: starButton.leadingAnchor, constant: -2),
            starButton.widthAnchor.constraint(equalToConstant: 34),
            starButton.heightAnchor.constraint(equalToConstant: 40),
            starButton.centerYAnchor.constraint(equalTo: addressBar.centerYAnchor),
            starButton.trailingAnchor.constraint(equalTo: addressBar.trailingAnchor, constant: -10),
        ])

        progressView.progressTintColor = Palette.red
        progressView.trackTintColor = .clear
        progressView.progress = 0

        let toolbar = UIStackView(arrangedSubviews: [
            iconButton("chevron.left", action: #selector(backTapped)),
            iconButton("chevron.right", action: #selector(forwardTapped)),
            iconButton("house", action: #selector(homeTapped)),
            iconButton("square.on.square", action: #selector(tabsTapped)),
            menuButton,
        ])
        toolbar.axis = .horizontal
        toolbar.distribution = .fillEqually
        toolbar.backgroundColor = Palette.chrome
        menuButton.setImage(icon("ellipsis"), for: .normal)
        menuButton.tintColor = Palette.ink
        menuButton.addTarget(self, action: #selector(menuTapped), for: .touchUpInside)

        backButton.setImage(icon("chevron.left"), for: .normal)
        forwardButton.setImage(icon("chevron.right"), for: .normal)

        webContainer.backgroundColor = Palette.background

        let tabBar = makeTabBar()
        let stack = UIStackView(arrangedSubviews: [tabBar, addressBar, progressView, webContainer, toolbar])
        stack.axis = .vertical
        stack.spacing = 0
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            stack.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            stack.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor),
            tabBar.heightAnchor.constraint(equalToConstant: 42),
            addressBar.heightAnchor.constraint(equalToConstant: 52),
            progressView.heightAnchor.constraint(equalToConstant: 2),
            toolbar.heightAnchor.constraint(equalToConstant: 52),
        ])
    }

    /* Верхняя панель телефона: только иконка вкладки и их число.
       Нажатие — все вкладки, свайп вниз — закрыть текущую. */
    private func makeTabBar() -> UIView {
        let bar = UIView()
        bar.backgroundColor = Palette.background

        tabChip.translatesAutoresizingMaskIntoConstraints = false
        tabChip.contentHorizontalAlignment = .leading
        tabChip.titleLabel?.font = .systemFont(ofSize: 13, weight: .semibold)
        tabChip.setTitleColor(Palette.ink, for: .normal)
        tabChip.backgroundColor = Palette.panel
        tabChip.layer.cornerRadius = 12
        tabChip.layer.borderWidth = 1
        tabChip.layer.borderColor = Palette.line.cgColor
        tabChip.contentEdgeInsets = UIEdgeInsets(top: 0, left: 10, bottom: 0, right: 12)
        tabChip.addTarget(self, action: #selector(tabsTapped), for: .touchUpInside)

        let hint = UILabel()
        hint.text = "Потяните вниз — закрыть вкладку"
        hint.font = .systemFont(ofSize: 10.5)
        hint.textColor = Palette.muted
        hint.translatesAutoresizingMaskIntoConstraints = false

        bar.addSubview(tabChip)
        bar.addSubview(hint)
        NSLayoutConstraint.activate([
            tabChip.leadingAnchor.constraint(equalTo: bar.leadingAnchor, constant: 12),
            tabChip.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
            tabChip.heightAnchor.constraint(equalToConstant: 34),
            hint.leadingAnchor.constraint(equalTo: tabChip.trailingAnchor, constant: 10),
            hint.centerYAnchor.constraint(equalTo: bar.centerYAnchor),
        ])

        tabChip.addGestureRecognizer(UIPanGestureRecognizer(target: self, action: #selector(handleTabChipPan(_:))))
        return bar
    }

    @objc private func handleTabChipPan(_ gesture: UIPanGestureRecognizer) {
        let translation = gesture.translation(in: view)
        switch gesture.state {
        case .changed:
            tabChip.transform = CGAffineTransform(translationX: 0, y: max(0, translation.y) * 0.6)
        case .ended, .cancelled:
            tabChip.transform = .identity
            if translation.y > 40, let page = activePage {
                closePage(page)
                showToast("Вкладка закрыта")
            }
        default:
            tabChip.transform = .identity
        }
    }

    private func icon(_ name: String) -> UIImage? {
        let configuration = UIImage.SymbolConfiguration(pointSize: 17, weight: .medium)
        return UIImage(systemName: name, withConfiguration: configuration)
    }

    private func iconButton(_ symbol: String, action: Selector) -> UIButton {
        let button = UIButton(type: .system)
        button.setImage(icon(symbol), for: .normal)
        button.tintColor = Palette.ink
        button.addTarget(self, action: action, for: .touchUpInside)
        return button
    }

    // MARK: - Вкладки

    @discardableResult
    private func createPage(loadStart: Bool) -> Page {
        let configuration = WKWebViewConfiguration()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = true
        configuration.websiteDataStore = .default()
        configuration.setURLSchemeHandler(HomeSchemeHandler(), forURLScheme: HomeSchemeHandler.scheme)

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.keyboardDismissMode = .interactive
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.isOpaque = false
        webView.backgroundColor = Palette.panel

        let page = Page(id: nextPageId, webView: webView)
        nextPageId += 1
        pages.append(page)

        webContainer.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: webContainer.topAnchor),
            webView.leadingAnchor.constraint(equalTo: webContainer.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: webContainer.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: webContainer.bottomAnchor),
        ])

        page.progressObservation = webView.observe(\.estimatedProgress, options: [.new]) { [weak self] view, _ in
            guard let self, page.id == self.activePageId else { return }
            let progress = Float(view.estimatedProgress)
            self.progressView.progress = progress
            self.progressView.isHidden = progress >= 1
        }

        page.titleObservation = webView.observe(\.title, options: [.new]) { [weak self] view, _ in
            guard let self, let title = view.title, !title.isEmpty else { return }
            page.title = title
            if page.id == self.activePageId {
                self.title = "\(title) — Metrobrowser"
            }
        }

        if loadStart, let url = URL(string: Constants.startURL) {
            webView.load(URLRequest(url: url))
        }

        selectPage(page)
        return page
    }

    private func selectPage(_ page: Page) {
        activePageId = page.id
        for item in pages {
            item.webView.isHidden = item.id != page.id
        }
        updateChrome()
        persistSession()
    }

    private func closePage(_ page: Page) {
        page.progressObservation?.invalidate()
        page.titleObservation?.invalidate()
        page.webView.stopLoading()
        page.webView.removeFromSuperview()
        pages.removeAll { $0.id == page.id }

        if pages.isEmpty {
            _ = createPage(loadStart: true)
            return
        }
        if activePageId == page.id, let next = pages.last {
            selectPage(next)
        }
        persistSession()
    }

    private func page(for webView: WKWebView) -> Page? {
        pages.first { $0.webView === webView }
    }

    // MARK: - Навигация

    private func navigate(_ input: String) {
        let value = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty, let page = activePage, let url = URL(string: toURL(value)) else { return }
        page.webView.load(URLRequest(url: url))
        addressField.resignFirstResponder()
    }

    private func toURL(_ input: String) -> String {
        if looksLikeURL(input) {
            return input.hasPrefix("http://") || input.hasPrefix("https://") ? input : "https://\(input)"
        }
        let encoded = input.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? input
        return "\(Constants.searchURL)?q=\(encoded)&tab=web&page=1"
    }

    private func looksLikeURL(_ value: String) -> Bool {
        if value.isEmpty || value.contains(where: { $0.isWhitespace }) { return false }
        if value.hasPrefix("http://") || value.hasPrefix("https://") || value.hasPrefix("file://") { return true }
        let host = value.components(separatedBy: CharacterSet(charactersIn: "/?#")).first ?? value
        return host.contains(".") && !host.hasPrefix(".") && !host.hasSuffix(".")
    }

    private func isHome(_ url: String?) -> Bool {
        guard let url, !url.isEmpty else { return true }
        return url.hasPrefix(HomeSchemeHandler.url)
    }

    private func hostOf(_ url: String) -> String {
        guard let host = URL(string: url)?.host else { return url }
        return host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
    }

    private func updateChip() {
        let page = activePage
        let home = isHome(page?.url)
        let source = (page?.title ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let letter = source.isEmpty ? "•" : String(source.prefix(1)).uppercased()
        tabChip.setTitle(home ? "⌂   \(pages.count)" : "\(letter)   \(pages.count)", for: .normal)
    }

    private func updateChrome() {
        guard let page = activePage else { return }
        let home = isHome(page.url)
        if !addressField.isFirstResponder {
            addressField.text = home ? nil : page.url
        }
        addressField.placeholder = home ? "Главная страница" : "Адрес или запрос в MetroSearch"
        title = home
            ? "Главная страница — Metrobrowser"
            : (page.title.isEmpty ? "Metrobrowser" : "\(page.title) — Metrobrowser")
        updateChip()
        backButton.isEnabled = page.webView.canGoBack
        forwardButton.isEnabled = page.webView.canGoForward
        backButton.alpha = page.webView.canGoBack ? 1 : 0.35
        forwardButton.alpha = page.webView.canGoForward ? 1 : 0.35
        let saved = bookmarks.contains { $0.url == page.url }
        starButton.tintColor = saved ? Palette.amber : Palette.ink
    }

    @objc private func backTapped() {
        guard let page = activePage else { return }
        if page.webView.canGoBack {
            page.webView.goBack()
        } else if pages.count > 1 {
            closePage(page)
        }
    }

    @objc private func forwardTapped() {
        activePage?.webView.goForward()
    }

    @objc private func reloadTapped() {
        guard let page = activePage else { return }
        if page.webView.isLoading {
            page.webView.stopLoading()
        } else if isHome(page.url) {
            loadHome(page)
        } else {
            page.webView.reload()
        }
    }

    private func loadHome(_ page: Page) {
        guard let url = URL(string: Constants.homeURL) else { return }
        page.webView.load(URLRequest(url: url))
    }

    @objc private func homeTapped() {
        guard let page = activePage else { return }
        loadHome(page)
    }

    private func closeAllPages() {
        let all = pages
        for page in all {
            page.titleObservation?.invalidate()
            page.webView.stopLoading()
            page.webView.removeFromSuperview()
            pages.removeAll { $0.id == page.id }
        }
        _ = createPage(loadStart: true)
        persistSession()
    }

    private func toggleTranslate() {
        guard let page = activePage, !isHome(page.url) else {
            showToast("Сначала откройте страницу")
            return
        }
        guard let path = Bundle.main.path(forResource: "translate", ofType: "js"),
              let script = try? String(contentsOfFile: path, encoding: .utf8) else {
            showToast("Скрипт перевода не найден")
            return
        }
        page.webView.evaluateJavaScript(script) { [weak self] result, _ in
            let on = (result as? String) == "on"
            self?.showToast(on ? "Страница переведена на русский" : "Показан оригинал страницы")
        }
    }

    private func showUpdateCenter() {
        let rawVersion = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "1.5.3"
        let current = rawVersion == "1.5.3" ? "B1.5.3" : rawVersion
        guard let url = URL(string: "https://raw.githubusercontent.com/1metroharta/metrobrowser/main/docs/version.json?t=\(Int(Date().timeIntervalSince1970 / 60))") else { return }
        URLSession.shared.dataTask(with: url) { [weak self] data, _, _ in
            var latest: String?
            if let data, let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
                latest = (object["ios"] as? [String: Any])?["version"] as? String
                    ?? object["version"] as? String
            }
            DispatchQueue.main.async {
                guard let self else { return }
                let has = latest.map { $0.compare(current, options: .numeric) == .orderedDescending } ?? false
                let text: String
                if let latest {
                    text = has
                        ? "Доступна версия \(latest). Установленная: \(current)."
                        : "У вас последняя версия \(current)."
                } else {
                    text = "Не удалось проверить обновления. Проверьте интернет."
                }
                let alert = UIAlertController(title: "Центр обновления", message: text, preferredStyle: .alert)
                if has, let latest, let link = URL(string: "https://github.com/1metroharta/metrobrowser/releases") {
                    alert.addAction(UIAlertAction(title: "Обновиться до \(latest)", style: .default) { _ in
                        UIApplication.shared.open(link)
                    })
                }
                alert.addAction(UIAlertAction(title: "Закрыть", style: .cancel))
                self.present(alert, animated: true)
            }
        }.resume()
    }

    private func duplicatePage(_ page: Page) {
        let copy = createPage(loadStart: false)
        if isHome(page.url) {
            loadHome(copy)
        } else if let url = URL(string: page.url) {
            copy.webView.load(URLRequest(url: url))
        }
    }

    // MARK: - Закладки, история

    private func toggleBookmark() {
        guard let page = activePage, page.url.hasPrefix("http") else {
            showToast("Сначала откройте страницу")
            return
        }
        if let index = bookmarks.firstIndex(where: { $0.url == page.url }) {
            bookmarks.remove(at: index)
            showToast("Убрано из закладок")
        } else {
            bookmarks.insert(Entry(url: page.url, title: page.title), at: 0)
            showToast("Добавлено в закладки")
        }
        saveLists()
        updateChrome()
    }

    @objc private func starTapped() {
        toggleBookmark()
    }

    /* Кэш адресов: из него берутся подсказки и автодополнение «g → google.com». */
    private func rememberURL(_ url: String, title: String) {
        guard url.hasPrefix("http") else { return }
        urlCache.removeAll { $0.url == url }
        urlCache.insert(Entry(url: url, title: title), at: 0)
        if urlCache.count > 200 { urlCache.removeLast(urlCache.count - 200) }
        saveLists()
    }

    private func suggestionHosts() -> [String] {
        var list = urlCache.map { hostOf($0.url) }
        list.append(contentsOf: Self.seedHosts)
        return list
    }

    private func addHistory(url: String, title: String) {
        guard url.hasPrefix("http") else { return }
        history.removeAll { $0.url == url }
        history.insert(Entry(url: url, title: title), at: 0)
        if history.count > Constants.maxHistory {
            history.removeLast(history.count - Constants.maxHistory)
        }
        saveLists()
    }

    private func loadLists() {
        let defaults = UserDefaults.standard
        if let data = defaults.data(forKey: "mb.history"),
           let list = try? JSONDecoder().decode([Entry].self, from: data) {
            history = list
        }
        if let data = defaults.data(forKey: "mb.bookmarks"),
           let list = try? JSONDecoder().decode([Entry].self, from: data) {
            bookmarks = list
        }
        if let data = defaults.data(forKey: "mb.urlcache"),
           let list = try? JSONDecoder().decode([Entry].self, from: data) {
            urlCache = list
        }
    }

    private func saveLists() {
        let defaults = UserDefaults.standard
        defaults.set(try? JSONEncoder().encode(history), forKey: "mb.history")
        defaults.set(try? JSONEncoder().encode(bookmarks), forKey: "mb.bookmarks")
        defaults.set(try? JSONEncoder().encode(urlCache), forKey: "mb.urlcache")
    }

    @objc private func persistSession() {
        let urls = pages.map { $0.url }.filter { !$0.isEmpty }
        UserDefaults.standard.set(urls, forKey: "mb.session")
    }

    private func restoreSession() -> Bool {
        guard let urls = UserDefaults.standard.stringArray(forKey: "mb.session"), !urls.isEmpty else {
            return false
        }
        for url in urls.prefix(12) {
            let page = createPage(loadStart: false)
            if let link = URL(string: url) {
                page.webView.load(URLRequest(url: link))
            }
        }
        return !pages.isEmpty
    }

    // MARK: - Меню

    @objc private func menuTapped() {
        let items: [CornerMenu.Item] = [
            CornerMenu.Item(title: "История", glyph: "◷") { [weak self] in self?.showHistory() },
            CornerMenu.Item(title: "Закладки", glyph: "★") { [weak self] in self?.showBookmarks() },
            CornerMenu.Item(title: "Новая вкладка", glyph: "+") { [weak self] in
                _ = self?.createPage(loadStart: true)
            },
            CornerMenu.Item(title: "Дублировать", glyph: "⧉") { [weak self] in
                guard let self, let page = self.activePage else { return }
                self.duplicatePage(page)
            },
            CornerMenu.Item(title: "Обновить", glyph: "⟳") { [weak self] in self?.reloadTapped() },
            CornerMenu.Item(title: "MetroSearch", glyph: "M") { [weak self] in
                self?.navigate(Constants.searchURL)
            },
            CornerMenu.Item(title: "Перевести страницу", glyph: "文") { [weak self] in
                self?.toggleTranslate()
            },
            CornerMenu.Item(title: "Центр обновления", glyph: "↓") { [weak self] in
                self?.showUpdateCenter()
            },
            CornerMenu.Item(title: "Поделиться", glyph: "↗") { [weak self] in self?.sharePage() },
            CornerMenu.Item(title: "О браузере", glyph: "i") { [weak self] in self?.showAbout() },
            CornerMenu.Item(title: "На экран Домой", glyph: "↓") { [weak self] in
                let alert = UIAlertController(title: "Установить на экран Домой", message: "Откройте этот сайт в Safari → «Поделиться» → «На экран „Домой“». Иконка и полноэкранный режим будут как у приложения.", preferredStyle: .alert)
                alert.addAction(UIAlertAction(title: "Закрыть", style: .cancel))
                self?.present(alert, animated: true)
            },
        ]
        present(CornerMenu(items: items, version: "B1.5.3"), animated: true)
    }

    @objc private func tabsTapped() {
        guard !pages.isEmpty else { return }
        let infos = pages.map { page in
            TabsSheet.Info(
                title: page.title,
                host: isHome(page.url) ? "главная страница" : hostOf(page.url),
                glyph: isHome(page.url) ? "⌂" : String(page.title.prefix(1)).uppercased(),
                isHome: isHome(page.url),
                isActive: page.id == activePageId
            )
        }
        let sheet = TabsSheet(tabs: infos)
        sheet.onSelect = { [weak self] index in
            guard let self, index >= 0, index < self.pages.count else { return }
            self.selectPage(self.pages[index])
        }
        sheet.onNew = { [weak self] in
            _ = self?.createPage(loadStart: true)
        }
        sheet.onMore = { [weak self] index, anchor in
            guard let self, index >= 0, index < self.pages.count else { return }
            self.showTabActions(self.pages[index], anchor: anchor)
        }
        sheet.onCloseTab = { [weak self] index in
            guard let self, index >= 0, index < self.pages.count else { return }
            self.closePage(self.pages[index])
        }
        sheet.onCloseAll = { [weak self] in
            self?.closeAllPages()
        }
        present(sheet, animated: true)
    }

    private func showTabActions(_ page: Page, anchor: UIView) {
        let sheet = UIAlertController(title: page.title, message: nil, preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "Дублировать вкладку", style: .default) { [weak self] _ in
            self?.duplicatePage(page)
        })
        sheet.addAction(UIAlertAction(title: "Обновить", style: .default) { _ in
            page.webView.reload()
        })
        sheet.addAction(UIAlertAction(title: "Копировать адрес", style: .default) { [weak self] _ in
            UIPasteboard.general.string = page.url
            self?.showToast("Адрес скопирован")
        })
        sheet.addAction(UIAlertAction(title: "Закрыть другие", style: .destructive) { [weak self] _ in
            guard let self else { return }
            for other in self.pages where other.id != page.id {
                self.closePage(other)
            }
        })
        sheet.addAction(UIAlertAction(title: "Закрыть вкладку", style: .destructive) { [weak self] _ in
            self?.closePage(page)
        })
        sheet.addAction(UIAlertAction(title: "Отмена", style: .cancel))
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = anchor
            popover.sourceRect = anchor.bounds
        }
        present(sheet, animated: true)
    }

    private func showBookmarks() {
        guard !bookmarks.isEmpty else {
            showToast("Закладок пока нет")
            return
        }
        let sheet = UIAlertController(title: "Закладки", message: nil, preferredStyle: .actionSheet)
        for entry in bookmarks.prefix(40) {
            sheet.addAction(UIAlertAction(title: entry.title, style: .default) { [weak self] _ in
                self?.navigate(entry.url)
            })
        }
        sheet.addAction(UIAlertAction(title: "Очистить", style: .destructive) { [weak self] _ in
            self?.bookmarks = []
            self?.saveLists()
            self?.updateChrome()
        })
        sheet.addAction(UIAlertAction(title: "Отмена", style: .cancel))
        present(sheet, animated: true)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        }
    }

    private func showHistory() {
        guard !history.isEmpty else {
            showToast("История пуста")
            return
        }
        let sheet = UIAlertController(title: "История", message: nil, preferredStyle: .actionSheet)
        for entry in history.prefix(40) {
            sheet.addAction(UIAlertAction(title: entry.title, style: .default) { [weak self] _ in
                self?.navigate(entry.url)
            })
        }
        sheet.addAction(UIAlertAction(title: "Очистить", style: .destructive) { [weak self] _ in
            self?.history = []
            self?.saveLists()
        })
        sheet.addAction(UIAlertAction(title: "Отмена", style: .cancel))
        present(sheet, animated: true)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        }
    }

    private func sharePage() {
        guard let page = activePage, !page.url.isEmpty else { return }
        let text = "\(page.title)\n\(page.url)"
        let sheet = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        present(sheet, animated: true)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        }
    }

    private func showAbout() {
        let alert = UIAlertController(
            title: "Metrobrowser 1.2",
            message: """
            Браузер проекта Metro.
            Поиск по умолчанию — MetroSearch.
            Главная страница встроена в приложение: обои и закреплённые страницы
            хранятся в Local Storage и работают без интернета.
            Новое в 1.2: вкладки закрываются кнопкой и все сразу, меню стало компактным,
            появились перевод страниц, центр обновления и автодополнение адресов,
            а главная страница получила конструктор, погоду, новости и матчи.
            Вкладки, закладки и история хранятся только на этом устройстве.
            """,
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "MetroSearch", style: .default) { [weak self] _ in
            self?.navigate(Constants.searchURL)
        })
        alert.addAction(UIAlertAction(title: "Закрыть", style: .cancel))
        present(alert, animated: true)
    }

    private func showToast(_ message: String) {
        let label = UILabel()
        label.text = "  \(message)  "
        label.font = .systemFont(ofSize: 13)
        label.textColor = UIColor(red: 0.965, green: 0.957, blue: 0.933, alpha: 1)
        label.backgroundColor = UIColor(red: 0.067, green: 0.075, blue: 0.094, alpha: 0.94)
        label.layer.cornerRadius = 11
        label.clipsToBounds = true
        label.alpha = 0
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            label.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor, constant: -86),
            label.heightAnchor.constraint(equalToConstant: 34),
        ])
        UIView.animate(withDuration: 0.2) {
            label.alpha = 1
        } completion: { _ in
            UIView.animate(withDuration: 0.25, delay: 1.9) {
                label.alpha = 0
            } completion: { _ in
                label.removeFromSuperview()
            }
        }
    }
}

// MARK: - UITextFieldDelegate

extension BrowserViewController: UITextFieldDelegate {
    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        navigate(textField.text ?? "")
        return true
    }

    @objc func addressEdited() {
        guard addressField.isFirstResponder, let raw = addressField.text, !raw.isEmpty else { return }
        let token = raw.trimmingCharacters(in: .whitespaces)
        guard !token.isEmpty, !token.contains(" "), !token.contains("."), !token.contains("/") else { return }
        let needle = token.lowercased()
        guard let hit = suggestionHosts().first(where: { $0.hasPrefix(needle) && $0.count > needle.count }) else { return }
        addressField.text = hit
        if let start = addressField.position(from: addressField.beginningOfDocument, offset: token.count),
           let range = addressField.textRange(from: start, to: addressField.endOfDocument) {
            addressField.selectedTextRange = range
        }
    }

    func textFieldDidBeginEditing(_ textField: UITextField) {
        if textField.allTargets.isEmpty {
            textField.addTarget(self, action: #selector(addressEdited), for: .editingChanged)
        }
        let end = textField.endOfDocument
        textField.selectedTextRange = textField.textRange(from: end, to: end)
    }
}

// MARK: - WKNavigationDelegate

extension BrowserViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        progressView.isHidden = false
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let page = page(for: webView) else { return }
        page.url = webView.url?.absoluteString ?? page.url
        page.title = webView.title ?? page.url
        addHistory(url: page.url, title: page.title)
        rememberURL(page.url, title: page.title)
        if page.id == activePageId {
            updateChrome()
        } else {
            updateChip()
        }
        progressView.isHidden = true
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        progressView.isHidden = true
        showToast("Не удалось открыть страницу")
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        progressView.isHidden = true
        if (error as NSError).code != NSURLErrorCancelled {
            showToast("Не удалось открыть страницу")
        }
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url,
           let scheme = url.scheme?.lowercased(),
           !["http", "https", "about", "file", "data", "blob", HomeSchemeHandler.scheme].contains(scheme) {
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        if navigationAction.shouldPerformDownload {
            decisionHandler(.download)
            return
        }
        decisionHandler(.allow)
    }

    func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationResponse: WKNavigationResponse,
        decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
    ) {
        if !navigationResponse.canShowMIMEType {
            decisionHandler(.download)
        } else {
            decisionHandler(.allow)
        }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }
}

// MARK: - WKUIDelegate

extension BrowserViewController: WKUIDelegate {
    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if navigationAction.targetFrame == nil {
            let page = createPage(loadStart: false)
            return page.webView
        }
        return nil
    }
}

// MARK: - WKDownloadDelegate

extension BrowserViewController: WKDownloadDelegate {
    func download(
        _ download: WKDownload,
        decideDestinationUsing response: URLResponse,
        suggestedFilename: String,
        completionHandler: @escaping (URL?) -> Void
    ) {
        let directory = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let target = directory.appendingPathComponent(suggestedFilename)
        try? FileManager.default.removeItem(at: target)
        downloads[ObjectIdentifier(download)] = target
        completionHandler(target)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloads[ObjectIdentifier(download)] else { return }
        showToast("Скачано: \(url.lastPathComponent)")
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        present(sheet, animated: true)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        }
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloads.removeValue(forKey: ObjectIdentifier(download))
        showToast("Не удалось скачать файл")
    }
}
