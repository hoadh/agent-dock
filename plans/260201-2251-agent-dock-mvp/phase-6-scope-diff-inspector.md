# Phase 6: Scope Diff & Inspector

## Context Links
- [Plan Overview](plan.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)
- [Phase 5: Config Editor](phase-5-config-editor.md)

## Overview
Add scope diff view using Monaco DiffEditor to compare global vs local configs side-by-side. Build inspector panel showing metadata, dependencies, references, and quick actions. Add override/reset actions for scope management.

## Key Insights
- `DiffEditor` from `@monaco-editor/react` for side-by-side comparison
- Read-only diff view; edits happen in the regular editor
- Inspector panel is the right pane of the 3-panel layout
- Quick actions: open in VS Code (`code <path>`), copy path, delete file, duplicate
- Override = copy global file to local `.claude/` directory
- Reset = delete local file (falls back to global)

## Requirements
- Diff mode toggle in editor toolbar (alongside Raw/Form)
- Monaco DiffEditor showing global (left) vs local (right)
- Diff only available when both global and local versions exist
- Inspector shows: file metadata, frontmatter fields, dependencies, references
- Quick actions: Open in VS Code, Copy Path, Delete, Override Locally, Reset to Global
- Inspector updates when different item selected in sidebar

## Architecture

### Diff Flow
```
User clicks "Diff" tab in editor toolbar
  -> EditorArea checks if both global + local versions exist
  -> If yes: load both contents, render DiffEditor
  -> If only one scope: show message "No counterpart to diff against"
```

### Inspector Layout
```
<InspectorPanel>
  <InspectorHeader>       # File name + scope badge
  <Separator />
  <MetadataSection>       # Path, size, modified, created
  <Separator />
  <FrontmatterSection>    # Key-value pairs from frontmatter
  <Separator />
  <DependenciesSection>   # Listed deps
  <Separator />
  <ReferencesSection>     # Files that reference this config
  <Separator />
  <QuickActions>          # Buttons: Open in VS Code, Copy, Delete, Override, Reset
</InspectorPanel>
```

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `src/components/editor/diff-view.tsx` | create | Monaco DiffEditor wrapper |
| `src/components/editor/editor-toolbar.tsx` | modify | Add Diff mode toggle |
| `src/components/editor/editor-area.tsx` | modify | Render diff view |
| `src/components/inspector/inspector-panel.tsx` | create | Inspector container |
| `src/components/inspector/metadata-section.tsx` | create | File metadata display |
| `src/components/inspector/frontmatter-section.tsx` | create | Frontmatter key-values |
| `src/components/inspector/dependencies-section.tsx` | create | Dependencies list |
| `src/components/inspector/references-section.tsx` | create | Referencing files list |
| `src/components/inspector/quick-actions.tsx` | create | Action buttons |
| `src/hooks/use-scope-actions.ts` | create | Override/reset logic |
| `src/components/layout/app-shell.tsx` | modify | Insert InspectorPanel |

## Implementation Steps

### 1. Create diff view

```tsx
// src/components/editor/diff-view.tsx
import { lazy, Suspense, useCallback, useMemo } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";

const DiffEditor = lazy(() =>
  import("@monaco-editor/react").then((m) => ({ default: m.DiffEditor }))
);

export function DiffView() {
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const items = useRegistryStore((s) => s.items);

  // Find global and local versions of selected item
  const { globalContent, localContent, hasCounterpart } = useMemo(() => {
    if (!selectedItemId) return { globalContent: "", localContent: "", hasCounterpart: false };

    const selected = items.find((i) => i.id === selectedItemId);
    if (!selected) return { globalContent: "", localContent: "", hasCounterpart: false };

    // Find counterpart in other scope
    const counterpart = items.find(
      (i) =>
        i.name === selected.name &&
        i.component_type === selected.component_type &&
        i.scope !== selected.scope
    );

    if (!counterpart) return { globalContent: "", localContent: "", hasCounterpart: false };

    const global = selected.scope === "global" ? selected : counterpart;
    const local = selected.scope === "local" ? selected : counterpart;

    return {
      globalContent: global.content,
      localContent: local.content,
      hasCounterpart: true,
    };
  }, [selectedItemId, items]);

  if (!hasCounterpart) {
    return (
      <div className="h-full flex items-center justify-center">
        <p className="text-sm text-muted-foreground">
          No counterpart to diff against. This config exists in only one scope.
        </p>
      </div>
    );
  }

  return (
    <Suspense fallback={<Skeleton className="h-full w-full" />}>
      <DiffEditor
        original={globalContent}
        modified={localContent}
        language="yaml"
        theme="agent-dock-dark"
        options={{
          readOnly: true,
          renderSideBySide: true,
          enableSplitViewResizing: true,
          minimap: { enabled: false },
          fontSize: 13,
          scrollBeyondLastLine: false,
          automaticLayout: true,
          originalEditable: false,
        }}
      />
    </Suspense>
  );
}
```

### 2. Update editor toolbar to include Diff mode

```tsx
// In editor-toolbar.tsx, update the Tabs:
<Tabs value={mode} onValueChange={(v) => setMode(v as EditorMode)}>
  <TabsList className="h-7">
    <TabsTrigger value="raw" className="text-xs px-3">Raw</TabsTrigger>
    <TabsTrigger value="form" className="text-xs px-3">Form</TabsTrigger>
    <TabsTrigger value="diff" className="text-xs px-3">Diff</TabsTrigger>
  </TabsList>
</Tabs>
```

### 3. Update editor area to render diff

```tsx
// In editor-area.tsx, update the content section:
<div className="flex-1 overflow-hidden">
  {mode === "raw" && <MonacoWrapper />}
  {mode === "form" && <FormEditor />}
  {mode === "diff" && <DiffView />}
</div>
```

### 4. Create scope action hooks

```typescript
// src/hooks/use-scope-actions.ts
import { tauriApi } from "@/lib/tauri";
import { useRegistryStore } from "@/stores/registry-store";
import type { ConfigItem } from "@/lib/types";
import { invoke } from "@tauri-apps/api/core";

export function useScopeActions() {
  const refresh = useRegistryStore((s) => s.refresh);
  const localPath = useRegistryStore((s) => s.localPath);

  const overrideLocally = async (item: ConfigItem) => {
    if (!localPath || item.scope !== "global") return;

    // Construct local path: localPath + relative_path
    const targetPath = `${localPath}/${item.relative_path}`;

    // Ensure parent directory exists
    // Copy content to local
    await tauriApi.writeConfigFile(targetPath, item.content);
    await refresh();
  };

  const resetToGlobal = async (item: ConfigItem) => {
    if (item.scope !== "local") return;

    // Delete local file
    await invoke("delete_config_file", { path: item.file_path });
    await refresh();
  };

  const openInVSCode = async (filePath: string) => {
    await invoke("plugin:shell|execute", {
      program: "code",
      args: [filePath],
    });
  };

  const copyPath = async (filePath: string) => {
    await navigator.clipboard.writeText(filePath);
  };

  const deleteConfig = async (item: ConfigItem) => {
    if (!window.confirm(`Delete ${item.name}? This cannot be undone.`)) return;
    await invoke("delete_config_file", { path: item.file_path });
    await refresh();
  };

  return { overrideLocally, resetToGlobal, openInVSCode, copyPath, deleteConfig };
}
```

Note: Add `delete_config_file` command to Rust backend:
```rust
#[tauri::command]
pub fn delete_config_file(state: State<AppState>, path: String) -> Result<(), String> {
    crate::config::backup::create_backup(&path)?;
    std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.rescan();
    Ok(())
}
```

### 5. Create inspector panel

```tsx
// src/components/inspector/inspector-panel.tsx
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { MetadataSection } from "./metadata-section";
import { FrontmatterSection } from "./frontmatter-section";
import { DependenciesSection } from "./dependencies-section";
import { QuickActions } from "./quick-actions";

export function InspectorPanel() {
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const getById = useRegistryStore((s) => s.getById);

  const item = selectedItemId ? getById(selectedItemId) : null;

  if (!item) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <p className="text-xs text-muted-foreground text-center">
          Select a config to inspect
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-3 space-y-3">
        {/* Header */}
        <div>
          <h3 className="text-sm font-medium truncate">{item.name}</h3>
          <div className="flex gap-1.5 mt-1">
            <Badge variant="outline" className="text-[10px]">
              {item.component_type}
            </Badge>
            <Badge
              variant={item.scope === "global" ? "secondary" : "default"}
              className="text-[10px]"
            >
              {item.scope}
            </Badge>
            {!item.is_valid && (
              <Badge variant="destructive" className="text-[10px]">invalid</Badge>
            )}
          </div>
        </div>

        <Separator />
        <MetadataSection item={item} />
        <Separator />
        <FrontmatterSection item={item} />

        {item.metadata.dependencies.length > 0 && (
          <>
            <Separator />
            <DependenciesSection dependencies={item.metadata.dependencies} />
          </>
        )}

        <Separator />
        <QuickActions item={item} />
      </div>
    </ScrollArea>
  );
}
```

### 6. Create metadata section

```tsx
// src/components/inspector/metadata-section.tsx
import type { ConfigItem } from "@/lib/types";

export function MetadataSection({ item }: { item: ConfigItem }) {
  const modified = new Date(item.metadata.modified_at * 1000).toLocaleDateString();
  const fileSize = formatBytes(item.metadata.file_size);

  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium text-muted-foreground">Metadata</h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted-foreground">Path</dt>
        <dd className="truncate font-mono text-[10px]" title={item.file_path}>
          {item.relative_path}
        </dd>
        <dt className="text-muted-foreground">Size</dt>
        <dd>{fileSize}</dd>
        <dt className="text-muted-foreground">Modified</dt>
        <dd>{modified}</dd>
      </dl>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
```

### 7. Create frontmatter section

```tsx
// src/components/inspector/frontmatter-section.tsx
import type { ConfigItem } from "@/lib/types";

export function FrontmatterSection({ item }: { item: ConfigItem }) {
  const fm = item.metadata.frontmatter;
  if (!fm || Object.keys(fm).length === 0) return null;

  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium text-muted-foreground">Properties</h4>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {Object.entries(fm).map(([key, value]) => (
          <Fragment key={key}>
            <dt className="text-muted-foreground">{key}</dt>
            <dd className="truncate">{formatValue(value)}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}

function formatValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
```

Add `import { Fragment } from "react"` at top.

### 8. Create dependencies section

```tsx
// src/components/inspector/dependencies-section.tsx
import { Badge } from "@/components/ui/badge";

export function DependenciesSection({ dependencies }: { dependencies: string[] }) {
  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium text-muted-foreground">Dependencies</h4>
      <div className="flex flex-wrap gap-1">
        {dependencies.map((dep) => (
          <Badge key={dep} variant="outline" className="text-[10px]">
            {dep}
          </Badge>
        ))}
      </div>
    </div>
  );
}
```

### 9. Create quick actions

```tsx
// src/components/inspector/quick-actions.tsx
import { Button } from "@/components/ui/button";
import { ExternalLink, Copy, Trash2, ArrowDownToLine, RotateCcw } from "lucide-react";
import { useScopeActions } from "@/hooks/use-scope-actions";
import { useRegistryStore } from "@/stores/registry-store";
import type { ConfigItem } from "@/lib/types";

export function QuickActions({ item }: { item: ConfigItem }) {
  const { openInVSCode, copyPath, deleteConfig, overrideLocally, resetToGlobal } = useScopeActions();
  const localPath = useRegistryStore((s) => s.localPath);

  return (
    <div className="space-y-1.5">
      <h4 className="text-xs font-medium text-muted-foreground">Actions</h4>
      <div className="space-y-1">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-xs h-7 gap-2"
          onClick={() => openInVSCode(item.file_path)}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open in VS Code
        </Button>

        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-xs h-7 gap-2"
          onClick={() => copyPath(item.file_path)}
        >
          <Copy className="h-3.5 w-3.5" />
          Copy Path
        </Button>

        {item.scope === "global" && localPath && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-xs h-7 gap-2"
            onClick={() => overrideLocally(item)}
          >
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Override Locally
          </Button>
        )}

        {item.scope === "local" && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-xs h-7 gap-2"
            onClick={() => resetToGlobal(item)}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to Global
          </Button>
        )}

        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-xs h-7 gap-2 text-destructive hover:text-destructive"
          onClick={() => deleteConfig(item)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete
        </Button>
      </div>
    </div>
  );
}
```

### 10. Add delete_config_file Rust command

```rust
// Add to src-tauri/src/commands.rs:
#[tauri::command]
pub fn delete_config_file(state: State<AppState>, path: String) -> Result<(), String> {
    crate::config::backup::create_backup(&path)?;
    std::fs::remove_file(&path).map_err(|e| e.to_string())?;
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.rescan();
    Ok(())
}
```

Register in `lib.rs` invoke_handler.

### 11. Wire inspector into app-shell

```tsx
import { InspectorPanel } from "@/components/inspector/inspector-panel";

// In the right ResizablePanel:
<ResizablePanel defaultSize={inspectorWidth} minSize={15} maxSize={35} onResize={setInspectorWidth}>
  <InspectorPanel />
</ResizablePanel>
```

## Todo List
- [ ] Create `DiffView` with lazy-loaded Monaco DiffEditor
- [ ] Add "Diff" mode to editor toolbar
- [ ] Update editor area to render diff view
- [ ] Create `use-scope-actions` hook (override, reset, open VS Code, copy, delete)
- [ ] Add `delete_config_file` Rust command
- [ ] Create `InspectorPanel` container
- [ ] Create `MetadataSection` component
- [ ] Create `FrontmatterSection` component
- [ ] Create `DependenciesSection` component
- [ ] Create `QuickActions` component
- [ ] Wire inspector into app-shell right panel
- [ ] Test: diff mode shows side-by-side when both scopes exist
- [ ] Test: diff mode shows message when only one scope
- [ ] Test: override locally copies file
- [ ] Test: reset to global deletes local file
- [ ] Test: open in VS Code works
- [ ] Test: delete creates backup then removes file

## Success Criteria
- Diff mode shows global (left) vs local (right) side-by-side
- Diff highlights additions, deletions, modifications
- Inspector shows metadata for selected config
- Frontmatter properties displayed as key-value pairs
- Dependencies listed as badges
- "Override Locally" copies global config to project `.claude/`
- "Reset to Global" deletes local override (with backup)
- "Open in VS Code" launches editor
- "Copy Path" copies to clipboard
- "Delete" creates backup before removing

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| DiffEditor + Editor both loaded = 4MB+ | Medium | Medium | Both lazy loaded; only active one mounted |
| Matching global/local counterparts incorrectly | Medium | High | Match on name + component_type, not just name |
| VS Code not installed | Medium | Low | Catch error, show toast "VS Code not found" |
| Delete without recovery | Low | High | Always backup before delete. Show undo toast. |
| Override creates nested directories | Medium | Medium | Use Rust to ensure parent dirs exist before write |

## Security Considerations
- Delete always creates backup first
- Override only writes to project `.claude/` directory (validated)
- No arbitrary path execution for "Open in VS Code" (only registered paths)
- Clipboard write is permissions-safe in Tauri

## Next Steps
After this phase: Phase 7 (Dashboard & Polish) adds the dashboard view, command palette, and final theming.

## Unresolved Questions
1. **References section**: How to detect which files reference a given config? Full-text search on all files for the config name? Performance concern for v1.0.
2. **Ensure parent directories**: When overriding locally, need to create intermediate dirs (e.g., `project/.claude/skills/`). Add `create_dir_all` Rust command.
3. **Shell execute permissions**: Need `shell:allow-execute` in capabilities for VS Code launch. Confirm security implications.
