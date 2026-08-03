# iOS Build, Deployment & Native Best Practices

Build paths, deployment commands, CoreBluetooth lifecycle rules, and multi-webview event synchronization for iOS and iPadOS.

---

## 1. DerivedData Target Path Verification

* **Verify Target Path Before Installation**:
  `npx tauri ios run` builds into `debug-iphoneos` by default (`DerivedData/quest-hub-*/Build/Products/debug-iphoneos/Hello Party Quest.app`).
* Never install from `release-iphoneos` unless a release build succeeded.
* Always check `ls -ld` on DerivedData app bundles to confirm the latest modification timestamp before executing `xcrun devicectl device install app`.

---

## 2. Deployment Commands

* **Target Physical Device UDID**: `3B22CF7A-6C0D-57FB-A276-E7E4995C6A87` (Valentin’s iPad Mini)
* **Install Command**:
  ```bash
  xcrun devicectl device install app --device "3B22CF7A-6C0D-57FB-A276-E7E4995C6A87" "/Users/levshitsvv/Library/Developer/Xcode/DerivedData/quest-hub-fptylcwrfaomobcmelrnrsmetjku/Build/Products/debug-iphoneos/Hello Party Quest.app"
  ```
* **Launch Command**:
  ```bash
  xcrun devicectl device process launch --device "3B22CF7A-6C0D-57FB-A276-E7E4995C6A87" com.levshitsvv.quest-hub
  ```

---

## 3. CoreBluetooth & Multi-WebView Synchronization

* **Task Handle Abort**: Always abort background notification task handles (`task_handle.abort()`) prior to disconnecting BLE peripherals on iOS to avoid hanging `CBPeripheral` references in memory.
* **WKWebView Event Sync**: Listen to `window.addEventListener("message", ...)` inside projector view webviews to handle native Swift `window.postMessage` payloads dispatched from `ExternalDisplayManager.swift`.
