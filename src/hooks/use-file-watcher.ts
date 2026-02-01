import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { useRegistryStore } from "@/stores/registry-store";
import type { ConfigChangeEvent } from "@/lib/types";

export function useFileWatcher() {
  const refresh = useRegistryStore((s) => s.refresh);

  useEffect(() => {
    const unlisten = listen<ConfigChangeEvent>("config-files-changed", () => {
      refresh();
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [refresh]);
}
