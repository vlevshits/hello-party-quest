import { invoke } from "@tauri-apps/api/core";

/**
 * Exports a JSON payload cleanly across Desktop Tauri (native save dialog),
 * iPadOS/iOS WebKit (Web Share API file sheet when supported), and desktop browsers
 * (delayed URL revocation so WebKit/Safari download streams never cancel prematurely).
 */
export async function exportJsonFile(defaultFilename: string, jsonContent: string): Promise<void> {
  try {
    const saved = await invoke<boolean>("save_json_file", {
      defaultName: defaultFilename,
      content: jsonContent,
    });
    if (saved) {
      return;
    }
  } catch {
    // Native dialog unavailable (e.g., iOS or pure browser environment) — proceed to web fallback
  }

  const blob = new Blob([jsonContent], { type: "application/json" });

  // iOS / iPadOS Web Share sheet with File attachment
  const isIos =
    typeof navigator !== "undefined" &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

  if (isIos && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      const file = new File([blob], defaultFilename, { type: "application/json" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: defaultFilename });
        return;
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
    }
  }

  // File System Access API fallback where supported
  if (typeof window !== "undefined" && "showSaveFilePicker" in window) {
    try {
      const handle = await (window as unknown as {
        showSaveFilePicker: (opts: unknown) => Promise<{
          createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>;
        }>;
      }).showSaveFilePicker({
        suggestedName: defaultFilename,
        types: [
          {
            description: "JSON File",
            accept: { "application/json": [".json"] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return;
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
    }
  }

  // Anchor download fallback with delayed Blob URL revocation (10s) for WebKit reliability
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = defaultFilename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

