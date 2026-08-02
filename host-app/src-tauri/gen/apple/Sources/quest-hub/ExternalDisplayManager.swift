import UIKit
import WebKit

@objc(ExternalDisplayManager)
public class ExternalDisplayManager: NSObject {
    @objc public static let shared = ExternalDisplayManager()

    public private(set) var externalWindow: UIWindow?
    public private(set) var externalWebView: WKWebView?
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

    @objc private func screenDidConnect(_ notification: Notification) {
        if let screen = notification.object as? UIScreen {
            print("[ExternalDisplayManager] External screen connected: \(screen.bounds)")
            findAndAttachExternalScene()
        }
    }

    @objc private func screenDidDisconnect(_ notification: Notification) {
        print("[ExternalDisplayManager] External screen disconnected")
        closeExternalWindow()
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

    public func attachExternalWindowScene(_ windowScene: UIWindowScene) {
        DispatchQueue.main.async { [weak self] in
            self?.attachBridgeToMainWebView()
            self?.setupWindowForScene(windowScene, isExternal: true)
        }
    }

    public func detachExternalWindowScene(_ windowScene: UIWindowScene) {
        DispatchQueue.main.async { [weak self] in
            if self?.externalWindow?.windowScene == windowScene {
                self?.closeExternalWindow()
            }
        }
    }

    public func attachBridgeToMainWebView() {
        guard let mainWebView = findMainWebView() else { return }
        let ucc = mainWebView.configuration.userContentController
        ucc.removeScriptMessageHandler(forName: "projectorSync")
        ucc.removeScriptMessageHandler(forName: "requestProjectorSync")
        ucc.add(self, name: "projectorSync")
        ucc.add(self, name: "requestProjectorSync")
        print("[ExternalDisplayManager] Attached projectorSync script message handlers to main webview")
    }

    private func findMainWebView() -> WKWebView? {
        for scene in UIApplication.shared.connectedScenes {
            guard let windowScene = scene as? UIWindowScene else { continue }
            for window in windowScene.windows {
                if window != self.externalWindow {
                    if let webView = findWebViewInView(window.rootViewController?.view) {
                        return webView
                    }
                }
            }
        }
        return nil
    }

    private func findWebViewInView(_ view: UIView?) -> WKWebView? {
        guard let view = view else { return nil }
        if let webView = view as? WKWebView {
            return webView
        }
        for subview in view.subviews {
            if let found = findWebViewInView(subview) {
                return found
            }
        }
        return nil
    }

    private func findAndAttachExternalScene() {
        let connectedScenes = UIApplication.shared.connectedScenes
        print("[ExternalDisplayManager] Connected scenes count: \(connectedScenes.count), screens count: \(UIScreen.screens.count)")

        // 1. Try finding dedicated external display scene
        for scene in connectedScenes {
            if let windowScene = scene as? UIWindowScene {
                var isExternalRole = false
                if #available(iOS 16.0, *) {
                    isExternalRole = (windowScene.session.role == .windowExternalDisplayNonInteractive)
                }
                if isExternalRole || windowScene.screen != UIScreen.main {
                    print("[ExternalDisplayManager] Attaching to external window scene")
                    setupWindowForScene(windowScene, isExternal: true)
                    return
                }
            }
        }

        // 2. Fallback: No external monitor connected -> Present Projector View overlay on primary iPad scene
        if let primaryScene = connectedScenes.compactMap({ $0 as? UIWindowScene }).first {
            print("[ExternalDisplayManager] Presenting Projector View on primary scene fallback")
            setupWindowForScene(primaryScene, isExternal: false)
        } else {
            print("[ExternalDisplayManager] Error: No valid UIWindowScene found")
        }
    }

    private func setupWindowForScene(_ windowScene: UIWindowScene, isExternal: Bool) {
        let bounds = windowScene.coordinateSpace.bounds

        if externalWindow == nil || externalWindow?.windowScene != windowScene {
            let window = UIWindow(windowScene: windowScene)
            window.frame = bounds
            if !isExternal {
                window.windowLevel = .normal + 1
            }

            let config = WKWebViewConfiguration()
            config.allowsInlineMediaPlayback = true
            config.mediaTypesRequiringUserActionForPlayback = []
            config.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
            config.setValue(true, forKey: "allowUniversalAccessFromFileURLs")

            let ucc = config.userContentController
            ucc.removeScriptMessageHandler(forName: "requestProjectorSync")
            ucc.add(self, name: "requestProjectorSync")

            let webView = WKWebView(frame: bounds, configuration: config)
            if #available(iOS 14.0, *) {
                webView.pageZoom = 2.0
            }
            webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            webView.isOpaque = true
            webView.backgroundColor = .black
            webView.scrollView.isScrollEnabled = false
            webView.scrollView.bounces = false
            webView.navigationDelegate = self

            let rootVC = UIViewController()
            rootVC.view.backgroundColor = .black
            rootVC.view.addSubview(webView)
            webView.frame = rootVC.view.bounds

            // If rendering on iPad's primary screen, provide a Close button to dismiss
            if !isExternal {
                let closeButton = UIButton(type: .system)
                closeButton.setTitle("✕ Close Projector", for: .normal)
                closeButton.setTitleColor(.white, for: .normal)
                closeButton.backgroundColor = UIColor(white: 0.2, alpha: 0.85)
                closeButton.layer.cornerRadius = 12
                closeButton.titleLabel?.font = UIFont.boldSystemFont(ofSize: 13)
                closeButton.contentEdgeInsets = UIEdgeInsets(top: 8, left: 14, bottom: 8, right: 14)
                closeButton.translatesAutoresizingMaskIntoConstraints = false
                closeButton.addTarget(self, action: #selector(closeExternalWindow), for: .touchUpInside)

                rootVC.view.addSubview(closeButton)
                NSLayoutConstraint.activate([
                    closeButton.topAnchor.constraint(equalTo: rootVC.view.safeAreaLayoutGuide.topAnchor, constant: 16),
                    closeButton.trailingAnchor.constraint(equalTo: rootVC.view.safeAreaLayoutGuide.trailingAnchor, constant: -16)
                ])
            }

            window.rootViewController = rootVC
            window.isHidden = false
            window.makeKeyAndVisible()

            self.externalWindow = window
            self.externalWebView = webView
        }

        loadActiveUrl()
    }

    private func loadActiveUrl() {
        guard let webView = externalWebView else { return }

        // Find dist/index.html inside Bundle.main
        guard let indexUrl = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "dist") else {
            print("[ExternalDisplayManager] Error: dist/index.html not found in app bundle")
            return
        }

        do {
            var htmlString = try String(contentsOf: indexUrl, encoding: .utf8)

            // Convert root-relative /assets/ paths to relative assets/
            htmlString = htmlString.replacingOccurrences(of: "src=\"/assets/", with: "src=\"assets/")
            htmlString = htmlString.replacingOccurrences(of: "href=\"/assets/", with: "href=\"assets/")

            // Inject search query ?view=projector into window.location
            let injectScript = "<script>try { history.replaceState(null, '', '?view=projector'); } catch(e){}</script>"
            if htmlString.contains("<head>") {
                htmlString = htmlString.replacingOccurrences(of: "<head>", with: "<head>" + injectScript)
            } else {
                htmlString = injectScript + htmlString
            }

            let bundleDir = indexUrl.deletingLastPathComponent()
            print("[ExternalDisplayManager] Loading dist HTML string with baseURL: \(bundleDir.absoluteString)")
            webView.loadHTMLString(htmlString, baseURL: bundleDir)
        } catch {
            print("[ExternalDisplayManager] Error reading index.html: \(error.localizedDescription)")
        }
    }

    @objc public func closeExternalWindow() {
        print("[ExternalDisplayManager] Closing external/projector window")
        externalWebView?.stopLoading()
        externalWebView = nil
        externalWindow?.isHidden = true
        externalWindow = nil
    }

    private func syncToExternalWebView(jsonString: String) {
        guard let webView = externalWebView else { return }
        let js = "window.postMessage({ type: 'STATE_SYNC', state: \(jsonString) }, '*');"
        webView.evaluateJavaScript(js) { _, error in
            if let error = error {
                print("[ExternalDisplayManager] Error evaluating JS on external webview: \(error.localizedDescription)")
            }
        }
    }
}

extension ExternalDisplayManager: WKScriptMessageHandler {
    public func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if message.name == "projectorSync" {
            if let bodyString = message.body as? String {
                print("[ExternalDisplayManager] Received projectorSync from main webview (length: \(bodyString.count))")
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
    guard let urlPtr = urlPtr else { return }
    let urlString = String(cString: urlPtr)
    ExternalDisplayManager.shared.openProjectorView(urlString)
}
