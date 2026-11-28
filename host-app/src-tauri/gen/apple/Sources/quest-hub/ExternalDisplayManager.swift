import Observation
import SwiftUI
import UIKit
import WebKit

@MainActor
@Observable
public final class ExternalDisplayManager: NSObject {
    public static let shared = ExternalDisplayManager()

    public internal(set) var isExternalDisplayConnected: Bool = false
    public internal(set) var externalScreenBounds: CGRect = .zero
    public var activeUrlString: String = "index.html?view=projector"
    public internal(set) var lastStateJson: String?

    @ObservationIgnored
    internal var sceneAccessoryRegistration: AnyObject?

    @ObservationIgnored
    internal weak var sceneAccessoryViewController: UIViewController?

    @ObservationIgnored
    internal var lastNotifiedAccessoryAvailable: Bool = false

    @ObservationIgnored
    internal weak var externalScene: UIWindowScene?

    @ObservationIgnored
    private var legacyExternalWindow: UIWindow?

    @ObservationIgnored
    private weak var legacyExternalScreen: UIScreen?

    @ObservationIgnored
    public internal(set) weak var externalWebView: WKWebView?

    @ObservationIgnored
    internal weak var bridgedMainWebView: WKWebView?

    private override init() {
        super.init()
        registerNotificationObservers()
        ensureSceneAccessoryRegistered()
        if let scene = Self.findConnectedExternalWindowScene() {
            externalScene = scene
            isExternalDisplayConnected = true
            externalScreenBounds = scene.screen.bounds
        } else if let screen = Self.findConnectedExternalScreen() {
            isExternalDisplayConnected = true
            externalScreenBounds = screen.bounds
        } else if isSceneAccessoryAvailable() {
            isExternalDisplayConnected = true
        }
    }

    public func checkExternalDisplayConnected() -> Bool {
        ensureSceneAccessoryRegistered()

        if isSceneAccessoryAvailable() {
            return true
        }

        if isExternalDisplayConnected {
            if let scene = externalScene, scene.activationState != .unattached {
                return true
            }
            if let legacyWindow = legacyExternalWindow,
               !legacyWindow.isHidden,
               let screen = legacyExternalScreen,
               UIScreen.screens.contains(where: { $0 === screen }),
               !Self.primaryApplicationScreens().contains(where: { $0 === screen })
            {
                return true
            }
        }
        if Self.findConnectedExternalWindowScene() != nil {
            return true
        }
        return Self.findConnectedExternalScreen() != nil
    }

    public func handleExternalSceneConnected(_ windowScene: UIWindowScene) {
        teardownLegacyExternalWindow()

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

        if let webView = externalWebView,
           windowScene == nil || webView.window?.windowScene === windowScene
        {
            unregisterExternalWebView(webView)
        }

        if let windowScene,
           let legacyWindow = legacyExternalWindow,
           legacyWindow.windowScene === windowScene || legacyExternalScreen === windowScene.screen
        {
            teardownLegacyExternalWindow()
        }

        if let fallbackScene = Self.findConnectedExternalWindowScene(excluding: windowScene) {
            externalScene = fallbackScene
            isExternalDisplayConnected = true
            externalScreenBounds = fallbackScene.screen.bounds
        } else if let fallbackScreen = Self.findConnectedExternalScreen(excluding: windowScene?.screen) {
            externalScene = nil
            isExternalDisplayConnected = true
            externalScreenBounds = fallbackScreen.bounds
            if externalWebView == nil {
                attachFallbackExternalWindowIfNeeded()
            }
        } else {
            teardownLegacyExternalWindow()
            externalScene = nil
            isExternalDisplayConnected = isSceneAccessoryAvailable()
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

        ensureSceneAccessoryRegistered()
        attachBridgeToMainWebViewWithRetry()

        if #available(iOS 27.0, *) {
            enableSceneAccessoryIfRegistered()
        }

        // Strictly never present ExternalDisplayView on the built-in iPad screen.
        // If an external display (UIWindowScene or AirPlay UIScreen) is connected without
        // an active externalWebView yet, attach the fallback window on the external display.
        if externalWebView == nil {
            attachFallbackExternalWindowIfNeeded()
        }

        if let webView = externalWebView {
            if webView.url == nil {
                loadProjectorUrl(activeUrlString, in: webView)
            } else {
                requestOrReplayLatestState()
            }
        }
    }

    private func registerNotificationObservers() {
        let center = NotificationCenter.default

        center.addObserver(
            forName: UIScreen.didConnectNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            let screen = notification.object as? UIScreen
            MainActor.assumeIsolated {
                self?.handleScreenDidConnect(screen)
            }
        }

        center.addObserver(
            forName: UIScreen.didDisconnectNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            let screen = notification.object as? UIScreen
            MainActor.assumeIsolated {
                self?.handleScreenDidDisconnect(screen)
            }
        }

        center.addObserver(
            forName: UIScene.willConnectNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            let scene = notification.object as? UIWindowScene
            MainActor.assumeIsolated {
                self?.handleSceneWillConnectNotification(scene)
            }
        }

        center.addObserver(
            forName: UIScene.didDisconnectNotification,
            object: nil,
            queue: .main
        ) { [weak self] notification in
            let scene = notification.object as? UIWindowScene
            MainActor.assumeIsolated {
                self?.handleSceneDidDisconnectNotification(scene)
            }
        }

        center.addObserver(
            forName: UIApplication.didBecomeActiveNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            MainActor.assumeIsolated {
                self?.handleAppDidBecomeActive()
            }
        }
    }

    private func handleScreenDidConnect(_ screen: UIScreen?) {
        let primaryScreens = Self.primaryApplicationScreens()
        let targetScreen =
            screen.flatMap { candidate in
                primaryScreens.contains(where: { $0 === candidate }) ? nil : candidate
            } ?? Self.findConnectedExternalScreen()

        guard let targetScreen else {
            return
        }

        NSLog(
            "[ExternalDisplayManager] External UIScreen connected (bounds: %@)",
            NSCoder.string(for: targetScreen.bounds)
        )

        isExternalDisplayConnected = true
        externalScreenBounds = targetScreen.bounds

        attachBridgeToMainWebViewWithRetry()
        notifyMainWebViewDisplayChange(connected: true, bounds: targetScreen.bounds)

        if externalWebView == nil {
            attachFallbackExternalWindowIfNeeded()
        }
    }

    private func handleScreenDidDisconnect(_ screen: UIScreen?) {
        NSLog("[ExternalDisplayManager] UIScreen disconnected notification received")

        if let legacyScreen = legacyExternalScreen,
           screen == nil
            || screen === legacyScreen
            || !UIScreen.screens.contains(where: { $0 === legacyScreen })
        {
            teardownLegacyExternalWindow()
        }

        if let activeScene = externalScene,
           let screen,
           activeScene.screen === screen
        {
            externalScene = nil
        }

        if let fallbackScene = Self.findConnectedExternalWindowScene(),
           fallbackScene.screen !== screen
        {
            externalScene = fallbackScene
            isExternalDisplayConnected = true
            externalScreenBounds = fallbackScene.screen.bounds
        } else if let fallbackScreen = Self.findConnectedExternalScreen(excluding: screen) {
            isExternalDisplayConnected = true
            externalScreenBounds = fallbackScreen.bounds
            if externalWebView == nil {
                attachFallbackExternalWindowIfNeeded()
            }
        } else {
            teardownLegacyExternalWindow()
            externalScene = nil
            isExternalDisplayConnected = false
            externalScreenBounds = .zero
        }

        notifyMainWebViewDisplayChange(
            connected: isExternalDisplayConnected,
            bounds: externalScreenBounds
        )
    }

    private func handleSceneWillConnectNotification(_ scene: UIWindowScene?) {
        guard let scene else { return }
        guard scene.session.role != .windowApplication else { return }
        guard !Self.primaryApplicationScreens().contains(where: { $0 === scene.screen }) else { return }

        if externalScene !== scene {
            externalScene = scene
        }
        isExternalDisplayConnected = true
        externalScreenBounds = scene.screen.bounds

        attachBridgeToMainWebViewWithRetry()
        notifyMainWebViewDisplayChange(connected: true, bounds: scene.screen.bounds)
    }

    private func handleSceneDidDisconnectNotification(_ scene: UIWindowScene?) {
        guard let scene else { return }
        guard scene.session.role != .windowApplication else { return }
        if externalScene === scene || legacyExternalWindow?.windowScene === scene {
            handleExternalSceneDisconnected(scene)
        }
    }

    private func handleAppDidBecomeActive() {
        ensureSceneAccessoryRegistered()
        let wasConnected = isExternalDisplayConnected
        let previousBounds = externalScreenBounds

        if let scene = Self.findConnectedExternalWindowScene() {
            if externalScene !== scene {
                externalScene = scene
            }
            isExternalDisplayConnected = true
            externalScreenBounds = scene.screen.bounds
            if externalWebView == nil {
                attachFallbackExternalWindowIfNeeded()
            }
        } else if let screen = Self.findConnectedExternalScreen() {
            isExternalDisplayConnected = true
            externalScreenBounds = screen.bounds
            if externalWebView == nil && legacyExternalWindow == nil {
                attachFallbackExternalWindowIfNeeded()
            }
        } else if isSceneAccessoryAvailable() {
            isExternalDisplayConnected = true
        } else {
            if legacyExternalWindow != nil {
                teardownLegacyExternalWindow()
            }
            externalScene = nil
            isExternalDisplayConnected = false
            externalScreenBounds = .zero
        }

        attachBridgeToMainWebViewWithRetry()

        if isExternalDisplayConnected
            || wasConnected != isExternalDisplayConnected
            || previousBounds != externalScreenBounds
        {
            notifyMainWebViewDisplayChange(
                connected: isExternalDisplayConnected,
                bounds: externalScreenBounds
            )
        }
    }

    private func attachFallbackExternalWindowIfNeeded() {
        guard externalWebView == nil else {
            return
        }

        if let existingLegacy = legacyExternalWindow,
           !existingLegacy.isHidden,
           let screen = legacyExternalScreen,
           UIScreen.screens.contains(where: { $0 === screen })
        {
            return
        }

        teardownLegacyExternalWindow()

        if let scene = Self.findConnectedExternalWindowScene() {
            // If ExternalDisplaySceneDelegate already attached a visible window to this scene,
            // do not attach a duplicate window.
            let hasVisibleSceneWindow = scene.windows.contains {
                !$0.isHidden && $0.rootViewController != nil
            }
            externalScene = scene
            isExternalDisplayConnected = true
            externalScreenBounds = scene.screen.bounds
            guard !hasVisibleSceneWindow else {
                return
            }

            scene.screen.overscanCompensation = .none

            let hostingController = UIHostingController(rootView: ExternalDisplayView(manager: self))
            hostingController.view.backgroundColor = .black
            hostingController.safeAreaRegions = []

            let window = NonInteractiveExternalWindow(windowScene: scene)
            window.backgroundColor = .black
            window.rootViewController = hostingController
            window.isHidden = false

            legacyExternalWindow = window
            legacyExternalScreen = scene.screen
            NSLog(
                "[ExternalDisplayManager] Attached fallback window to external UIWindowScene (bounds: %@)",
                NSCoder.string(for: scene.screen.bounds)
            )
            return
        }

        if let screen = Self.findConnectedExternalScreen() {
            screen.overscanCompensation = .none

            let hostingController = UIHostingController(rootView: ExternalDisplayView(manager: self))
            hostingController.view.backgroundColor = .black
            hostingController.safeAreaRegions = []

            let window = NonInteractiveExternalWindow(frame: screen.bounds)
            window.screen = screen
            window.backgroundColor = .black
            window.rootViewController = hostingController
            window.isHidden = false

            legacyExternalWindow = window
            legacyExternalScreen = screen
            isExternalDisplayConnected = true
            externalScreenBounds = screen.bounds
            NSLog(
                "[ExternalDisplayManager] Attached legacy external window to AirPlay/external UIScreen (bounds: %@)",
                NSCoder.string(for: screen.bounds)
            )
        }
    }

    private func teardownLegacyExternalWindow() {
        guard let window = legacyExternalWindow else {
            legacyExternalScreen = nil
            return
        }
        if let webView = externalWebView, webView.window === window {
            unregisterExternalWebView(webView)
        }
        window.isHidden = true
        window.rootViewController = nil
        legacyExternalWindow = nil
        legacyExternalScreen = nil
    }

    private static func primaryApplicationScreens() -> [UIScreen] {
        let appScreens = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { $0.session.role == .windowApplication }
            .map(\.screen)
        if !appScreens.isEmpty {
            return appScreens
        }
        return [UIScreen.main]
    }

    private static func findConnectedExternalScreen(
        excluding excludedScreen: UIScreen? = nil
    ) -> UIScreen? {
        let excludedScreens = primaryApplicationScreens()
        return UIScreen.screens.first { screen in
            screen !== excludedScreen
                && !excludedScreens.contains(where: { $0 === screen })
        }
    }

    private static func findConnectedExternalWindowScene(
        excluding excludedScene: UIWindowScene? = nil
    ) -> UIWindowScene? {
        let windowScenes = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { $0 !== excludedScene && $0.activationState != .unattached }

        let appScreens = windowScenes
            .filter { $0.session.role == .windowApplication }
            .map(\.screen)

        return windowScenes.first { scene in
            guard scene.session.role != .windowApplication else {
                return false
            }
            let isExternalRole =
                scene.session.role == .windowExternalDisplayNonInteractive
                || scene.session.role.rawValue == "UIWindowSceneSessionRoleExternalDisplay"
            if isExternalRole {
                if !appScreens.isEmpty {
                    return !appScreens.contains(where: { $0 === scene.screen })
                }
                return scene.screen !== UIScreen.main
            }
            if !appScreens.isEmpty {
                return !appScreens.contains(where: { $0 === scene.screen })
            }
            return false
        }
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
