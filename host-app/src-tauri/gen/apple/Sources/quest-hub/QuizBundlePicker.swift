import Foundation
import UIKit
import UniformTypeIdentifiers

public typealias QuizShareCallback = @convention(c) (
    UnsafeMutableRawPointer?,
    Bool,
    UnsafePointer<CChar>?
) -> Void

public typealias QuizPickerCallback = @convention(c) (
    UnsafeMutableRawPointer?,
    UnsafePointer<CChar>?,
    UnsafePointer<CChar>?
) -> Void

@MainActor
private final class QuizBundlePickerCoordinator: NSObject,
    UIDocumentPickerDelegate,
    UIAdaptivePresentationControllerDelegate
{
    private var ctx: UnsafeMutableRawPointer?
    private var callback: QuizPickerCallback?
    private var completed = false
    private let onFinish: () -> Void

    init(
        ctx: UnsafeMutableRawPointer?,
        callback: QuizPickerCallback?,
        onFinish: @escaping () -> Void
    ) {
        self.ctx = ctx
        self.callback = callback
        self.onFinish = onFinish
        super.init()
    }

    func complete(path: String?, error: String?) {
        guard !completed else { return }
        completed = true

        let cb = callback
        let rawCtx = ctx
        callback = nil
        ctx = nil
        onFinish()

        guard let cb else { return }
        if let error {
            error.withCString { errPtr in
                cb(rawCtx, nil, errPtr)
            }
        } else if let path {
            path.withCString { pathPtr in
                cb(rawCtx, pathPtr, nil)
            }
        } else {
            cb(rawCtx, nil, nil)
        }
    }

    func documentPicker(
        _ controller: UIDocumentPickerViewController,
        didPickDocumentsAt urls: [URL]
    ) {
        guard let url = urls.first else {
            complete(path: nil, error: nil)
            return
        }
        complete(path: url.path, error: nil)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        complete(path: nil, error: nil)
    }

    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
        complete(path: nil, error: nil)
    }
}

@MainActor
private final class QuizBundlePresenter {
    static let shared = QuizBundlePresenter()
    private var activeCoordinator: QuizBundlePickerCoordinator?

    func presentShare(
        filePath: String,
        ctx: UnsafeMutableRawPointer?,
        callback: QuizShareCallback?
    ) {
        let invokeOnce = makeShareInvoker(ctx: ctx, callback: callback)
        guard let presenter = topApplicationViewController() else {
            invokeOnce(false, "No active view controller available to present share sheet")
            return
        }

        let fileURL = URL(fileURLWithPath: filePath)
        guard FileManager.default.fileExists(atPath: fileURL.path) else {
            invokeOnce(false, "Exported .qhquiz archive does not exist")
            return
        }

        let activityVC = UIActivityViewController(
            activityItems: [fileURL],
            applicationActivities: nil
        )
        if let popover = activityVC.popoverPresentationController {
            popover.sourceView = presenter.view
            popover.sourceRect = CGRect(
                x: presenter.view.bounds.midX,
                y: presenter.view.bounds.midY,
                width: 1,
                height: 1
            )
            popover.permittedArrowDirections = []
        }

        activityVC.completionWithItemsHandler = { _, completed, _, error in
            if let error {
                invokeOnce(false, error.localizedDescription)
            } else {
                invokeOnce(completed, nil)
            }
        }

        presenter.present(activityVC, animated: true)
    }

    func presentDocumentPicker(
        ctx: UnsafeMutableRawPointer?,
        callback: QuizPickerCallback?
    ) {
        if activeCoordinator != nil {
            if let callback {
                "Another file picker is already active".withCString { errPtr in
                    callback(ctx, nil, errPtr)
                }
            }
            return
        }

        let coordinator = QuizBundlePickerCoordinator(ctx: ctx, callback: callback) { [weak self] in
            self?.activeCoordinator = nil
        }

        guard let presenter = topApplicationViewController() else {
            coordinator.complete(
                path: nil,
                error: "No active view controller available to present document picker"
            )
            return
        }

        var contentTypes: [UTType] = []
        if let qhquizType = UTType(filenameExtension: "qhquiz") {
            contentTypes.append(qhquizType)
        }
        contentTypes.append(.zip)
        contentTypes.append(.archive)
        contentTypes.append(.data)

        let picker = UIDocumentPickerViewController(
            forOpeningContentTypes: contentTypes,
            asCopy: true
        )
        picker.allowsMultipleSelection = false
        picker.delegate = coordinator
        picker.presentationController?.delegate = coordinator
        activeCoordinator = coordinator

        presenter.present(picker, animated: true)
    }

    private func makeShareInvoker(
        ctx: UnsafeMutableRawPointer?,
        callback: QuizShareCallback?
    ) -> (Bool, String?) -> Void {
        var called = false
        return { completed, error in
            guard !called else { return }
            called = true
            guard let callback else { return }
            if let error {
                error.withCString { errPtr in
                    callback(ctx, completed, errPtr)
                }
            } else {
                callback(ctx, completed, nil)
            }
        }
    }

    private func topApplicationViewController() -> UIViewController? {
        let appScenes = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .filter { $0.session.role == .windowApplication }

        let targetScene = appScenes.first { $0.activationState == .foregroundActive }
            ?? appScenes.first
        guard let targetScene else { return nil }

        let window = targetScene.windows.first(where: { $0.isKeyWindow })
            ?? targetScene.windows.first
        var top = window?.rootViewController
        while let presented = top?.presentedViewController {
            top = presented
        }
        return top
    }
}

@_cdecl("ios_present_quiz_bundle_share")
public func ios_present_quiz_bundle_share(
    _ filePathPtr: UnsafePointer<CChar>?,
    _ ctx: UnsafeMutableRawPointer?,
    _ callback: QuizShareCallback?
) {
    let filePath = filePathPtr.flatMap { String(validatingCString: $0) }
    DispatchQueue.main.async {
        MainActor.assumeIsolated {
            guard let filePath else {
                if let callback {
                    "Invalid file path for iOS share sheet".withCString { errPtr in
                        callback(ctx, false, errPtr)
                    }
                }
                return
            }
            QuizBundlePresenter.shared.presentShare(
                filePath: filePath,
                ctx: ctx,
                callback: callback
            )
        }
    }
}

@_cdecl("ios_present_quiz_bundle_picker")
public func ios_present_quiz_bundle_picker(
    _ ctx: UnsafeMutableRawPointer?,
    _ callback: QuizPickerCallback?
) {
    DispatchQueue.main.async {
        MainActor.assumeIsolated {
            QuizBundlePresenter.shared.presentDocumentPicker(ctx: ctx, callback: callback)
        }
    }
}
