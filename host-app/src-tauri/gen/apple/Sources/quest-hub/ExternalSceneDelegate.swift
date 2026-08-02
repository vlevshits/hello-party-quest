import UIKit

public class ExternalSceneDelegate: UIResponder, UIWindowSceneDelegate {
    public var window: UIWindow?

    public func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        print("[ExternalSceneDelegate] External scene connected: \(session.role.rawValue)")
        ExternalDisplayManager.shared.attachExternalWindowScene(windowScene)
    }

    public func sceneDidDisconnect(_ scene: UIScene) {
        guard let windowScene = scene as? UIWindowScene else { return }
        print("[ExternalSceneDelegate] External scene disconnected")
        ExternalDisplayManager.shared.detachExternalWindowScene(windowScene)
    }
}
