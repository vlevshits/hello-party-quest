import Observation
import UIKit

extension ExternalDisplayManager {
    internal func ensureSceneAccessoryRegistered() {
        guard #available(iOS 27.0, *) else {
            return
        }
        registerSceneAccessoryIfNeeded()
    }

    internal func isSceneAccessoryAvailable() -> Bool {
        guard #available(iOS 27.0, *) else {
            return false
        }
        return (sceneAccessoryRegistration as? UISceneAccessoryRegistration)?.isAvailable == true
    }

    @available(iOS 27.0, *)
    internal func enableSceneAccessoryIfRegistered() {
        guard let registration = sceneAccessoryRegistration as? UISceneAccessoryRegistration else {
            return
        }
        if !registration.isEnabled {
            NSLog("[ExternalDisplayManager] Enabling iOS 27 UISceneAccessory for external display")
        }
        registration.isEnabled = true
    }

    @available(iOS 27.0, *)
    private func registerSceneAccessoryIfNeeded() {
        guard let rootVC = findPrimaryApplicationRootViewController() else {
            return
        }

        if sceneAccessoryViewController === rootVC,
           sceneAccessoryRegistration is UISceneAccessoryRegistration
        {
            return
        }

        if let oldVC = sceneAccessoryViewController,
           let oldReg = sceneAccessoryRegistration as? UISceneAccessoryRegistration
        {
            oldVC.unregisterSceneAccessory(oldReg)
        }
        sceneAccessoryRegistration = nil
        sceneAccessoryViewController = nil

        let config = UISceneConfiguration(
            name: "External Display Configuration",
            sessionRole: .windowExternalDisplayNonInteractive
        )
        config.delegateClass = ExternalDisplaySceneDelegate.self

        let accessory = UISceneAccessory.externalNonInteractive(sceneConfiguration: config)
        let registration = rootVC.registerSceneAccessory(accessory)

        sceneAccessoryRegistration = registration
        sceneAccessoryViewController = rootVC
        lastNotifiedAccessoryAvailable = registration.isAvailable

        NSLog(
            "[ExternalDisplayManager] Registered iOS 27 UISceneAccessory (isAvailable: %@)",
            registration.isAvailable ? "true" : "false"
        )

        if registration.isAvailable {
            isExternalDisplayConnected = true
            attachBridgeToMainWebViewWithRetry()
            notifyMainWebViewDisplayChange(
                connected: checkExternalDisplayConnected(),
                bounds: externalScreenBounds
            )
        }

        observeSceneAccessoryAvailability(registration)
    }

    @available(iOS 27.0, *)
    private func observeSceneAccessoryAvailability(_ registration: UISceneAccessoryRegistration) {
        guard (sceneAccessoryRegistration as? UISceneAccessoryRegistration) === registration else {
            return
        }

        let isAvailable = withObservationTracking {
            registration.isAvailable
        } onChange: { [weak self, weak registration] in
            Task { @MainActor [weak self, weak registration] in
                guard let self, let registration else { return }
                guard (self.sceneAccessoryRegistration as? UISceneAccessoryRegistration) === registration else {
                    return
                }
                self.handleSceneAccessoryAvailabilityChanged(registration)
                self.observeSceneAccessoryAvailability(registration)
            }
        }

        if isAvailable != lastNotifiedAccessoryAvailable {
            handleSceneAccessoryAvailabilityChanged(registration)
        }
    }

    @available(iOS 27.0, *)
    private func handleSceneAccessoryAvailabilityChanged(_ registration: UISceneAccessoryRegistration) {
        let isAvailable = registration.isAvailable
        lastNotifiedAccessoryAvailable = isAvailable

        let connected = checkExternalDisplayConnected()
        isExternalDisplayConnected = connected
        if !connected {
            externalScreenBounds = .zero
        }

        NSLog(
            "[ExternalDisplayManager] UISceneAccessory availability changed (isAvailable: %@, connected: %@)",
            isAvailable ? "true" : "false",
            connected ? "true" : "false"
        )

        attachBridgeToMainWebViewWithRetry()
        notifyMainWebViewDisplayChange(connected: connected, bounds: externalScreenBounds)
    }

    private func findPrimaryApplicationRootViewController() -> UIViewController? {
        let appScenes = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { $0.session.role == .windowApplication }

        let prioritizedScenes = appScenes.sorted { lhs, rhs in
            Self.sceneActivationPriority(lhs.activationState) < Self.sceneActivationPriority(rhs.activationState)
        }

        for scene in prioritizedScenes {
            if let keyRoot = scene.windows.first(where: { $0.isKeyWindow && $0.rootViewController != nil })?.rootViewController {
                return keyRoot
            }
            if let visibleRoot = scene.windows.first(where: { !$0.isHidden && $0.rootViewController != nil })?.rootViewController {
                return visibleRoot
            }
            if let anyRoot = scene.windows.first(where: { $0.rootViewController != nil })?.rootViewController {
                return anyRoot
            }
        }
        return nil
    }

    private static func sceneActivationPriority(_ state: UIScene.ActivationState) -> Int {
        switch state {
        case .foregroundActive:
            return 0
        case .foregroundInactive:
            return 1
        case .background:
            return 2
        case .unattached:
            return 3
        @unknown default:
            return 4
        }
    }
}
