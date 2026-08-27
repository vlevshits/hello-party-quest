import UIKit
import WebKit

private class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

@objc(ExternalDisplayManager)
@objcMembers
public class ExternalDisplayManager: NSObject {
    @objc public static let shared = ExternalDisplayManager()

    public private(set) var externalWindow: UIWindow?
    public private(set) var externalWebView: WKWebView?
    public private(set) var modalViewController: UIViewController?
    public var activeUrlString: String = "index.html?view=projector"
    private var lastStateJson: String?

    private override init() {
        super.init()
        setupNotificationObservers()
    }

    private func setupNotificationObservers() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(screenDidConnect(_:)),
            name: UIScreen.didConnectNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(screenDidDisconnect(_:)),
            name: UIScreen.didDisconnectNotification,
            object: nil
        )
    }

    @objc public func isExternalScreenConnected() -> Bool {
        let screens = UIScreen.screens
        return screens.contains(where: { $0 != UIScreen.main })
    }

    @objc private func screenDidConnect(_ notification: Notification) {
        if let screen = notification.object as? UIScreen {
            print("[ExternalDisplayManager] External screen connected: \(screen.bounds)")
            findAndAttachExternalScene()
            notifyMainWebViewDisplayChange(connected: true)
        }
    }

    @objc private func screenDidDisconnect(_ notification: Notification) {
        print("[ExternalDisplayManager] External screen disconnected")
        closeExternalWindow()
        notifyMainWebViewDisplayChange(connected: false)
    }

    private func notifyMainWebViewDisplayChange(connected: Bool) {
        DispatchQueue.main.async { [weak self] in
            let js = "window.dispatchEvent(new CustomEvent('external_display_changed', { detail: { connected: \(connected) } }));"
            self?.findMainWebView()?.evaluateJavaScript(js, completionHandler: nil)
        }
    }

    @objc(openProjectorView:)
    public func openProjectorView(_ urlString: String) {
        print("[ExternalDisplayManager] openProjectorView called with url: \(urlString)")
        self.activeUrlString = urlString
        DispatchQueue.main.async { [weak self] in
            self?.attachBridgeToMainWebView()
            self?.findAndAttachExternalScene()
        }
    }

    public func attachBridgeToMainWebView() {
        guard let mainWebView = findMainWebView() else { return }
        let ucc = mainWebView.configuration.userContentController
        
        // Remove existing handlers to avoid duplicates/crashes
        ucc.removeScriptMessageHandler(forName: "projectorSync")
        ucc.removeScriptMessageHandler(forName: "requestProjectorSync")
        
        let weakHandler = WeakScriptMessageHandler(delegate: self)
        ucc.add(weakHandler, name: "projectorSync")
        ucc.add(weakHandler, name: "requestProjectorSync")
        print("[ExternalDisplayManager] Attached projectorSync script message handlers to main webview safely")
    }

    private func findMainWebView() -> WKWebView? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        for scene in scenes {
            for window in scene.windows where window != self.externalWindow {
                if let webView = findWebViewInView(window.rootViewController?.view) {
                    return webView
                }
            }
        }
        return nil
    }

    private func topMostViewController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        for scene in scenes {
            for window in scene.windows where window.isKeyWindow && window != self.externalWindow {
                var topController = window.rootViewController
                while let presented = topController?.presentedViewController {
                    topController = presented
                }
                return topController
            }
        }
        // Fallback to first available window
        for scene in scenes {
            if let window = scene.windows.first(where: { $0 != self.externalWindow }) {
                var topController = window.rootViewController
                while let presented = topController?.presentedViewController {
                    topController = presented
                }
                return topController
            }
        }
        return nil
    }

    private func findWebViewInView(_ view: UIView?) -> WKWebView? {
        guard let view = view else { return nil }
        if let webView = view as? WKWebView, webView != self.externalWebView {
            return webView
        }
        for subview in view.subviews {
            if let found = findWebViewInView(subview) {
                return found
            }
        }
        return nil
    }

    private func createProjectorConfiguration() -> WKWebViewConfiguration {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        if #available(iOS 14.0, *) {
            config.defaultWebpagePreferences.allowsContentJavaScript = true
        }

        // Attach weak script message handler to new webview's content controller
        let ucc = WKUserContentController()
        let weakHandler = WeakScriptMessageHandler(delegate: self)
        ucc.add(weakHandler, name: "projectorSync")
        ucc.add(weakHandler, name: "requestProjectorSync")
        
        // Inject projector-view styling class at document start for 2x scaling
        let zoomScript = WKUserScript(
            source: "document.documentElement.classList.add('projector-view'); document.documentElement.setAttribute('data-view', 'projector');",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        ucc.addUserScript(zoomScript)
        config.userContentController = ucc

        return config
    }

    private func findAndAttachExternalScene() {
        let screens = UIScreen.screens
        print("[ExternalDisplayManager] Screens count: \(screens.count)")

        // 1. Try finding dedicated external display
        if screens.count > 1, let externalScreen = screens.first(where: { $0 != UIScreen.main }) {
            print("[ExternalDisplayManager] Attaching to external screen: \(externalScreen)")
            setupExternalWindow(on: externalScreen)
            return
        }

        // 2. Fallback: Present modal Projector View on primary iPad screen
        print("[ExternalDisplayManager] Presenting modal Projector View overlay on primary screen")
        setupModalProjector()
    }

    private func setupExternalWindow(on screen: UIScreen) {
        closeExternalWindow()

        let bounds = screen.bounds
        let config = createProjectorConfiguration()
        let webView = createConfiguredWebView(frame: bounds, configuration: config)

        let matchingScene = UIApplication.shared.connectedScenes
            .compactMap({ $0 as? UIWindowScene })
            .first(where: { $0.screen == screen })

        let window: UIWindow
        if let scene = matchingScene {
            window = UIWindow(windowScene: scene)
        } else {
            window = UIWindow(frame: bounds)
            window.screen = screen
        }

        let rootVC = UIViewController()
        rootVC.view.backgroundColor = .black
        rootVC.view.addSubview(webView)
        webView.frame = rootVC.view.bounds

        window.rootViewController = rootVC
        window.isHidden = false
        window.makeKeyAndVisible()

        self.externalWindow = window
        self.externalWebView = webView

        loadProjectorUrl(in: webView)
    }

    private func setupModalProjector() {
        closeExternalWindow()

        guard let topVC = topMostViewController() else {
            print("[ExternalDisplayManager] Error: Could not find top view controller")
            return
        }

        let config = createProjectorConfiguration()
        let bounds = topVC.view.bounds
        let webView = createConfiguredWebView(frame: bounds, configuration: config)

        let modalVC = UIViewController()
        modalVC.view.backgroundColor = .black
        modalVC.modalPresentationStyle = .fullScreen
        modalVC.modalTransitionStyle = .coverVertical

        modalVC.view.addSubview(webView)
        webView.frame = modalVC.view.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]

        // Add Close Button
        let closeButton = UIButton(type: .system)
        closeButton.setTitle("✕ Close Projector", for: .normal)
        closeButton.setTitleColor(.white, for: .normal)
        closeButton.backgroundColor = UIColor(white: 0.15, alpha: 0.85)
        closeButton.layer.cornerRadius = 14
        closeButton.layer.masksToBounds = true
        closeButton.titleLabel?.font = UIFont.systemFont(ofSize: 14, weight: .bold)
        
        var configButton = UIButton.Configuration.plain()
        configButton.contentInsets = NSDirectionalEdgeInsets(top: 10, leading: 18, bottom: 10, trailing: 18)
        closeButton.configuration = configButton
        
        closeButton.translatesAutoresizingMaskIntoConstraints = false
        closeButton.addTarget(self, action: #selector(closeExternalWindow), for: .touchUpInside)

        modalVC.view.addSubview(closeButton)
        NSLayoutConstraint.activate([
            closeButton.topAnchor.constraint(equalTo: modalVC.view.safeAreaLayoutGuide.topAnchor, constant: 16),
            closeButton.trailingAnchor.constraint(equalTo: modalVC.view.safeAreaLayoutGuide.trailingAnchor, constant: -16)
        ])

        topVC.present(modalVC, animated: true) { [weak self] in
            self?.loadProjectorUrl(in: webView)
        }

        self.modalViewController = modalVC
        self.externalWebView = webView
    }

    private func createConfiguredWebView(frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let webView = WKWebView(frame: frame, configuration: configuration)
        #if DEBUG
        if #available(iOS 16.4, *) {
            webView.isInspectable = true
        }
        #endif
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        webView.isOpaque = true
        webView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.navigationDelegate = self
        return webView
    }

    private func loadProjectorUrl(in webView: WKWebView) {
        // 1. Dev mode check: If main webview runs on HTTP/HTTPS dev server (e.g. localhost:1420)
        if let mainWebView = findMainWebView(),
           let mainUrl = mainWebView.url,
           let scheme = mainUrl.scheme,
           (scheme == "http" || scheme == "https") {
            var components = URLComponents(url: mainUrl, resolvingAgainstBaseURL: false) ?? URLComponents()
            components.path = "/index.html"
            components.query = "view=projector"
            if let devUrl = components.url {
                print("[ExternalDisplayManager] Loading dev server projector URL: \(devUrl.absoluteString)")
                webView.load(URLRequest(url: devUrl))
                return
            }
        }

        // 2. Production/Release: Load directly from bundled dist/index.html using loadFileURL
        let bundleUrl = Bundle.main.bundleURL
        let distFolder = bundleUrl.appendingPathComponent("dist")
        let indexUrl = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "dist")
            ?? distFolder.appendingPathComponent("index.html")

        var components = URLComponents(url: indexUrl, resolvingAgainstBaseURL: false)
        components?.query = "view=projector"

        if let targetFileUrl = components?.url {
            print("[ExternalDisplayManager] Loading bundled file projector URL: \(targetFileUrl.absoluteString)")
            webView.loadFileURL(targetFileUrl, allowingReadAccessTo: bundleUrl)
        } else {
            print("[ExternalDisplayManager] Loading direct bundled index: \(indexUrl.absoluteString)")
            webView.loadFileURL(indexUrl, allowingReadAccessTo: bundleUrl)
        }
    }

    @objc public func closeExternalWindow() {
        print("[ExternalDisplayManager] Closing external/projector window")
        
        externalWebView?.stopLoading()
        externalWebView?.navigationDelegate = nil
        externalWebView?.removeFromSuperview()
        externalWebView = nil

        if let modalVC = self.modalViewController {
            modalVC.dismiss(animated: true, completion: nil)
            self.modalViewController = nil
        }

        if let window = self.externalWindow {
            window.isHidden = true
            window.rootViewController = nil
            self.externalWindow = nil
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
        
        DispatchQueue.main.async {
            webView.evaluateJavaScript(js, completionHandler: nil)
        }
    }
}

extension ExternalDisplayManager: WKScriptMessageHandler {
    public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "projectorSync" {
            if let bodyString = message.body as? String {
                self.lastStateJson = bodyString
                syncToExternalWebView(jsonString: bodyString)
            }
        } else if message.name == "requestProjectorSync" {
            print("[ExternalDisplayManager] Received requestProjectorSync")
            if let lastState = self.lastStateJson {
                syncToExternalWebView(jsonString: lastState)
            } else {
                findMainWebView()?.evaluateJavaScript("JSON.stringify(window.__PROJECTOR_LAST_STATE__ || {})") { [weak self] result, _ in
                    if let jsonString = result as? String, jsonString != "{}" {
                        self?.lastStateJson = jsonString
                        self?.syncToExternalWebView(jsonString: jsonString)
                    }
                }
            }
        }
    }
}

extension ExternalDisplayManager: WKNavigationDelegate {
    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        print("[ExternalDisplayManager] WKWebView finished loading: \(webView.url?.absoluteString ?? "")")
        webView.evaluateJavaScript("document.documentElement.classList.add('projector-view'); document.documentElement.setAttribute('data-view', 'projector');", completionHandler: nil)
        if let lastState = self.lastStateJson {
            syncToExternalWebView(jsonString: lastState)
        }
    }

    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        print("[ExternalDisplayManager] WKWebView failed: \(error.localizedDescription)")
    }

    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        print("[ExternalDisplayManager] WKWebView failed provisional navigation: \(error.localizedDescription)")
    }
}

@_cdecl("open_ios_projector_view")
public func open_ios_projector_view(urlPtr: UnsafePointer<CChar>?) {
    guard let urlPtr = urlPtr,
          let urlString = String(validatingUTF8: urlPtr) else {
        print("[Projector Error] Received null or invalid URL pointer from Rust FFI.")
        return
    }
    DispatchQueue.main.async {
        ExternalDisplayManager.shared.openProjectorView(urlString)
    }
}

@_cdecl("is_external_screen_connected")
public func is_external_screen_connected() -> Bool {
    return ExternalDisplayManager.shared.isExternalScreenConnected()
}

