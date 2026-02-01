# Phase 3: Frontend State & Layout

## Context Links
- [Plan Overview](plan.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)
- [Phase 1: Scaffolding](phase-1-scaffolding.md)

## Overview
Set up Zustand stores for app state (registry, editor, preferences). Build the 3-panel IDE layout using shadcn ResizablePanelGroup. Create Tauri IPC hooks. Configure theme (dark mode default).

## Key Insights
- Zustand `subscribeWithSelector` prevents unnecessary re-renders with 100+ config items
- `zundo` middleware adds undo/redo for editor state (~700B)
- ResizablePanelGroup from shadcn handles resize persistence
- Separate actions from state in Zustand for better TypeScript ergonomics
- IPC hooks wrap `invoke()` calls with loading/error states

## Requirements
- 3 Zustand stores: registry, editor, preferences
- IDE 3-panel layout: sidebar (20%) | editor (60%) | inspector (20%)
- Custom hooks: `useRegistry`, `useFileWatcher`, `useConfig`
- Dark theme by default, light theme toggle
- Undo/redo for editor content changes
- Layout persists panel sizes across sessions

## Architecture

### Store Design

```
stores/
├── registry-store.ts     # Config items from Rust scanner
├── editor-store.ts       # Active file, content, dirty state, mode
└── preferences-store.ts  # Theme, layout sizes, last project
```

### Layout Component Tree

```
<App>
  <Titlebar />
  <AppShell>
    <ResizablePanelGroup direction="horizontal">
      <ResizablePanel>        <!-- Sidebar -->
        <SidebarContent />    <!-- Phase 4 -->
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel>        <!-- Editor -->
        <EditorTabs />        <!-- Phase 5 -->
        <EditorContent />
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel>        <!-- Inspector -->
        <InspectorContent />  <!-- Phase 6 -->
      </ResizablePanel>
    </ResizablePanelGroup>
    <StatusBar />
  </AppShell>
</App>
```

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `src/stores/registry-store.ts` | create | Config registry state |
| `src/stores/editor-store.ts` | create | Editor state with undo |
| `src/stores/preferences-store.ts` | create | User preferences |
| `src/hooks/use-registry.ts` | create | Registry IPC hook |
| `src/hooks/use-file-watcher.ts` | create | File watcher listener |
| `src/hooks/use-config.ts` | create | Read/write config hook |
| `src/components/layout/app-shell.tsx` | modify | 3-panel layout |
| `src/components/layout/status-bar.tsx` | create | Bottom status bar |
| `src/lib/types/index.ts` | modify | TypeScript types matching Rust |
| `src/lib/tauri.ts` | create | Typed invoke wrappers |
| `src/App.tsx` | modify | Wire stores + layout |

## Implementation Steps

### 1. Define TypeScript types matching Rust structs

```typescript
// src/lib/types/index.ts

export type ComponentType =
  | "skill"
  | "command"
  | "agent"
  | "hook"
  | "workflow"
  | "output_style"
  | "plugin"
  | "mcp_server";

export type Scope = "global" | "local";

export interface ConfigMetadata {
  frontmatter: Record<string, unknown> | null;
  description: string | null;
  version: string | null;
  dependencies: string[];
  file_size: number;
  modified_at: number;
  created_at: number;
}

export interface ConfigItem {
  id: string;
  name: string;
  component_type: ComponentType;
  scope: Scope;
  file_path: string;
  relative_path: string;
  content: string;
  metadata: ConfigMetadata;
  is_valid: boolean;
  validation_errors: string[];
}

export interface Registry {
  items: ConfigItem[];
  global_path: string;
  local_path: string | null;
  last_scan: number;
}

export type EditorMode = "raw" | "form" | "diff";

export interface EditorTab {
  id: string;
  config_id: string;
  name: string;
  is_dirty: boolean;
}
```

### 2. Create typed Tauri invoke wrappers

```typescript
// src/lib/tauri.ts
import { invoke } from "@tauri-apps/api/core";
import type { Registry, ConfigItem } from "./types";

export const tauriApi = {
  getRegistry: () => invoke<Registry>("get_registry"),
  scanDirectory: (path: string) => invoke<void>("scan_directory", { path }),
  getConfigItem: (id: string) => invoke<ConfigItem | null>("get_config_item", { id }),
  readConfigFile: (path: string) => invoke<string>("read_config_file", { path }),
  writeConfigFile: (path: string, content: string) =>
    invoke<void>("write_config_file", { path, content }),
  searchRegistry: (query: string) => invoke<ConfigItem[]>("search_registry", { query }),
};
```

### 3. Create registry store

```typescript
// src/stores/registry-store.ts
import { create } from "zustand";
import { devtools, subscribeWithSelector } from "zustand/middleware";
import type { ConfigItem, ComponentType, Scope, Registry } from "@/lib/types";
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
  getCounts: () => Record<ComponentType, number>;
  refresh: () => Promise<void>;
}

export const useRegistryStore = create<RegistryState & RegistryActions>()(
  devtools(
    subscribeWithSelector((set, get) => ({
      // State
      items: [],
      globalPath: "",
      localPath: null,
      lastScan: 0,
      isLoading: false,
      error: null,

      // Actions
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
        await tauriApi.scanDirectory(projectPath);
        await get().loadRegistry();
      },

      search: (query) => tauriApi.searchRegistry(query),

      getByType: (type) => get().items.filter((i) => i.component_type === type),
      getByScope: (scope) => get().items.filter((i) => i.scope === scope),
      getById: (id) => get().items.find((i) => i.id === id),

      getCounts: () => {
        const counts = {} as Record<ComponentType, number>;
        for (const item of get().items) {
          counts[item.component_type] = (counts[item.component_type] || 0) + 1;
        }
        return counts;
      },

      refresh: async () => get().loadRegistry(),
    })),
    { name: "registry" }
  )
);
```

### 4. Create editor store with undo/redo

```typescript
// src/stores/editor-store.ts
import { create } from "zustand";
import { devtools, subscribeWithSelector } from "zustand/middleware";
import { temporal } from "zundo";
import type { EditorMode, EditorTab } from "@/lib/types";

interface EditorState {
  tabs: EditorTab[];
  activeTabId: string | null;
  content: string;
  originalContent: string;
  mode: EditorMode;
  isDirty: boolean;
}

interface EditorActions {
  openTab: (configId: string, name: string, content: string) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateContent: (content: string) => void;
  setMode: (mode: EditorMode) => void;
  markSaved: () => void;
}

export const useEditorStore = create<EditorState & EditorActions>()(
  devtools(
    temporal(
      subscribeWithSelector((set, get) => ({
        tabs: [],
        activeTabId: null,
        content: "",
        originalContent: "",
        mode: "raw",
        isDirty: false,

        openTab: (configId, name, content) => {
          const tabId = configId;
          const existing = get().tabs.find((t) => t.id === tabId);
          if (existing) {
            set({ activeTabId: tabId, content, originalContent: content, isDirty: false });
          } else {
            set({
              tabs: [...get().tabs, { id: tabId, config_id: configId, name, is_dirty: false }],
              activeTabId: tabId,
              content,
              originalContent: content,
              isDirty: false,
            });
          }
        },

        closeTab: (tabId) => {
          const tabs = get().tabs.filter((t) => t.id !== tabId);
          const activeTabId = get().activeTabId === tabId
            ? tabs[tabs.length - 1]?.id || null
            : get().activeTabId;
          set({ tabs, activeTabId });
        },

        setActiveTab: (tabId) => set({ activeTabId: tabId }),

        updateContent: (content) => {
          set({
            content,
            isDirty: content !== get().originalContent,
          });
          // Update tab dirty state
          const tabs = get().tabs.map((t) =>
            t.id === get().activeTabId ? { ...t, is_dirty: content !== get().originalContent } : t
          );
          set({ tabs });
        },

        setMode: (mode) => set({ mode }),

        markSaved: () => {
          set({ isDirty: false, originalContent: get().content });
          const tabs = get().tabs.map((t) =>
            t.id === get().activeTabId ? { ...t, is_dirty: false } : t
          );
          set({ tabs });
        },
      })),
      {
        limit: 50,
        partialize: (state) => ({ content: state.content }),
      }
    ),
    { name: "editor" }
  )
);
```

### 5. Create preferences store

```typescript
// src/stores/preferences-store.ts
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
        const recent = [path, ...get().recentFiles.filter((f) => f !== path)].slice(0, 20);
        set({ recentFiles: recent });
      },
    }),
    { name: "agent-dock-preferences" }
  )
);
```

### 6. Create IPC hooks

```typescript
// src/hooks/use-registry.ts
import { useEffect } from "react";
import { useRegistryStore } from "@/stores/registry-store";

export function useRegistry() {
  const { loadRegistry, isLoading, error, items } = useRegistryStore();

  useEffect(() => {
    loadRegistry();
  }, [loadRegistry]);

  return { items, isLoading, error };
}
```

```typescript
// src/hooks/use-file-watcher.ts
import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { useRegistryStore } from "@/stores/registry-store";

export function useFileWatcher() {
  const refresh = useRegistryStore((s) => s.refresh);

  useEffect(() => {
    const unlisten = listen<string[]>("config-files-changed", () => {
      refresh();
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [refresh]);
}
```

```typescript
// src/hooks/use-config.ts
import { useCallback } from "react";
import { tauriApi } from "@/lib/tauri";
import { useEditorStore } from "@/stores/editor-store";
import { useRegistryStore } from "@/stores/registry-store";

export function useConfig() {
  const { openTab, markSaved } = useEditorStore();
  const refresh = useRegistryStore((s) => s.refresh);

  const openConfig = useCallback(async (configId: string) => {
    const item = useRegistryStore.getState().getById(configId);
    if (!item) return;
    const content = await tauriApi.readConfigFile(item.file_path);
    openTab(configId, item.name, content);
  }, [openTab]);

  const saveConfig = useCallback(async (path: string, content: string) => {
    await tauriApi.writeConfigFile(path, content);
    markSaved();
    await refresh();
  }, [markSaved, refresh]);

  return { openConfig, saveConfig };
}
```

### 7. Build 3-panel app shell

```tsx
// src/components/layout/app-shell.tsx
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import { usePreferencesStore } from "@/stores/preferences-store";

export function AppShell() {
  const { sidebarWidth, inspectorWidth, setSidebarWidth, setInspectorWidth } =
    usePreferencesStore();

  return (
    <div className="flex-1 overflow-hidden">
      <ResizablePanelGroup direction="horizontal" className="h-full">
        <ResizablePanel
          defaultSize={sidebarWidth}
          minSize={15}
          maxSize={35}
          onResize={setSidebarWidth}
        >
          <div className="h-full bg-muted/30 p-2">
            {/* Phase 4: Sidebar */}
            <p className="text-xs text-muted-foreground">Sidebar</p>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel defaultSize={100 - sidebarWidth - inspectorWidth}>
          <div className="h-full flex flex-col">
            {/* Phase 5: Editor */}
            <p className="text-xs text-muted-foreground p-4">Editor</p>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel
          defaultSize={inspectorWidth}
          minSize={15}
          maxSize={35}
          onResize={setInspectorWidth}
        >
          <div className="h-full bg-muted/30 p-2">
            {/* Phase 6: Inspector */}
            <p className="text-xs text-muted-foreground">Inspector</p>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
```

### 8. Create status bar

```tsx
// src/components/layout/status-bar.tsx
import { useRegistryStore } from "@/stores/registry-store";
import { useEditorStore } from "@/stores/editor-store";

export function StatusBar() {
  const itemCount = useRegistryStore((s) => s.items.length);
  const localPath = useRegistryStore((s) => s.localPath);
  const isDirty = useEditorStore((s) => s.isDirty);
  const mode = useEditorStore((s) => s.mode);

  return (
    <div className="h-6 flex items-center justify-between px-3 bg-primary text-primary-foreground text-xs border-t">
      <div className="flex items-center gap-3">
        <span>{itemCount} configs</span>
        {localPath && <span>Project: {localPath}</span>}
      </div>
      <div className="flex items-center gap-3">
        <span>{mode.toUpperCase()}</span>
        {isDirty && <span className="text-yellow-300">Modified</span>}
      </div>
    </div>
  );
}
```

### 9. Wire App.tsx

```tsx
// src/App.tsx
import { useEffect } from "react";
import { Titlebar } from "./components/layout/titlebar";
import { AppShell } from "./components/layout/app-shell";
import { StatusBar } from "./components/layout/status-bar";
import { useRegistry } from "./hooks/use-registry";
import { useFileWatcher } from "./hooks/use-file-watcher";
import { usePreferencesStore } from "./stores/preferences-store";

function App() {
  const { isLoading, error } = useRegistry();
  useFileWatcher();

  const theme = usePreferencesStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      <Titlebar />
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-muted-foreground">Scanning configs...</p>
        </div>
      ) : error ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-destructive">Error: {error}</p>
        </div>
      ) : (
        <AppShell />
      )}
      <StatusBar />
    </div>
  );
}

export default App;
```

## Todo List
- [ ] Define TypeScript types matching Rust structs in `types/index.ts`
- [ ] Create typed Tauri invoke wrappers in `lib/tauri.ts`
- [ ] Implement registry store with all query methods
- [ ] Implement editor store with zundo undo/redo
- [ ] Implement preferences store with persist middleware
- [ ] Create `useRegistry` hook
- [ ] Create `useFileWatcher` hook
- [ ] Create `useConfig` hook
- [ ] Add shadcn `resizable` component (`npx shadcn add resizable`)
- [ ] Build `AppShell` with 3-panel layout
- [ ] Create `StatusBar` component
- [ ] Wire stores + hooks in `App.tsx`
- [ ] Apply dark class to document on load
- [ ] Test: registry loads on app start
- [ ] Test: panel resize persists

## Success Criteria
- App shows 3-panel layout with resizable dividers
- Registry store populates from Rust backend on startup
- File watcher triggers store refresh on external changes
- Panel sizes persist across app restart (localStorage)
- Dark theme applies by default
- Status bar shows config count and dirty state
- Undo/redo works for editor content (Cmd+Z / Cmd+Shift+Z)

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Zustand + temporal middleware typing issues | Medium | Low | Follow zundo docs exactly, test in isolation |
| ResizablePanel SSR issues | Low | Low | Not SSR, Tauri is client-only |
| Large registry causing slow initial render | Low | Medium | Use subscribeWithSelector, render counts lazily |
| localStorage quota for preferences | Low | Low | Only stores small config, not content |

## Security Considerations
- Preferences store in localStorage contains no sensitive data (only UI state)
- IPC wrappers don't construct file paths from user input directly
- No raw HTML rendering from config content

## Next Steps
After this phase: Phase 4 (Sidebar) fills the left panel. Phase 5 (Editor) fills the center panel.

## Unresolved Questions
1. **Panel size persistence**: Should we use `onResize` callback or a separate `onLayout` event for saving sizes?
2. **Editor tab limit**: Should we cap open tabs? 10-20 seems reasonable to avoid memory issues with Monaco instances.
