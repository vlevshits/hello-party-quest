import UIKit
import WebKit

@objc(ExternalDisplayManager)
@objcMembers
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



    private var mainRegisteredHandlers = Set<String>()

    public func attachBridgeToMainWebView() {
        guard let mainWebView = findMainWebView() else { return }
        let ucc = mainWebView.configuration.userContentController
        if !mainRegisteredHandlers.contains("projectorSync") {
            ucc.add(self, name: "projectorSync")
            mainRegisteredHandlers.insert("projectorSync")
        }
        if !mainRegisteredHandlers.contains("requestProjectorSync") {
            ucc.add(self, name: "requestProjectorSync")
            mainRegisteredHandlers.insert("requestProjectorSync")
        }
        print("[ExternalDisplayManager] Attached projectorSync script message handlers to main webview")
    }

    private func findMainWebView() -> WKWebView? {
        for window in UIApplication.shared.windows {
            if window != self.externalWindow {
                if let webView = findWebViewInView(window.rootViewController?.view) {
                    return webView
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
        let screens = UIScreen.screens
        print("[ExternalDisplayManager] Screens count: \(screens.count)")

        // 1. Try finding dedicated external display
        if screens.count > 1 {
            let externalScreen = screens.first(where: { $0 != UIScreen.main }) ?? UIScreen.main
            print("[ExternalDisplayManager] Attaching to external screen: \(externalScreen)")
            setupExternalDisplay(with: externalScreen)
            return
        }

        // 2. Fallback: Present Projector View overlay on primary iPad screen
        print("[ExternalDisplayManager] Presenting Projector View on primary screen fallback")
        setupExternalDisplay(with: UIScreen.main)
    }

    private func setupExternalDisplay(with screen: UIScreen) {
        let isExternal = screen != UIScreen.main
        let bounds = screen.bounds

        if externalWindow == nil || externalWindow?.screen != screen {
            let window: UIWindow
            let matchingScene = UIApplication.shared.connectedScenes
                .compactMap({ $0 as? UIWindowScene })
                .first(where: { $0.screen == screen })
                ?? UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).first

            if let scene = matchingScene {
                window = UIWindow(windowScene: scene)
            } else {
                window = UIWindow(frame: bounds)
                window.screen = screen
            }
            if !isExternal {
                window.windowLevel = .normal + 1
            }

            guard let mainWebView = findMainWebView() else {
                print("[ExternalDisplayManager] Error: Could not find main WKWebView to clone configuration")
                return
            }

            // Reuse Tauri's WKWebViewConfiguration to inherit the app:// scheme handler
            let config = mainWebView.configuration
            let webView = WKWebView(frame: bounds, configuration: config)

            #if DEBUG
            if #available(iOS 16.4, *) {
                webView.isInspectable = true
            }
            #endif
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
        
        // Find the main webview's current URL (which will be app://localhost or something similar)
        guard let mainWebView = findMainWebView(), let mainUrl = mainWebView.url else {
            print("[ExternalDisplayManager] Error: Could not determine main URL")
            return
        }

        var components = URLComponents(url: mainUrl, resolvingAgainstBaseURL: false)
        components?.path = "/"
        components?.query = "view=projector"
        
        if let projectorUrl = components?.url {
            print("[ExternalDisplayManager] Loading projector URL: \(projectorUrl.absoluteString)")
            webView.load(URLRequest(url: projectorUrl))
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
