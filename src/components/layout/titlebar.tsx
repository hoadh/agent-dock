import { useState, useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { platform } from "@tauri-apps/plugin-os";

const appWindow = getCurrentWindow();

/** Custom titlebar with drag region. macOS uses native traffic lights via titleBarStyle: overlay. */
export function Titlebar() {
  const [isMacOS, setIsMacOS] = useState(true); // default true since we develop on macOS

  useEffect(() => {
    // Detect platform at runtime
    try {
      const os = platform();
      setIsMacOS(os === "macos");
    } catch {
      // Fallback: assume macOS
    }
  }, []);

  return (
    <div
      data-tauri-drag-region
      className="h-10 flex items-center justify-between border-b bg-background select-none shrink-0"
    >
      {/* Left: spacer for macOS traffic lights, or app name on other platforms */}
      <div
        className={`flex items-center gap-2 ${isMacOS ? "pl-[72px]" : "pl-3"}`}
        data-tauri-drag-region
      >
        <span className="text-xs font-medium text-muted-foreground" data-tauri-drag-region>
          Agent Dock
        </span>
      </div>

      {/* Right: window controls (only on Windows/Linux) */}
      {!isMacOS && (
        <div className="flex items-center">
          <button
            onClick={() => appWindow.minimize()}
            className="h-10 w-12 flex items-center justify-center hover:bg-accent transition-colors"
            aria-label="Minimize"
          >
            <svg width="10" height="1" viewBox="0 0 10 1" className="fill-foreground">
              <rect width="10" height="1" />
            </svg>
          </button>
          <button
            onClick={() => appWindow.toggleMaximize()}
            className="h-10 w-12 flex items-center justify-center hover:bg-accent transition-colors"
            aria-label="Maximize"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-foreground fill-none">
              <rect x="0.5" y="0.5" width="9" height="9" strokeWidth="1" />
            </svg>
          </button>
          <button
            onClick={() => appWindow.close()}
            className="h-10 w-12 flex items-center justify-center hover:bg-destructive hover:text-white transition-colors"
            aria-label="Close"
          >
            <svg width="10" height="10" viewBox="0 0 10 10" className="stroke-foreground">
              <line x1="0" y1="0" x2="10" y2="10" strokeWidth="1" />
              <line x1="10" y1="0" x2="0" y2="10" strokeWidth="1" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
