import { useCallback } from "react";
import { tauriApi } from "@/lib/tauri";
import { useEditorStore } from "@/stores/editor-store";
import { useRegistryStore } from "@/stores/registry-store";

export function useConfig() {
  const openTab = useEditorStore((s) => s.openTab);
  const markSaved = useEditorStore((s) => s.markSaved);
  const refresh = useRegistryStore((s) => s.refresh);

  const openConfig = useCallback(
    async (configId: string) => {
      const item = useRegistryStore.getState().getById(configId);
      if (!item) return;
      const content = await tauriApi.readConfigContent(item.file_path);
      openTab(configId, item.name, content);
    },
    [openTab],
  );

  const saveConfig = useCallback(
    async (path: string, content: string) => {
      await tauriApi.writeConfigFile(path, content);
      markSaved();
      await refresh();
    },
    [markSaved, refresh],
  );

  return { openConfig, saveConfig };
}
