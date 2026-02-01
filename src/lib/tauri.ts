import { invoke } from "@tauri-apps/api/core";
import type { Registry, ConfigItem, ComponentType } from "./types";

export const tauriApi = {
  getRegistry: () => invoke<Registry>("get_registry"),
  scanLocalDirectory: (path: string) =>
    invoke<Registry>("scan_local_directory", { path }),
  rescanRegistry: () => invoke<Registry>("rescan_registry"),
  getConfigItem: (id: string) =>
    invoke<ConfigItem | null>("get_config_item", { id }),
  readConfigContent: (path: string) =>
    invoke<string>("read_config_content", { path }),
  writeConfigFile: (path: string, content: string) =>
    invoke<void>("write_config_file", { path, content }),
  searchRegistry: (query: string) =>
    invoke<ConfigItem[]>("search_registry", { query }),
  getItemsByType: (componentType: ComponentType) =>
    invoke<ConfigItem[]>("get_items_by_type", { componentType }),
  deleteConfigFile: (path: string) =>
    invoke<void>("delete_config_file", { path }),
};
