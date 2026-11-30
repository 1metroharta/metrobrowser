import UIKit

/* Меню «три точки»: раскрывается из правого нижнего угла в левый верхний,
   закрывается кнопкой, тапом по фону или свайпом вниз. */
final class CornerMenu: UIViewController {

    struct Item {
        let title: String
        let glyph: String
        let run: () -> Void
    }

    private let items: [Item]
    private let version: String
    private let panel = UIView()
    private let background = UIView()
    private var didAnimateIn = false

    init(items: [Item], version: String) {
        self.items = items
        self.version = version
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .overFullScreen
        modalTransitionStyle = .crossDissolve
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) не поддерживается") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .clear

        background.backgroundColor = UIColor(white: 0.04, alpha: 0.46)
        background.frame = view.bounds
        background.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(background)

        panel.frame = view.bounds
        panel.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        panel.backgroundColor = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.09, green: 0.106, blue: 0.133, alpha: 1)
                : UIColor(red: 1, green: 0.992, blue: 0.973, alpha: 1)
        }
        view.addSubview(panel)

        buildContent()

        let pan = UIPanGestureRecognizer(target: self, action: #selector(handlePan(_:)))
        panel.addGestureRecognizer(pan)
        background.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(closeTapped)))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !didAnimateIn else { return }
        didAnimateIn = true
        let width = view.bounds.width
        let height = view.bounds.height
        panel.transform = CGAffineTransform(translationX: width * 0.28, y: height * 0.28)
            .scaledBy(x: 0.34, y: 0.34)
        panel.alpha = 0
        UIView.animate(withDuration: 0.36, delay: 0, options: [.curveEaseOut]) {
            self.panel.transform = .identity
            self.panel.alpha = 1
        }
    }

    private func buildContent() {
        let ink = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.949, green: 0.937, blue: 0.902, alpha: 1)
                : UIColor(red: 0.067, green: 0.075, blue: 0.094, alpha: 1)
        }
        let muted = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.596, green: 0.627, blue: 0.682, alpha: 1)
                : UIColor(red: 0.42, green: 0.435, blue: 0.478, alpha: 1)
        }
        let chrome = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.078, green: 0.09, blue: 0.114, alpha: 1)
                : UIColor(red: 0.937, green: 0.925, blue: 0.89, alpha: 1)
        }
        let line = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.149, green: 0.169, blue: 0.204, alpha: 1)
                : UIColor(red: 0.886, green: 0.871, blue: 0.82, alpha: 1)
        }

        let grabber = UIView()
        grabber.translatesAutoresizingMaskIntoConstraints = false
        grabber.backgroundColor = line
        grabber.layer.cornerRadius = 2
        panel.addSubview(grabber)

        let title = UILabel()
        title.text = "Metrobrowser"
        title.font = .systemFont(ofSize: 19, weight: .bold)
        title.textColor = ink
        title.translatesAutoresizingMaskIntoConstraints = false

        let subtitle = UILabel()
        subtitle.text = "версия \(version) · MetroSearch"
        subtitle.font = .systemFont(ofSize: 12)
        subtitle.textColor = muted
        subtitle.translatesAutoresizingMaskIntoConstraints = false

        let close = UIButton(type: .system)
        close.setTitle("✕", for: .normal)
        close.setTitleColor(muted, for: .normal)
        close.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        close.backgroundColor = chrome
        close.layer.cornerRadius = 11
        close.translatesAutoresizingMaskIntoConstraints = false
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false
        scroll.showsVerticalScrollIndicator = false

        let grid = UIStackView()
        grid.axis = .vertical
        grid.spacing = 8
        grid.translatesAutoresizingMaskIntoConstraints = false

        var index = 0
        while index < items.count {
            let row = UIStackView()
            row.axis = .horizontal
            row.spacing = 8
            row.distribution = .fillEqually
            for slot in 0..<2 {
                if index + slot < items.count {
                    row.addArrangedSubview(tile(items[index + slot], ink: ink, chrome: chrome, line: line))
                } else {
                    let spacer = UIView()
                    row.addArrangedSubview(spacer)
                }
            }
            grid.addArrangedSubview(row)
            index += 2
        }

        scroll.addSubview(grid)
        panel.addSubview(title)
        panel.addSubview(subtitle)
        panel.addSubview(close)
        panel.addSubview(scroll)

        NSLayoutConstraint.activate([
            grabber.topAnchor.constraint(equalTo: panel.safeAreaLayoutGuide.topAnchor, constant: 6),
            grabber.centerXAnchor.constraint(equalTo: panel.centerXAnchor),
            grabber.widthAnchor.constraint(equalToConstant: 44),
            grabber.heightAnchor.constraint(equalToConstant: 4),

            title.topAnchor.constraint(equalTo: grabber.bottomAnchor, constant: 14),
            title.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 18),

            subtitle.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 2),
            subtitle.leadingAnchor.constraint(equalTo: title.leadingAnchor),

            close.centerYAnchor.constraint(equalTo: title.centerYAnchor),
            close.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -18),
            close.widthAnchor.constraint(equalToConstant: 36),
            close.heightAnchor.constraint(equalToConstant: 36),

            scroll.topAnchor.constraint(equalTo: subtitle.bottomAnchor, constant: 16),
            scroll.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 16),
            scroll.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -16),
            scroll.bottomAnchor.constraint(equalTo: panel.safeAreaLayoutGuide.bottomAnchor, constant: -12),

            grid.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            grid.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            grid.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            grid.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            grid.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),
        ])
    }

    private func tile(_ item: Item, ink: UIColor, chrome: UIColor, line: UIColor) -> UIView {
        let button = UIButton(type: .system)
        button.backgroundColor = chrome
        button.layer.cornerRadius = 16
        button.layer.borderWidth = 1
        button.layer.borderColor = line.cgColor
        button.heightAnchor.constraint(equalToConstant: 84).isActive = true

        let glyph = UILabel()
        glyph.text = item.glyph
        glyph.font = .systemFont(ofSize: 18, weight: .semibold)
        glyph.textColor = ink
        glyph.textAlignment = .center
        glyph.translatesAutoresizingMaskIntoConstraints = false

        let label = UILabel()
        label.text = item.title
        label.font = .systemFont(ofSize: 12, weight: .medium)
        label.textColor = ink
        label.textAlignment = .center
        label.numberOfLines = 2
        label.translatesAutoresizingMaskIntoConstraints = false

        button.addSubview(glyph)
        button.addSubview(label)
        NSLayoutConstraint.activate([
            glyph.topAnchor.constraint(equalTo: button.topAnchor, constant: 14),
            glyph.centerXAnchor.constraint(equalTo: button.centerXAnchor),
            label.topAnchor.constraint(equalTo: glyph.bottomAnchor, constant: 6),
            label.leadingAnchor.constraint(equalTo: button.leadingAnchor, constant: 6),
            label.trailingAnchor.constraint(equalTo: button.trailingAnchor, constant: -6),
        ])

        button.addAction(UIAction { [weak self] _ in
            self?.dismiss(animated: true) { item.run() }
        }, for: .touchUpInside)

        return button
    }

    @objc private func closeTapped() {
        dismissAnimated()
    }

    private func dismissAnimated() {
        UIView.animate(withDuration: 0.22, animations: {
            self.panel.transform = CGAffineTransform(translationX: self.view.bounds.width * 0.2,
                                                     y: self.view.bounds.height * 0.2)
                .scaledBy(x: 0.5, y: 0.5)
            self.panel.alpha = 0
        }, completion: { _ in
            self.dismiss(animated: false)
        })
    }

    @objc private func handlePan(_ gesture: UIPanGestureRecognizer) {
        let translation = gesture.translation(in: panel)
        switch gesture.state {
        case .changed:
            panel.transform = CGAffineTransform(translationX: max(0, translation.x) * 0.35,
                                               y: max(0, translation.y))
            panel.alpha = max(0.45, 1 - max(0, translation.y) / 420)
        case .ended, .cancelled:
            if translation.y > 90 {
                dismissAnimated()
            } else {
                UIView.animate(withDuration: 0.2) {
                    self.panel.transform = .identity
                    self.panel.alpha = 1
                }
            }
        default:
            break
        }
    }
}

/* Все вкладки: вытянутые карточки с кнопкой «⋯» у каждой. */
final class TabsSheet: UIViewController {

    struct Info {
        let title: String
        let host: String
        let glyph: String
        let isHome: Bool
        let isActive: Bool
    }

    private let tabs: [Info]
    private let panel = UIView()
    private var didAnimateIn = false

    var onSelect: ((Int) -> Void)?
    var onMore: ((Int, UIView) -> Void)?
    var onNew: (() -> Void)?
    var onCloseTab: ((Int) -> Void)?
    var onCloseAll: (() -> Void)?

    init(tabs: [Info]) {
        self.tabs = tabs
        super.init(nibName: nil, bundle: nil)
        modalPresentationStyle = .overFullScreen
        modalTransitionStyle = .crossDissolve
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("init(coder:) не поддерживается") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(white: 0.04, alpha: 0.42)

        panel.frame = view.bounds
        panel.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        panel.backgroundColor = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.09, green: 0.106, blue: 0.133, alpha: 1)
                : UIColor(red: 1, green: 0.992, blue: 0.973, alpha: 1)
        }
        view.addSubview(panel)

        buildContent()
        view.addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(closeTapped)))
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !didAnimateIn else { return }
        didAnimateIn = true
        panel.transform = CGAffineTransform(translationX: 0, y: 24)
        panel.alpha = 0
        UIView.animate(withDuration: 0.28, delay: 0, options: [.curveEaseOut]) {
            self.panel.transform = .identity
            self.panel.alpha = 1
        }
    }

    private func buildContent() {
        let ink = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.949, green: 0.937, blue: 0.902, alpha: 1)
                : UIColor(red: 0.067, green: 0.075, blue: 0.094, alpha: 1)
        }
        let muted = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.596, green: 0.627, blue: 0.682, alpha: 1)
                : UIColor(red: 0.42, green: 0.435, blue: 0.478, alpha: 1)
        }
        let chrome = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.078, green: 0.09, blue: 0.114, alpha: 1)
                : UIColor(red: 0.937, green: 0.925, blue: 0.89, alpha: 1)
        }
        let line = UIColor { trait in
            trait.userInterfaceStyle == .dark
                ? UIColor(red: 0.149, green: 0.169, blue: 0.204, alpha: 1)
                : UIColor(red: 0.886, green: 0.871, blue: 0.82, alpha: 1)
        }
        let amber = UIColor(red: 0.91, green: 0.627, blue: 0.075, alpha: 1)

        let title = UILabel()
        title.text = "Вкладки · \(tabs.count)"
        title.font = .systemFont(ofSize: 19, weight: .bold)
        title.textColor = ink
        title.translatesAutoresizingMaskIntoConstraints = false

        let close = UIButton(type: .system)
        close.setTitle("✕", for: .normal)
        close.setTitleColor(muted, for: .normal)
        close.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        close.backgroundColor = chrome
        close.layer.cornerRadius = 11
        close.translatesAutoresizingMaskIntoConstraints = false
        close.addTarget(self, action: #selector(closeTapped), for: .touchUpInside)

        let scroll = UIScrollView()
        scroll.translatesAutoresizingMaskIntoConstraints = false

        let grid = UIStackView()
        grid.axis = .vertical
        grid.spacing = 8
        grid.translatesAutoresizingMaskIntoConstraints = false

        var index = 0
        while index < tabs.count {
            let row = UIStackView()
            row.axis = .horizontal
            row.spacing = 8
            row.distribution = .fillEqually
            for slot in 0..<2 {
                if index + slot < tabs.count {
                    row.addArrangedSubview(
                        card(index: index + slot, ink: ink, muted: muted, chrome: chrome, line: line, amber: amber)
                    )
                } else {
                    row.addArrangedSubview(UIView())
                }
            }
            grid.addArrangedSubview(row)
            index += 2
        }

        let add = UIButton(type: .system)
        add.setTitle("+ Новая", for: .normal)
        add.setTitleColor(ink, for: .normal)
        add.titleLabel?.font = .systemFont(ofSize: 13, weight: .semibold)
        add.backgroundColor = chrome
        add.layer.cornerRadius = 12
        add.addAction(UIAction { [weak self] _ in
            self?.dismiss(animated: true) { self?.onNew?() }
        }, for: .touchUpInside)

        let closeAll = UIButton(type: .system)
        closeAll.setTitle("Закрыть все вкладки", for: .normal)
        closeAll.setTitleColor(UIColor(red: 0.847, green: 0.196, blue: 0.122, alpha: 1), for: .normal)
        closeAll.titleLabel?.font = .systemFont(ofSize: 13, weight: .semibold)
        closeAll.backgroundColor = chrome
        closeAll.layer.cornerRadius = 12
        closeAll.addAction(UIAction { [weak self] _ in
            self?.dismiss(animated: true) { self?.onCloseAll?() }
        }, for: .touchUpInside)

        let footer = UIStackView(arrangedSubviews: [add, closeAll])
        footer.axis = .horizontal
        footer.spacing = 8
        footer.distribution = .fillEqually
        footer.translatesAutoresizingMaskIntoConstraints = false

        scroll.addSubview(grid)
        panel.addSubview(title)
        panel.addSubview(close)
        panel.addSubview(scroll)
        panel.addSubview(footer)

        NSLayoutConstraint.activate([
            title.topAnchor.constraint(equalTo: panel.safeAreaLayoutGuide.topAnchor, constant: 18),
            title.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 18),

            close.centerYAnchor.constraint(equalTo: title.centerYAnchor),
            close.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -18),
            close.widthAnchor.constraint(equalToConstant: 36),
            close.heightAnchor.constraint(equalToConstant: 36),

            scroll.topAnchor.constraint(equalTo: title.bottomAnchor, constant: 14),
            scroll.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 14),
            scroll.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -14),
            scroll.bottomAnchor.constraint(equalTo: footer.topAnchor, constant: -8),

            grid.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            grid.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            grid.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            grid.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            grid.widthAnchor.constraint(equalTo: scroll.frameLayoutGuide.widthAnchor),

            footer.leadingAnchor.constraint(equalTo: panel.leadingAnchor, constant: 14),
            footer.trailingAnchor.constraint(equalTo: panel.trailingAnchor, constant: -14),
            footer.heightAnchor.constraint(equalToConstant: 44),
            footer.bottomAnchor.constraint(equalTo: panel.safeAreaLayoutGuide.bottomAnchor, constant: -10),
        ])
    }

    private func card(index: Int, ink: UIColor, muted: UIColor, chrome: UIColor, line: UIColor, amber: UIColor) -> UIView {
        let info = tabs[index]
        let container = UIView()
        container.backgroundColor = info.isActive ? chrome : chrome.withAlphaComponent(0.65)
        container.layer.cornerRadius = 15
        container.layer.borderWidth = info.isActive ? 2 : 1
        container.layer.borderColor = (info.isActive ? amber : line).cgColor
        container.heightAnchor.constraint(equalToConstant: 178).isActive = true

        let badge = UILabel()
        badge.text = info.glyph
        badge.font = .systemFont(ofSize: 12, weight: .bold)
        badge.textColor = chrome
        badge.textAlignment = .center
        badge.backgroundColor = ink
        badge.layer.cornerRadius = 8
        badge.clipsToBounds = true
        badge.translatesAutoresizingMaskIntoConstraints = false

        let host = UILabel()
        host.text = info.host
        host.font = .systemFont(ofSize: 10)
        host.textColor = muted
        host.lineBreakMode = .byTruncatingTail
        host.translatesAutoresizingMaskIntoConstraints = false

        let title = UILabel()
        title.text = info.title
        title.font = .systemFont(ofSize: 13, weight: .semibold)
        title.textColor = ink
        title.numberOfLines = 3
        title.translatesAutoresizingMaskIntoConstraints = false

        let more = UIButton(type: .system)
        more.setTitle("⋯", for: .normal)
        more.setTitleColor(muted, for: .normal)
        more.titleLabel?.font = .systemFont(ofSize: 17, weight: .semibold)
        more.translatesAutoresizingMaskIntoConstraints = false
        more.addAction(UIAction { [weak self] _ in
            self?.onMore?(index, more)
        }, for: .touchUpInside)

        let closeTab = UIButton(type: .system)
        closeTab.setTitle("Закрыть вкладку", for: .normal)
        closeTab.setTitleColor(UIColor(red: 0.847, green: 0.196, blue: 0.122, alpha: 1), for: .normal)
        closeTab.titleLabel?.font = .systemFont(ofSize: 11.5, weight: .semibold)
        closeTab.backgroundColor = line.withAlphaComponent(0.45)
        closeTab.layer.cornerRadius = 8
        closeTab.translatesAutoresizingMaskIntoConstraints = false
        closeTab.addAction(UIAction { [weak self] _ in
            self?.dismiss(animated: true) { self?.onCloseTab?(index) }
        }, for: .touchUpInside)

        let tap = UITapGestureRecognizer(target: self, action: #selector(cardTapped(_:)))
        tap.delegate = self
        container.addGestureRecognizer(tap)
        container.tag = index
        container.isUserInteractionEnabled = true

        container.addSubview(badge)
        container.addSubview(host)
        container.addSubview(title)
        container.addSubview(more)
        container.addSubview(closeTab)

        NSLayoutConstraint.activate([
            badge.topAnchor.constraint(equalTo: container.topAnchor, constant: 9),
            badge.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 9),
            badge.widthAnchor.constraint(equalToConstant: 26),
            badge.heightAnchor.constraint(equalToConstant: 26),

            host.centerYAnchor.constraint(equalTo: badge.centerYAnchor),
            host.leadingAnchor.constraint(equalTo: badge.trailingAnchor, constant: 6),
            host.trailingAnchor.constraint(equalTo: more.leadingAnchor, constant: -2),

            more.centerYAnchor.constraint(equalTo: badge.centerYAnchor),
            more.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -4),
            more.widthAnchor.constraint(equalToConstant: 28),
            more.heightAnchor.constraint(equalToConstant: 28),

            title.topAnchor.constraint(equalTo: badge.bottomAnchor, constant: 8),
            title.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 9),
            title.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -9),
            title.bottomAnchor.constraint(lessThanOrEqualTo: closeTab.topAnchor, constant: -4),

            closeTab.leadingAnchor.constraint(equalTo: container.leadingAnchor, constant: 9),
            closeTab.trailingAnchor.constraint(equalTo: container.trailingAnchor, constant: -9),
            closeTab.bottomAnchor.constraint(equalTo: container.bottomAnchor, constant: -8),
            closeTab.heightAnchor.constraint(equalToConstant: 28),
        ])

        return container
    }

    @objc private func cardTapped(_ gesture: UITapGestureRecognizer) {
        guard let index = gesture.view?.tag else { return }
        dismiss(animated: true) { [weak self] in self?.onSelect?(index) }
    }

    @objc private func closeTapped() {
        dismiss(animated: true)
    }
}

extension TabsSheet: UIGestureRecognizerDelegate {
    func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        var node: UIView? = touch.view
        while let current = node {
            if current is UIControl { return false }
            node = current.superview
        }
        return true
    }
}
