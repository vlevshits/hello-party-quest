import UIKit
import WebKit

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
        super.init()
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

extension ExternalDisplayManager {
    @discardableResult
    public func attachBridgeToMainWebView() -> Bool {
        guard let mainWebView = findMainWebView() else {
            return false
        }

        if bridgedMainWebView === mainWebView {
            return true
        }

        let ucc = mainWebView.configuration.userContentController
        ucc.removeScriptMessageHandler(forName: "projectorSync")
        ucc.removeScriptMessageHandler(forName: "requestProjectorSync")

        let weakHandler = WeakScriptMessageHandler(delegate: self)
        ucc.add(weakHandler, name: "projectorSync")
        ucc.add(weakHandler, name: "requestProjectorSync")

        bridgedMainWebView = mainWebView
        return true
    }

    public func attachBridgeToMainWebViewWithRetry() {
        ensureSceneAccessoryRegistered()
        if attachBridgeToMainWebView() {
            requestOrReplayLatestState()
            return
        }

        let retryDelays: [TimeInterval] = [0.3, 1.0, 2.5]
        for delay in retryDelays {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard let self else { return }
                self.ensureSceneAccessoryRegistered()
                if self.bridgedMainWebView == nil && self.attachBridgeToMainWebView() {
                    self.notifyMainWebViewDisplayChange(
                        connected: self.checkExternalDisplayConnected(),
                        bounds: self.externalScreenBounds
                    )
                    self.requestOrReplayLatestState()
                }
            }
        }
    }

    public func makeConfiguredExternalWebView() -> WKWebView {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.setURLSchemeHandler(QuizMediaSchemeHandler.shared, forURLScheme: "qhmedia")

        let ucc = WKUserContentController()
        let weakHandler = WeakScriptMessageHandler(delegate: self)
        ucc.add(weakHandler, name: "projectorSync")
        ucc.add(weakHandler, name: "requestProjectorSync")

        let viewAttrScript = WKUserScript(
            source: "document.documentElement.classList.add('projector-view'); document.documentElement.setAttribute('data-view', 'projector');",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        ucc.addUserScript(viewAttrScript)
        config.userContentController = ucc

        let webView = WKWebView(frame: .zero, configuration: config)
        #if DEBUG
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        #endif
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.isOpaque = true
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.navigationDelegate = self
        return webView
    }

    public func registerExternalWebView(_ webView: WKWebView) {
        externalWebView = webView
        attachBridgeToMainWebViewWithRetry()
    }

    public func unregisterExternalWebView(_ webView: WKWebView) {
        webView.stopLoading()
        webView.navigationDelegate = nil
        let ucc = webView.configuration.userContentController
        ucc.removeScriptMessageHandler(forName: "projectorSync")
        ucc.removeScriptMessageHandler(forName: "requestProjectorSync")

        if externalWebView === webView {
            externalWebView = nil
        }
    }

    public func loadProjectorUrl(_ urlString: String, in webView: WKWebView) {
        let queryPart: String
        if let qIdx = urlString.firstIndex(of: "?") {
            queryPart = String(urlString[urlString.index(after: qIdx)...])
        } else {
            queryPart = "view=projector"
        }

        // 1. Dev mode: if main Tauri WKWebView runs on HTTP/HTTPS Vite dev server (e.g. localhost:1420)
        if let mainWebView = findMainWebView(),
           let mainUrl = mainWebView.url,
           let scheme = mainUrl.scheme,
           scheme == "http" || scheme == "https"
        {
            var components = URLComponents(url: mainUrl, resolvingAgainstBaseURL: false) ?? URLComponents()
            components.path = "/index.html"
            components.query = queryPart
            if let devUrl = components.url {
                webView.load(URLRequest(url: devUrl))
                return
            }
        }

        // 2. Production/Release: load bundled dist/index.html via loadFileURL
        let bundleUrl = Bundle.main.bundleURL
        let distFolder = bundleUrl.appendingPathComponent("dist")
        let indexUrl =
            Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "dist")
            ?? distFolder.appendingPathComponent("index.html")

        var components = URLComponents(url: indexUrl, resolvingAgainstBaseURL: false)
        components?.query = queryPart

        if let targetFileUrl = components?.url {
            webView.loadFileURL(targetFileUrl, allowingReadAccessTo: bundleUrl)
        } else {
            webView.loadFileURL(indexUrl, allowingReadAccessTo: bundleUrl)
        }
    }

    internal func notifyMainWebViewDisplayChange(connected: Bool, bounds: CGRect) {
        let width = Int(bounds.width.rounded())
        let height = Int(bounds.height.rounded())
        let js =
            "window.dispatchEvent(new CustomEvent('external_display_changed', { detail: { connected: \(connected), width: \(width), height: \(height) } }));"
        findMainWebView()?.evaluateJavaScript(js, completionHandler: nil)
    }

    internal func requestOrReplayLatestState() {
        if let lastState = lastStateJson {
            syncToExternalWebView(jsonString: lastState)
        } else {
            findMainWebView()?.evaluateJavaScript(
                "window.__PROJECTOR_LAST_STATE__ ? JSON.stringify(window.__PROJECTOR_LAST_STATE__) : null"
            ) { [weak self] result, _ in
                guard let self else { return }
                if let jsonString = result as? String, !jsonString.isEmpty {
                    self.lastStateJson = jsonString
                    self.syncToExternalWebView(jsonString: jsonString)
                }
            }
        }
    }

    internal func syncToExternalWebView(jsonString: String) {
        guard let webView = externalWebView else { return }
        guard let data = jsonString.data(using: .utf8) else { return }
        let base64 = data.base64EncodedString()

        let js = """
        (function() {
            try {
                var json = decodeURIComponent(escape(window.atob('\(base64)')));
                var state = JSON.parse(json);
                window.postMessage({ type: 'STATE_SYNC', state: state }, '*');
            } catch (e) {
                console.error('[ProjectorSync Error]', e);
            }
        })();
        """

        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private func findMainWebView() -> WKWebView? {
        if let cached = bridgedMainWebView, cached.window != nil {
            return cached
        }

        let appScenes = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { scene in
                scene !== externalScene
                    && scene.session.role == .windowApplication
            }

        for scene in appScenes {
            for window in scene.windows {
                if let found = findWebViewInView(window.rootViewController?.view) {
                    return found
                }
            }
        }
        return nil
    }

    private func findWebViewInView(_ view: UIView?) -> WKWebView? {
        guard let view else { return nil }
        if let webView = view as? WKWebView, webView !== externalWebView {
            return webView
        }
        for subview in view.subviews {
            if let found = findWebViewInView(subview) {
                return found
            }
        }
        return nil
    }
}

extension ExternalDisplayManager: WKScriptMessageHandler {
    public func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        if message.name == "projectorSync" {
            if let bodyString = message.body as? String {
                lastStateJson = bodyString
                syncToExternalWebView(jsonString: bodyString)
            }
        } else if message.name == "requestProjectorSync" {
            requestOrReplayLatestState()
        }
    }
}

extension ExternalDisplayManager: WKNavigationDelegate {
    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.evaluateJavaScript(
            "document.documentElement.classList.add('projector-view'); document.documentElement.setAttribute('data-view', 'projector');",
            completionHandler: nil
        )
        requestOrReplayLatestState()
    }
}
