import { create } from "zustand";
import { devtools, subscribeWithSelector } from "zustand/middleware";
import type { ConfigItem, ComponentType, Scope } from "@/lib/types";
import { tauriApi } from "@/lib/tauri";

interface RegistryState {
  items: ConfigItem[];
  globalPath: string;
  localPath: string | null;
  lastScan: number;
  isLoading: boolean;
  error: string | null;
}

interface RegistryActions {
  loadRegistry: () => Promise<void>;
  scanLocal: (projectPath: string) => Promise<void>;
  search: (query: string) => Promise<ConfigItem[]>;
  getByType: (type: ComponentType) => ConfigItem[];
  getByScope: (scope: Scope) => ConfigItem[];
  getById: (id: string) => ConfigItem | undefined;
  getCounts: () => Record<string, number>;
  refresh: () => Promise<void>;
}

export const useRegistryStore = create<RegistryState & RegistryActions>()(
  devtools(
    subscribeWithSelector((set, get) => ({
      items: [],
      globalPath: "",
      localPath: null,
      lastScan: 0,
      isLoading: false,
      error: null,

      loadRegistry: async () => {
        set({ isLoading: true, error: null });
        try {
          const registry = await tauriApi.getRegistry();
          set({
            items: registry.items,
            globalPath: registry.global_path,
            localPath: registry.local_path,
            lastScan: registry.last_scan,
            isLoading: false,
          });
        } catch (e) {
          set({ error: String(e), isLoading: false });
        }
      },

      scanLocal: async (projectPath) => {
        try {
          const registry = await tauriApi.scanLocalDirectory(projectPath);
          set({
            items: registry.items,
            globalPath: registry.global_path,
            localPath: registry.local_path,
            lastScan: registry.last_scan,
          });
        } catch (e) {
          set({ error: String(e) });
        }
      },

      search: (query) => tauriApi.searchRegistry(query),

      getByType: (type) => get().items.filter((i) => i.component_type === type),
      getByScope: (scope) => get().items.filter((i) => i.scope === scope),
      getById: (id) => get().items.find((i) => i.id === id),

      getCounts: () => {
        const counts: Record<string, number> = {};
        for (const item of get().items) {
          counts[item.component_type] = (counts[item.component_type] || 0) + 1;
        }
        return counts;
      },

      refresh: async () => {
        try {
          const registry = await tauriApi.rescanRegistry();
          set({
            items: registry.items,
            globalPath: registry.global_path,
            localPath: registry.local_path,
            lastScan: registry.last_scan,
          });
        } catch (e) {
          set({ error: String(e) });
        }
      },
    })),
    { name: "registry" },
  ),
);
