import Foundation
import WebKit

/* Главная страница Metrobrowser лежит в бандле приложения и отдаётся
   по собственной схеме mbhome:// — поэтому открывается без интернета,
   а Local Storage у неё свой и сохраняется между запусками. */
final class HomeSchemeHandler: NSObject, WKURLSchemeHandler {

    static let scheme = "mbhome"
    static let url = "mbhome://home/"

    private static var cachedHTML: String?

    static func html() -> String {
        if let cached = cachedHTML { return cached }
        if let file = Bundle.main.url(forResource: "home", withExtension: "html"),
           let text = try? String(contentsOf: file, encoding: .utf8) {
            cachedHTML = text
            return text
        }
        let fallback = """
        <!doctype html><meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <body style="margin:0;font:16px -apple-system;background:#f6f4ee;color:#111318;
        display:grid;place-items:center;height:100vh;text-align:center">
        <div><h1 style="margin:0 0 8px">Главная страница</h1>
        <p style="color:#6b6f7a">Не удалось загрузить встроенную страницу.</p></div></body>
        """
        cachedHTML = fallback
        return fallback
    }

    /* Обои главной: home.html просит wallpapers/<имя>.jpg с той же схемы,
       файлы лежат в бандле ресурсами. */
    private static func wallpaper(for path: String) -> Data? {
        let name = ((path as NSString).lastPathComponent as NSString).deletingPathExtension
        guard !name.isEmpty else { return nil }
        let candidates = [
            Bundle.main.url(forResource: "wallpapers/\(name)", withExtension: "jpg"),
            Bundle.main.url(forResource: name, withExtension: "jpg"),
        ]
        for case let url? in candidates {
            if let data = try? Data(contentsOf: url) { return data }
        }
        return nil
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let requestURL = urlSchemeTask.request.url else { return }

        if requestURL.path.hasPrefix("/wallpapers/"), let photo = Self.wallpaper(for: requestURL.path) {
            let response = URLResponse(
                url: requestURL,
                mimeType: "image/jpeg",
                expectedContentLength: photo.count,
                textEncodingName: nil
            )
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(photo)
            urlSchemeTask.didFinish()
            return
        }

        let data = Data(Self.html().utf8)
        let response = URLResponse(
            url: requestURL,
            mimeType: "text/html",
            expectedContentLength: data.count,
            textEncodingName: "utf-8"
        )
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Ответ отдаётся сразу, останавливать нечего.
    }
}
