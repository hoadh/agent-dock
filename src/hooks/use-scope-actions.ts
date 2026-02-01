import { useCallback } from "react";
import { tauriApi } from "@/lib/tauri";
import { useRegistryStore } from "@/stores/registry-store";
import { useEditorStore } from "@/stores/editor-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { ConfigItem } from "@/lib/types";

export function useScopeActions() {
  const refresh = useRegistryStore((s) => s.refresh);
  const items = useRegistryStore((s) => s.items);
  const globalPath = useRegistryStore((s) => s.globalPath);
  const localPath = useRegistryStore((s) => s.localPath);

  /** Find the counterpart item (global<->local) by matching name + type */
  const findCounterpart = useCallback(
    (item: ConfigItem): ConfigItem | null => {
      const targetScope = item.scope === "global" ? "local" : "global";
      return (
        items.find(
          (i) =>
            i.component_type === item.component_type &&
            i.relative_path === item.relative_path &&
            i.scope === targetScope,
        ) ?? null
      );
    },
    [items],
  );

  /** Copy global config to local scope (override locally) */
  const overrideLocally = useCallback(
    async (item: ConfigItem) => {
      if (item.scope !== "global" || !localPath) return;

      const content = await tauriApi.readConfigContent(item.file_path);
      const localFilePath = `${localPath}/${item.relative_path}`;

      // Ensure parent directory exists via a write
      await tauriApi.writeConfigFile(localFilePath, content);
      await refresh();
    },
    [localPath, refresh],
  );

  /** Delete local override, reverting to global */
  const resetToGlobal = useCallback(
    async (item: ConfigItem) => {
      if (item.scope !== "local") return;

      await tauriApi.deleteConfigFile(item.file_path);

      // Close tab if open
      const { tabs, closeTab } = useEditorStore.getState();
      const tab = tabs.find((t) => t.config_id === item.id);
      if (tab) closeTab(tab.id);

      // Deselect if selected
      const { selectedItemId, setSelectedItem } = useSidebarStore.getState();
      if (selectedItemId === item.id) setSelectedItem(null);

      await refresh();
    },
    [refresh],
  );

  /** Open file in VS Code */
  const openInVSCode = useCallback(async (item: ConfigItem) => {
    const { open } = await import("@tauri-apps/plugin-shell");
    await open(`vscode://file${item.file_path}`);
  }, []);

  /** Copy file path to clipboard */
  const copyPath = useCallback(async (item: ConfigItem) => {
    await navigator.clipboard.writeText(item.file_path);
  }, []);

  /** Delete config file with confirmation */
  const deleteConfig = useCallback(
    async (item: ConfigItem) => {
      await tauriApi.deleteConfigFile(item.file_path);

      // Close tab if open
      const { tabs, closeTab } = useEditorStore.getState();
      const tab = tabs.find((t) => t.config_id === item.id);
      if (tab) closeTab(tab.id);

      // Deselect
      const { selectedItemId, setSelectedItem } = useSidebarStore.getState();
      if (selectedItemId === item.id) setSelectedItem(null);

      await refresh();
    },
    [refresh],
  );

  return {
    findCounterpart,
    overrideLocally,
    resetToGlobal,
    openInVSCode,
    copyPath,
    deleteConfig,
    globalPath,
    localPath,
  };
}
