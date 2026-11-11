import Observation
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

@MainActor
@Observable
public final class ExternalDisplayManager: NSObject {
    public static let shared = ExternalDisplayManager()

    public private(set) var isExternalDisplayConnected: Bool = false
    public private(set) var externalScreenBounds: CGRect = .zero
    public var activeUrlString: String = "index.html?view=projector"
    public private(set) var lastStateJson: String?

    @ObservationIgnored
    private weak var externalScene: UIWindowScene?

    @ObservationIgnored
    public private(set) weak var externalWebView: WKWebView?

    @ObservationIgnored
    private weak var bridgedMainWebView: WKWebView?

    private override init() {
        super.init()
    }

    public func checkExternalDisplayConnected() -> Bool {
        if isExternalDisplayConnected, let scene = externalScene, scene.activationState != .unattached {
            return true
        }
        return Self.findConnectedExternalWindowScene() != nil
    }

    public func handleExternalSceneConnected(_ windowScene: UIWindowScene) {
        externalScene = windowScene
        isExternalDisplayConnected = true
        externalScreenBounds = windowScene.screen.bounds

        attachBridgeToMainWebViewWithRetry()
        notifyMainWebViewDisplayChange(connected: true, bounds: windowScene.screen.bounds)
    }

    public func handleExternalSceneUpdated(_ windowScene: UIWindowScene) {
        guard externalScene == nil || externalScene === windowScene else {
            return
        }
        externalScene = windowScene
        isExternalDisplayConnected = true
        externalScreenBounds = windowScene.screen.bounds

        notifyMainWebViewDisplayChange(connected: true, bounds: windowScene.screen.bounds)
    }

    public func handleExternalSceneDisconnected(_ windowScene: UIWindowScene?) {
        if let windowScene, let current = externalScene, windowScene !== current {
            return
        }

        if let webView = externalWebView {
            unregisterExternalWebView(webView)
        }

        if let fallbackScene = Self.findConnectedExternalWindowScene(excluding: windowScene) {
            externalScene = fallbackScene
            isExternalDisplayConnected = true
            externalScreenBounds = fallbackScene.screen.bounds
        } else {
            externalScene = nil
            isExternalDisplayConnected = false
            externalScreenBounds = .zero
        }

        notifyMainWebViewDisplayChange(
            connected: isExternalDisplayConnected,
            bounds: externalScreenBounds
        )
    }

    public func openProjectorView(_ urlString: String) {
        let normalizedUrl = urlString.isEmpty ? "index.html?view=projector" : urlString
        if activeUrlString != normalizedUrl {
            activeUrlString = normalizedUrl
        }

        attachBridgeToMainWebViewWithRetry()

        // Strictly never present ExternalDisplayView on the built-in iPad screen.
        // If an external display WKWebView is active, ensure it has the latest state synced.
        if let webView = externalWebView {
            if webView.url == nil {
                loadProjectorUrl(activeUrlString, in: webView)
            } else {
                requestOrReplayLatestState()
            }
        }
    }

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
        if attachBridgeToMainWebView() {
            requestOrReplayLatestState()
            return
        }

        let retryDelays: [TimeInterval] = [0.3, 1.0, 2.5]
        for delay in retryDelays {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard let self else { return }
                if self.bridgedMainWebView == nil && self.attachBridgeToMainWebView() {
                    self.notifyMainWebViewDisplayChange(
                        connected: self.isExternalDisplayConnected,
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

    private func notifyMainWebViewDisplayChange(connected: Bool, bounds: CGRect) {
        let width = Int(bounds.width.rounded())
        let height = Int(bounds.height.rounded())
        let js =
            "window.dispatchEvent(new CustomEvent('external_display_changed', { detail: { connected: \(connected), width: \(width), height: \(height) } }));"
        findMainWebView()?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func requestOrReplayLatestState() {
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

    private func syncToExternalWebView(jsonString: String) {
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

    private static func findConnectedExternalWindowScene(
        excluding excludedScene: UIWindowScene? = nil
    ) -> UIWindowScene? {
        let windowScenes = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { $0 !== excludedScene && $0.activationState != .unattached }

        let primaryScreen = windowScenes
            .first(where: { $0.session.role == .windowApplication })?
            .screen

        return windowScenes.first { scene in
            let isExternalRole =
                scene.session.role == .windowExternalDisplayNonInteractive
                || scene.session.role.rawValue == "UIWindowSceneSessionRoleExternalDisplay"
            if isExternalRole {
                if let primaryScreen {
                    return scene.screen !== primaryScreen
                }
                return true
            }
            if let primaryScreen {
                return scene.screen !== primaryScreen
            }
            return false
        }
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

@_cdecl("open_ios_projector_view")
public func open_ios_projector_view(_ urlPtr: UnsafePointer<CChar>?) {
    guard let urlPtr, let urlString = String(validatingCString: urlPtr) else {
        return
    }
    if Thread.isMainThread {
        MainActor.assumeIsolated {
            ExternalDisplayManager.shared.openProjectorView(urlString)
        }
    } else {
        DispatchQueue.main.async {
            MainActor.assumeIsolated {
                ExternalDisplayManager.shared.openProjectorView(urlString)
            }
        }
    }
}

@_cdecl("is_external_screen_connected")
public func is_external_screen_connected() -> Bool {
    if Thread.isMainThread {
        return MainActor.assumeIsolated {
            ExternalDisplayManager.shared.checkExternalDisplayConnected()
        }
    } else {
        return DispatchQueue.main.sync {
            MainActor.assumeIsolated {
                ExternalDisplayManager.shared.checkExternalDisplayConnected()
            }
        }
    }
}
