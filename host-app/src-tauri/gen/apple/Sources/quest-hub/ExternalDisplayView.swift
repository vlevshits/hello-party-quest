import SwiftUI
import UIKit
import WebKit

public struct ExternalDisplayView: View {
    public let manager: ExternalDisplayManager

    public init(manager: ExternalDisplayManager) {
        self.manager = manager
    }

    public var body: some View {
        ZStack {
            Color.black
            ProjectorWebViewRepresentable(
                manager: manager,
                activeUrlString: manager.activeUrlString
            )
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .ignoresSafeArea()
    }
}

struct ProjectorWebViewRepresentable: UIViewRepresentable {
    let manager: ExternalDisplayManager
    let activeUrlString: String

    final class Coordinator {
        var loadedUrlString: String?
    }

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let webView = manager.makeConfiguredExternalWebView()
        manager.registerExternalWebView(webView)
        context.coordinator.loadedUrlString = activeUrlString
        manager.loadProjectorUrl(activeUrlString, in: webView)
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        if context.coordinator.loadedUrlString != activeUrlString {
            context.coordinator.loadedUrlString = activeUrlString
            manager.loadProjectorUrl(activeUrlString, in: webView)
        }
    }

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        coordinator.loadedUrlString = nil
        ExternalDisplayManager.shared.unregisterExternalWebView(webView)
    }
}
