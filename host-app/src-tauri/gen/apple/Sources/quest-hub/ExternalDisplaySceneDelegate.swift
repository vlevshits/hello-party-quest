import SwiftUI
import UIKit

private final class NonInteractiveExternalWindow: UIWindow {
    override var canBecomeKey: Bool {
        false
    }
}

@objc(ExternalDisplaySceneDelegate)
@MainActor
public final class ExternalDisplaySceneDelegate: UIResponder, UIWindowSceneDelegate {
    public var window: UIWindow?

    public func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else {
            return
        }

        let isDifferentFromMainScreen = Self.isNonMainScreen(windowScene)

        // Strictly verify this scene belongs to an external display and NEVER the built-in iPad screen.
        guard isDifferentFromMainScreen else {
            NSLog(
                "[ExternalDisplaySceneDelegate] Ignoring non-external scene connection (role: %@)",
                session.role.rawValue
            )
            return
        }

        NSLog(
            "[ExternalDisplaySceneDelegate] Connecting external display scene (role: %@, bounds: %@)",
            session.role.rawValue,
            NSCoder.string(for: windowScene.screen.bounds)
        )

        windowScene.screen.overscanCompensation = .none

        let manager = ExternalDisplayManager.shared
        let hostingController = UIHostingController(rootView: ExternalDisplayView(manager: manager))
        hostingController.view.backgroundColor = .black
        hostingController.safeAreaRegions = []

        let externalWindow = NonInteractiveExternalWindow(windowScene: windowScene)
        externalWindow.backgroundColor = .black
        externalWindow.rootViewController = hostingController
        externalWindow.makeKeyAndVisible()

        self.window = externalWindow
        manager.handleExternalSceneConnected(windowScene)
    }

    public func windowScene(
        _ windowScene: UIWindowScene,
        didUpdate previousCoordinateSpace: UICoordinateSpace,
        interfaceOrientation previousInterfaceOrientation: UIInterfaceOrientation,
        traitCollection previousTraitCollection: UITraitCollection
    ) {
        ExternalDisplayManager.shared.handleExternalSceneUpdated(windowScene)
    }

    public func sceneDidDisconnect(_ scene: UIScene) {
        window?.isHidden = true
        window?.rootViewController = nil
        window = nil

        ExternalDisplayManager.shared.handleExternalSceneDisconnected(scene as? UIWindowScene)
    }

    private static func isNonMainScreen(_ windowScene: UIWindowScene) -> Bool {
        if windowScene.session.role == .windowApplication {
            return false
        }
        let appSceneScreens = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { $0.session.role == .windowApplication }
            .map(\.screen)
        if let primaryScreen = appSceneScreens.first {
            return windowScene.screen !== primaryScreen
        }
        return windowScene.session.role == .windowExternalDisplayNonInteractive
            || windowScene.session.role.rawValue == "UIWindowSceneSessionRoleExternalDisplay"
    }
}
