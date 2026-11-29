import Foundation
import WebKit

private final class QuizMediaTaskState: @unchecked Sendable {
    private let lock = NSLock()
    private var stopped = false

    func markStopped() {
        lock.lock()
        stopped = true
        lock.unlock()
    }

    var isStopped: Bool {
        lock.lock()
        let value = stopped
        lock.unlock()
        return value
    }

    @discardableResult
    func withActiveTask(_ block: () -> Void) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard !stopped else { return false }
        block()
        return true
    }
}

private struct UncheckedSchemeTask: @unchecked Sendable {
    let raw: WKURLSchemeTask
}

public final class QuizMediaSchemeHandler: NSObject, WKURLSchemeHandler, @unchecked Sendable {
    public static let shared = QuizMediaSchemeHandler()

    private static let chunkSizeBytes = 256 * 1024 // 256 KiB

    private static let mimeTypes: [String: String] = [
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "webp": "image/webp",
        "gif": "image/gif",
        "avif": "image/avif",
        "heic": "image/heic",
        "svg": "image/svg+xml",
        "mp3": "audio/mpeg",
        "m4a": "audio/mp4",
        "aac": "audio/aac",
        "wav": "audio/wav",
        "ogg": "audio/ogg",
        "opus": "audio/opus",
        "flac": "audio/flac",
        "weba": "audio/webm",
        "mp4": "video/mp4",
        "m4v": "video/x-m4v",
        "mov": "video/quicktime",
        "webm": "video/webm",
        "ogv": "video/ogg",
    ]

    private let ioQueue = DispatchQueue(
        label: "com.levshitsvv.quest-hub.qhmedia",
        qos: .userInitiated
    )
    private let rootLock = NSLock()
    private var mediaRootURL: URL?

    private let tasksLock = NSLock()
    private var activeTasks: [ObjectIdentifier: QuizMediaTaskState] = [:]

    private override init() {
        super.init()
    }

    public func setMediaRoot(_ path: String) {
        let trimmed = path.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        let url = URL(fileURLWithPath: trimmed, isDirectory: true)
            .standardizedFileURL
            .resolvingSymlinksInPath()
        rootLock.lock()
        mediaRootURL = url
        rootLock.unlock()
    }

    private func getMediaRoot() -> URL? {
        rootLock.lock()
        let value = mediaRootURL
        rootLock.unlock()
        return value
    }

    public func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let taskID = ObjectIdentifier(urlSchemeTask)
        let state = QuizMediaTaskState()
        tasksLock.lock()
        activeTasks[taskID] = state
        tasksLock.unlock()

        let request = urlSchemeTask.request
        let wrappedTask = UncheckedSchemeTask(raw: urlSchemeTask)

        ioQueue.async { [weak self] in
            defer {
                self?.removeTask(taskID)
            }
            self?.serve(request: request, task: wrappedTask.raw, state: state)
        }
    }

    public func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        let taskID = ObjectIdentifier(urlSchemeTask)
        tasksLock.lock()
        let state = activeTasks.removeValue(forKey: taskID)
        tasksLock.unlock()
        state?.markStopped()
    }

    private func removeTask(_ taskID: ObjectIdentifier) {
        tasksLock.lock()
        activeTasks.removeValue(forKey: taskID)
        tasksLock.unlock()
    }

    private func serve(request: URLRequest, task: WKURLSchemeTask, state: QuizMediaTaskState) {
        guard !state.isStopped else { return }

        guard let url = request.url else {
            respondError(url: URL(string: "qhmedia://localhost/")!, status: 400, task: task, state: state)
            return
        }

        let method = (request.httpMethod ?? "GET").uppercased()
        if method == "OPTIONS" {
            if let resp = HTTPURLResponse(
                url: url,
                statusCode: 204,
                httpVersion: "HTTP/1.1",
                headerFields: [
                    "Access-Control-Allow-Origin": "*",
                    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
                    "Access-Control-Allow-Headers": "Range",
                ]
            ) {
                _ = state.withActiveTask {
                    task.didReceive(resp)
                    task.didFinish()
                }
            }
            return
        }

        guard method == "GET" || method == "HEAD" else {
            respondError(url: url, status: 405, task: task, state: state)
            return
        }

        guard let rootURL = getMediaRoot() else {
            respondError(url: url, status: 503, task: task, state: state)
            return
        }

        guard let (programID, fileName, mimeType) = parseMediaURL(url) else {
            respondError(url: url, status: 400, task: task, state: state)
            return
        }

        let candidateURL = rootURL
            .appendingPathComponent(programID, isDirectory: true)
            .appendingPathComponent(fileName, isDirectory: false)
            .standardizedFileURL
            .resolvingSymlinksInPath()

        let rootPrefix = rootURL.path.hasSuffix("/") ? rootURL.path : rootURL.path + "/"
        guard candidateURL.path.hasPrefix(rootPrefix) else {
            respondError(url: url, status: 403, task: task, state: state)
            return
        }

        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: candidateURL.path, isDirectory: &isDir),
              !isDir.boolValue
        else {
            respondError(url: url, status: 404, task: task, state: state)
            return
        }

        guard let attrs = try? FileManager.default.attributesOfItem(atPath: candidateURL.path),
              let fileSizeNum = attrs[.size] as? NSNumber
        else {
            respondError(url: url, status: 500, task: task, state: state)
            return
        }
        let fileSize = fileSizeNum.uint64Value

        if method == "HEAD" {
            guard let resp = HTTPURLResponse(
                url: url,
                statusCode: 200,
                httpVersion: "HTTP/1.1",
                headerFields: [
                    "Content-Type": mimeType,
                    "Accept-Ranges": "bytes",
                    "Content-Length": "\(fileSize)",
                    "Access-Control-Allow-Origin": "*",
                    "X-Content-Type-Options": "nosniff",
                ]
            ) else { return }
            _ = state.withActiveTask {
                task.didReceive(resp)
                task.didFinish()
            }
            return
        }

        let rangeHeader = request.value(forHTTPHeaderField: "Range")
        let startOffset: UInt64
        let endOffset: UInt64
        let statusCode: Int
        var headers: [String: String] = [
            "Content-Type": mimeType,
            "Accept-Ranges": "bytes",
            "Access-Control-Allow-Origin": "*",
            "X-Content-Type-Options": "nosniff",
        ]

        if let rangeHeader {
            guard let parsedRange = parseRangeHeader(rangeHeader, fileSize: fileSize) else {
                if let resp = HTTPURLResponse(
                    url: url,
                    statusCode: 416,
                    httpVersion: "HTTP/1.1",
                    headerFields: [
                        "Content-Range": "bytes */\(fileSize)",
                        "Access-Control-Allow-Origin": "*",
                    ]
                ) {
                    _ = state.withActiveTask {
                        task.didReceive(resp)
                        task.didFinish()
                    }
                }
                return
            }
            startOffset = parsedRange.start
            endOffset = parsedRange.end
            statusCode = 206
            let length = endOffset - startOffset + 1
            headers["Content-Length"] = "\(length)"
            headers["Content-Range"] = "bytes \(startOffset)-\(endOffset)/\(fileSize)"
        } else {
            startOffset = 0
            endOffset = fileSize > 0 ? fileSize - 1 : 0
            statusCode = 200
            headers["Content-Length"] = "\(fileSize)"
        }

        guard let response = HTTPURLResponse(
            url: url,
            statusCode: statusCode,
            httpVersion: "HTTP/1.1",
            headerFields: headers
        ) else {
            respondError(url: url, status: 500, task: task, state: state)
            return
        }

        guard let handle = try? FileHandle(forReadingFrom: candidateURL) else {
            respondError(url: url, status: 404, task: task, state: state)
            return
        }
        defer {
            try? handle.close()
        }

        guard state.withActiveTask({ task.didReceive(response) }) else { return }

        if fileSize == 0 {
            _ = state.withActiveTask { task.didFinish() }
            return
        }

        do {
            try handle.seek(toOffset: startOffset)
            var remaining = endOffset - startOffset + 1
            while remaining > 0 {
                if state.isStopped {
                    return
                }
                let toRead = Int(min(UInt64(Self.chunkSizeBytes), remaining))
                let chunk: Data? = try autoreleasepool {
                    try handle.read(upToCount: toRead)
                }
                guard let data = chunk, !data.isEmpty else {
                    break
                }
                let delivered = state.withActiveTask {
                    task.didReceive(data)
                }
                if !delivered {
                    return
                }
                remaining -= UInt64(data.count)
            }
            _ = state.withActiveTask {
                task.didFinish()
            }
        } catch {
            _ = state.withActiveTask {
                task.didFailWithError(error)
            }
        }
    }

    private func respondError(
        url: URL,
        status: Int,
        task: WKURLSchemeTask,
        state: QuizMediaTaskState
    ) {
        guard let resp = HTTPURLResponse(
            url: url,
            statusCode: status,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": "text/plain; charset=utf-8",
                "Access-Control-Allow-Origin": "*",
            ]
        ) else { return }
        _ = state.withActiveTask {
            task.didReceive(resp)
            task.didFinish()
        }
    }

    private func parseMediaURL(_ url: URL) -> (programID: String, fileName: String, mimeType: String)? {
        guard url.scheme?.lowercased() == "qhmedia" else { return nil }
        if let host = url.host?.lowercased(),
           !host.isEmpty,
           host != "localhost",
           host != "qhmedia.localhost"
        {
            return nil
        }

        let segments = url.path
            .split(separator: "/", omittingEmptySubsequences: false)
            .dropFirst()
            .map(String.init)
        guard segments.count == 2 else { return nil }

        let programID = segments[0]
        let fileName = segments[1]
        guard isSafeID(programID) else { return nil }
        guard let dotIdx = fileName.lastIndex(of: ".") else { return nil }
        let assetID = String(fileName[..<dotIdx])
        let ext = String(fileName[fileName.index(after: dotIdx)...]).lowercased()
        guard isSafeID(assetID), let mimeType = Self.mimeTypes[ext] else { return nil }
        return (programID, "\(assetID).\(ext)", mimeType)
    }

    private func isSafeID(_ value: String) -> Bool {
        guard !value.isEmpty, value.count <= 128 else { return false }
        return value.unicodeScalars.allSatisfy { scalar in
            (scalar.value >= 0x30 && scalar.value <= 0x39) // 0-9
                || (scalar.value >= 0x41 && scalar.value <= 0x5A) // A-Z
                || (scalar.value >= 0x61 && scalar.value <= 0x7A) // a-z
                || scalar == "_"
                || scalar == "-"
        }
    }

    private func parseRangeHeader(
        _ header: String,
        fileSize: UInt64
    ) -> (start: UInt64, end: UInt64)? {
        guard fileSize > 0 else { return nil }
        let trimmed = header.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.lowercased().hasPrefix("bytes=") else { return nil }
        let spec = String(trimmed.dropFirst(6)).trimmingCharacters(in: .whitespacesAndNewlines)
        guard !spec.isEmpty, !spec.contains(",") else { return nil }

        let parts = spec.split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
        guard parts.count == 2 else { return nil }
        let startStr = String(parts[0]).trimmingCharacters(in: .whitespaces)
        let endStr = String(parts[1]).trimmingCharacters(in: .whitespaces)

        if startStr.isEmpty {
            guard let suffix = UInt64(endStr), suffix > 0 else { return nil }
            let start = fileSize > suffix ? fileSize - suffix : 0
            return (start, fileSize - 1)
        }

        guard let start = UInt64(startStr), start < fileSize else { return nil }
        if endStr.isEmpty {
            return (start, fileSize - 1)
        }
        guard let requestedEnd = UInt64(endStr), requestedEnd >= start else { return nil }
        return (start, min(requestedEnd, fileSize - 1))
    }
}

@_cdecl("set_ios_quiz_media_root")
public func set_ios_quiz_media_root(_ pathPtr: UnsafePointer<CChar>?) {
    guard let pathPtr, let path = String(validatingCString: pathPtr) else { return }
    QuizMediaSchemeHandler.shared.setMediaRoot(path)
}
