import { create } from "zustand";
import { persist } from "zustand/middleware";

interface PreferencesState {
  theme: "dark" | "light";
  sidebarWidth: number;
  inspectorWidth: number;
  lastProjectPath: string | null;
  recentFiles: string[];
}

interface PreferencesActions {
  setTheme: (theme: "dark" | "light") => void;
  setSidebarWidth: (width: number) => void;
  setInspectorWidth: (width: number) => void;
  setLastProject: (path: string) => void;
  addRecentFile: (path: string) => void;
}

export const usePreferencesStore = create<PreferencesState & PreferencesActions>()(
  persist(
    (set, get) => ({
      theme: "dark",
      sidebarWidth: 20,
      inspectorWidth: 20,
      lastProjectPath: null,
      recentFiles: [],

      setTheme: (theme) => {
        document.documentElement.classList.toggle("dark", theme === "dark");
        set({ theme });
      },
      setSidebarWidth: (width) => set({ sidebarWidth: width }),
      setInspectorWidth: (width) => set({ inspectorWidth: width }),
      setLastProject: (path) => set({ lastProjectPath: path }),
      addRecentFile: (path) => {
        const recent = [path, ...get().recentFiles.filter((f) => f !== path)].slice(
          0,
          20,
        );
        set({ recentFiles: recent });
      },
    }),
    { name: "agent-dock-preferences" },
  ),
);
