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

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let requestURL = urlSchemeTask.request.url else { return }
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
