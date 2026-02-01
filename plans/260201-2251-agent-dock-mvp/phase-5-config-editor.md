# Phase 5: Config Editor

## Context Links
- [Plan Overview](plan.md)
- [Research: React/IDE](research/researcher-02-react-ide-frontend.md)
- [Phase 3: State & Layout](phase-3-state-layout.md)

## Overview
Build the dual-mode config editor: Monaco Editor for raw editing and a dynamic form editor for visual editing. Toggle between modes with bidirectional sync. Schema validation on both sides. Save with backup. Unsaved changes warning. Tab management for multiple open files.

## Key Insights
- Monaco is 2.1MB - lazy load via `React.lazy()` + `Suspense`
- `@monaco-editor/react` provides `Editor` component with `onMount` for imperative access
- Custom Monaco theme matches shadcn slate colors
- Form editor uses `react-hook-form` + `zod` with dynamic schema generation from frontmatter
- Bidirectional sync: Monaco `onChange` -> parse -> update form, form `onChange` -> serialize -> update Monaco
- Use debounce (300ms) on Monaco changes to avoid constant parsing
- Tab bar with dirty indicators (dot before filename)

## Requirements
- Monaco Editor with syntax highlighting (YAML, JSON, Markdown, JS)
- Custom dark theme matching app design
- Form Editor with dynamic fields generated from config type
- Toggle between raw/form modes
- Changes in one mode reflect in the other
- Schema validation with inline error markers
- Tab bar for multiple open files
- Dirty state indicator on tabs
- Save (Cmd+S) with backup creation
- Unsaved changes warning on tab close / app close
- Undo/redo via zundo (already wired in Phase 3)

## Architecture

### Component Tree
```
<EditorArea>
  <EditorTabBar>
    <EditorTab />         # Per open file
    <EditorTab />
  </EditorTabBar>
  <EditorToolbar>
    <ModeToggle />        # Raw | Form toggle
    <SaveButton />
  </EditorToolbar>
  <EditorContent>
    {mode === "raw" && <MonacoWrapper />}
    {mode === "form" && <FormEditor />}
  </EditorContent>
</EditorArea>
```

### Sync Flow
```
User edits Monaco -> onChangeDebounced(300ms) -> parseContent() -> updateFormValues()
User edits Form   -> onFieldChange()          -> serializeContent() -> updateMonacoValue()
```

## Related Code Files

| File | Action | Purpose |
|------|--------|---------|
| `src/components/editor/editor-area.tsx` | create | Main editor container |
| `src/components/editor/editor-tab-bar.tsx` | create | Tab bar with dirty indicators |
| `src/components/editor/editor-toolbar.tsx` | create | Mode toggle + save button |
| `src/components/editor/monaco-wrapper.tsx` | create | Lazy-loaded Monaco Editor |
| `src/components/editor/form-editor.tsx` | create | Dynamic form editor |
| `src/components/editor/form-fields.tsx` | create | Field renderers by type |
| `src/lib/schemas/config-schemas.ts` | create | Zod schemas per config type |
| `src/lib/parsers/frontmatter.ts` | create | Client-side frontmatter parse/serialize |
| `src/components/layout/app-shell.tsx` | modify | Insert EditorArea |

## Implementation Steps

### 1. Create client-side frontmatter parser

```typescript
// src/lib/parsers/frontmatter.ts

export interface ParsedConfig {
  frontmatter: Record<string, unknown>;
  body: string;
  raw: string;
}

export function parseFrontmatter(content: string): ParsedConfig {
  const match = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { frontmatter: {}, body: content, raw: content };
  }

  try {
    // Simple YAML key-value parser for frontmatter
    // For complex cases, use a YAML library
    const frontmatter: Record<string, unknown> = {};
    const lines = match[1].split("\n");
    for (const line of lines) {
      const colonIdx = line.indexOf(":");
      if (colonIdx > 0) {
        const key = line.slice(0, colonIdx).trim();
        let value: unknown = line.slice(colonIdx + 1).trim();
        // Basic type coercion
        if (value === "true") value = true;
        else if (value === "false") value = false;
        else if (!isNaN(Number(value)) && value !== "") value = Number(value);
        frontmatter[key] = value;
      }
    }
    return { frontmatter, body: match[2], raw: content };
  } catch {
    return { frontmatter: {}, body: content, raw: content };
  }
}

export function serializeFrontmatter(frontmatter: Record<string, unknown>, body: string): string {
  const yamlLines = Object.entries(frontmatter)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => {
      if (Array.isArray(v)) return `${k}:\n${v.map((i) => `  - ${i}`).join("\n")}`;
      return `${k}: ${v}`;
    });

  return `---\n${yamlLines.join("\n")}\n---\n${body}`;
}
```

Note: For v1.0, use a proper YAML library (`yaml` npm package) for robust parsing. The above is simplified pseudocode.

Install: `npm install yaml`

### 2. Create config type schemas

```typescript
// src/lib/schemas/config-schemas.ts
import { z } from "zod";
import type { ComponentType } from "@/lib/types";

export const skillSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  version: z.string().optional(),
  dependencies: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
});

export const commandSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  arguments: z.array(z.string()).optional(),
});

export const agentSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  model: z.string().optional(),
  tools: z.array(z.string()).optional(),
});

export const hookSchema = z.object({
  event: z.string().min(1),
  matcher: z.string().optional(),
  timeout: z.number().optional(),
  command: z.string().optional(),
});

// Fallback for unknown types
export const genericSchema = z.record(z.unknown());

export function getSchemaForType(type: ComponentType): z.ZodObject<any> {
  switch (type) {
    case "skill": return skillSchema;
    case "command": return commandSchema;
    case "agent": return agentSchema;
    case "hook": return hookSchema;
    default: return genericSchema as any;
  }
}

// Field metadata for form rendering
export interface FieldMeta {
  name: string;
  type: "string" | "number" | "boolean" | "array" | "text";
  label: string;
  required: boolean;
  placeholder?: string;
}

export function getFieldsForType(type: ComponentType): FieldMeta[] {
  switch (type) {
    case "skill":
      return [
        { name: "name", type: "string", label: "Name", required: true },
        { name: "description", type: "text", label: "Description", required: false },
        { name: "version", type: "string", label: "Version", required: false, placeholder: "1.0.0" },
        { name: "dependencies", type: "array", label: "Dependencies", required: false },
        { name: "tags", type: "array", label: "Tags", required: false },
      ];
    case "command":
      return [
        { name: "name", type: "string", label: "Name", required: true },
        { name: "description", type: "text", label: "Description", required: false },
        { name: "arguments", type: "array", label: "Arguments", required: false },
      ];
    case "agent":
      return [
        { name: "name", type: "string", label: "Name", required: true },
        { name: "description", type: "text", label: "Description", required: false },
        { name: "model", type: "string", label: "Model", required: false },
        { name: "tools", type: "array", label: "Tools", required: false },
      ];
    default:
      return [];
  }
}
```

### 3. Create Monaco wrapper (lazy loaded)

```tsx
// src/components/editor/monaco-wrapper.tsx
import { lazy, Suspense, useRef, useCallback, useEffect } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useEditorStore } from "@/stores/editor-store";
import type { editor } from "monaco-editor";

const Editor = lazy(() => import("@monaco-editor/react").then((m) => ({ default: m.Editor })));

function detectLanguage(filename: string): string {
  if (filename.endsWith(".json")) return "json";
  if (filename.endsWith(".yaml") || filename.endsWith(".yml")) return "yaml";
  if (filename.endsWith(".md")) return "markdown";
  if (filename.endsWith(".cjs") || filename.endsWith(".js")) return "javascript";
  return "plaintext";
}

export function MonacoWrapper() {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const content = useEditorStore((s) => s.content);
  const updateContent = useEditorStore((s) => s.updateContent);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const tabs = useEditorStore((s) => s.tabs);
  const activeTab = tabs.find((t) => t.id === activeTabId);

  const handleMount = useCallback((editor: editor.IStandaloneCodeEditor, monaco: any) => {
    editorRef.current = editor;

    // Define custom theme
    monaco.editor.defineTheme("agent-dock-dark", {
      base: "vs-dark",
      inherit: true,
      rules: [],
      colors: {
        "editor.background": "#020817",      // slate-950
        "editor.foreground": "#e2e8f0",      // slate-200
        "editorLineNumber.foreground": "#475569", // slate-600
        "editor.selectionBackground": "#1e293b",  // slate-800
        "editor.lineHighlightBackground": "#0f172a", // slate-900
      },
    });
    monaco.editor.setTheme("agent-dock-dark");

    // Focus editor
    editor.focus();
  }, []);

  const handleChange = useCallback(
    (value: string | undefined) => {
      if (value !== undefined) {
        updateContent(value);
      }
    },
    [updateContent]
  );

  return (
    <Suspense fallback={<Skeleton className="h-full w-full" />}>
      <Editor
        height="100%"
        language={activeTab ? detectLanguage(activeTab.name) : "plaintext"}
        value={content}
        onChange={handleChange}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          lineNumbers: "on",
          wordWrap: "on",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          padding: { top: 12 },
          tabSize: 2,
        }}
      />
    </Suspense>
  );
}
```

### 4. Create form editor with dynamic fields

```tsx
// src/components/editor/form-editor.tsx
import { useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@/components/ui/form";
import { useEditorStore } from "@/stores/editor-store";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { getSchemaForType, getFieldsForType } from "@/lib/schemas/config-schemas";
import { parseFrontmatter, serializeFrontmatter } from "@/lib/parsers/frontmatter";
import { FormFieldRenderer } from "./form-fields";

export function FormEditor() {
  const content = useEditorStore((s) => s.content);
  const updateContent = useEditorStore((s) => s.updateContent);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const getById = useRegistryStore((s) => s.getById);

  const configItem = selectedItemId ? getById(selectedItemId) : null;
  const componentType = configItem?.component_type || "skill";

  const schema = useMemo(() => getSchemaForType(componentType), [componentType]);
  const fields = useMemo(() => getFieldsForType(componentType), [componentType]);

  const parsed = useMemo(() => parseFrontmatter(content), [content]);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: parsed.frontmatter,
  });

  // Reset form when content changes externally (e.g. switching tabs)
  useEffect(() => {
    form.reset(parsed.frontmatter);
  }, [activeTabId]);

  // Sync form changes back to content
  const handleFieldChange = () => {
    const values = form.getValues();
    const newContent = serializeFrontmatter(values, parsed.body);
    updateContent(newContent);
  };

  if (fields.length === 0) {
    return (
      <div className="p-4 text-sm text-muted-foreground">
        No form schema available for this config type. Use raw editor.
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-4">
        <Form {...form}>
          <form onChange={handleFieldChange} className="space-y-4">
            {fields.map((fieldMeta) => (
              <FormField
                key={fieldMeta.name}
                control={form.control}
                name={fieldMeta.name}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs">
                      {fieldMeta.label}
                      {fieldMeta.required && <span className="text-destructive ml-1">*</span>}
                    </FormLabel>
                    <FormControl>
                      <FormFieldRenderer meta={fieldMeta} field={field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ))}
          </form>
        </Form>

        {/* Markdown body editor */}
        <div className="mt-6">
          <label className="text-xs font-medium">Body (Markdown)</label>
          <textarea
            className="w-full mt-1 min-h-[200px] rounded-md border bg-background p-3 text-sm font-mono resize-y"
            value={parsed.body}
            onChange={(e) => {
              const newContent = serializeFrontmatter(form.getValues(), e.target.value);
              updateContent(newContent);
            }}
          />
        </div>
      </div>
    </ScrollArea>
  );
}
```

### 5. Create field renderers

```tsx
// src/components/editor/form-fields.tsx
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { X } from "lucide-react";
import { useState } from "react";
import type { FieldMeta } from "@/lib/schemas/config-schemas";
import type { ControllerRenderProps } from "react-hook-form";

interface FormFieldRendererProps {
  meta: FieldMeta;
  field: ControllerRenderProps;
}

export function FormFieldRenderer({ meta, field }: FormFieldRendererProps) {
  switch (meta.type) {
    case "string":
      return (
        <Input
          {...field}
          value={field.value ?? ""}
          placeholder={meta.placeholder}
          className="h-8 text-sm"
        />
      );

    case "number":
      return (
        <Input
          {...field}
          type="number"
          value={field.value ?? ""}
          onChange={(e) => field.onChange(Number(e.target.value))}
          className="h-8 text-sm"
        />
      );

    case "boolean":
      return (
        <input
          type="checkbox"
          checked={!!field.value}
          onChange={(e) => field.onChange(e.target.checked)}
          className="h-4 w-4"
        />
      );

    case "text":
      return (
        <Textarea
          {...field}
          value={field.value ?? ""}
          className="text-sm min-h-[80px]"
        />
      );

    case "array":
      return <ArrayField field={field} placeholder={meta.placeholder} />;

    default:
      return <Input {...field} value={String(field.value ?? "")} className="h-8 text-sm" />;
  }
}

function ArrayField({ field, placeholder }: { field: ControllerRenderProps; placeholder?: string }) {
  const [inputValue, setInputValue] = useState("");
  const items: string[] = Array.isArray(field.value) ? field.value : [];

  const addItem = () => {
    if (inputValue.trim()) {
      field.onChange([...items, inputValue.trim()]);
      setInputValue("");
    }
  };

  const removeItem = (index: number) => {
    field.onChange(items.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addItem())}
          placeholder={placeholder || "Add item..."}
          className="h-8 text-sm"
        />
      </div>
      <div className="flex flex-wrap gap-1">
        {items.map((item, i) => (
          <Badge key={i} variant="secondary" className="gap-1 text-xs">
            {item}
            <button onClick={() => removeItem(i)}>
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
    </div>
  );
}
```

### 6. Create tab bar

```tsx
// src/components/editor/editor-tab-bar.tsx
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor-store";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

export function EditorTabBar() {
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const { setActiveTab, closeTab } = useEditorStore();

  if (tabs.length === 0) return null;

  return (
    <ScrollArea className="w-full border-b">
      <div className="flex">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 text-xs border-r min-w-0 shrink-0",
              tab.id === activeTabId
                ? "bg-background text-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted"
            )}
          >
            {tab.is_dirty && (
              <span className="h-2 w-2 rounded-full bg-yellow-500 shrink-0" />
            )}
            <span className="truncate max-w-[120px]">{tab.name}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.id);
              }}
              className="hover:bg-accent rounded p-0.5"
            >
              <X className="h-3 w-3" />
            </button>
          </button>
        ))}
      </div>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}
```

### 7. Create editor toolbar

```tsx
// src/components/editor/editor-toolbar.tsx
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Save } from "lucide-react";
import { useEditorStore } from "@/stores/editor-store";
import { useConfig } from "@/hooks/use-config";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { EditorMode } from "@/lib/types";

export function EditorToolbar() {
  const { mode, setMode, isDirty, content, activeTabId } = useEditorStore();
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const getById = useRegistryStore((s) => s.getById);
  const { saveConfig } = useConfig();

  const handleSave = async () => {
    const item = selectedItemId ? getById(selectedItemId) : null;
    if (item && isDirty) {
      await saveConfig(item.file_path, content);
    }
  };

  return (
    <div className="flex items-center justify-between px-2 py-1 border-b">
      <Tabs value={mode} onValueChange={(v) => setMode(v as EditorMode)}>
        <TabsList className="h-7">
          <TabsTrigger value="raw" className="text-xs px-3">Raw</TabsTrigger>
          <TabsTrigger value="form" className="text-xs px-3">Form</TabsTrigger>
        </TabsList>
      </Tabs>
      <Button
        size="sm"
        variant="ghost"
        onClick={handleSave}
        disabled={!isDirty}
        className="h-7 text-xs gap-1"
      >
        <Save className="h-3.5 w-3.5" />
        Save
      </Button>
    </div>
  );
}
```

### 8. Compose editor area

```tsx
// src/components/editor/editor-area.tsx
import { useEditorStore } from "@/stores/editor-store";
import { EditorTabBar } from "./editor-tab-bar";
import { EditorToolbar } from "./editor-toolbar";
import { MonacoWrapper } from "./monaco-wrapper";
import { FormEditor } from "./form-editor";

export function EditorArea() {
  const { tabs, activeTabId, mode } = useEditorStore();

  if (tabs.length === 0 || !activeTabId) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center text-muted-foreground">
          <p className="text-sm">No file open</p>
          <p className="text-xs mt-1">Select a config from the sidebar</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <EditorTabBar />
      <EditorToolbar />
      <div className="flex-1 overflow-hidden">
        {mode === "raw" ? <MonacoWrapper /> : <FormEditor />}
      </div>
    </div>
  );
}
```

### 9. Add Cmd+S keyboard shortcut

Add to `editor-area.tsx` or `App.tsx`:
```tsx
useEffect(() => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "s") {
      e.preventDefault();
      // Trigger save
      const { isDirty, content } = useEditorStore.getState();
      const selectedId = useSidebarStore.getState().selectedItemId;
      const item = selectedId ? useRegistryStore.getState().getById(selectedId) : null;
      if (item && isDirty) {
        tauriApi.writeConfigFile(item.file_path, content).then(() => {
          useEditorStore.getState().markSaved();
          useRegistryStore.getState().refresh();
        });
      }
    }
  };
  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, []);
```

### 10. Add unsaved changes warning

In `editor-tab-bar.tsx` closeTab handler:
```tsx
const handleCloseTab = (tabId: string) => {
  const tab = tabs.find((t) => t.id === tabId);
  if (tab?.is_dirty) {
    // Use browser confirm for simplicity; upgrade to dialog later
    if (!window.confirm("You have unsaved changes. Close anyway?")) return;
  }
  closeTab(tabId);
};
```

### 11. Update app-shell

Replace editor placeholder in `app-shell.tsx`:
```tsx
import { EditorArea } from "@/components/editor/editor-area";

// In the middle ResizablePanel:
<ResizablePanel defaultSize={100 - sidebarWidth - inspectorWidth}>
  <EditorArea />
</ResizablePanel>
```

## Todo List
- [ ] Install `yaml` npm package for robust YAML parsing
- [ ] Create `lib/parsers/frontmatter.ts` with parse/serialize
- [ ] Create `lib/schemas/config-schemas.ts` with zod schemas
- [ ] Create `MonacoWrapper` with lazy loading + custom theme
- [ ] Create `FormEditor` with dynamic fields from schema
- [ ] Create `FormFieldRenderer` with string/number/boolean/array/text types
- [ ] Create `EditorTabBar` with dirty indicators
- [ ] Create `EditorToolbar` with mode toggle + save
- [ ] Compose `EditorArea` container
- [ ] Add shadcn `form` component (`npx shadcn add form`)
- [ ] Add shadcn `textarea` component
- [ ] Wire Cmd+S keyboard shortcut
- [ ] Add unsaved changes warning on tab close
- [ ] Insert EditorArea into app-shell
- [ ] Test: open file from sidebar, edit in Monaco
- [ ] Test: toggle to form mode, see fields populated
- [ ] Test: edit form field, toggle back to raw, see changes
- [ ] Test: save writes to disk via IPC

## Success Criteria
- Monaco loads lazily (visible loading skeleton first)
- Custom dark theme applies to Monaco
- Syntax highlighting works for YAML, JSON, MD, JS
- Form editor shows typed fields for skills, commands, agents
- Switching raw -> form preserves content
- Switching form -> raw preserves content
- Dirty indicator appears on tab when content modified
- Cmd+S saves file with backup
- Multiple tabs can be open simultaneously
- Undo/redo works (Cmd+Z / Cmd+Shift+Z)

## Risk Assessment
| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Monaco lazy load flash/delay | Medium | Low | Show skeleton, cache after first load |
| Bidirectional sync data loss | Medium | High | Always use raw content as source of truth. Form parses from raw. |
| YAML frontmatter parse edge cases | High | Medium | Use `yaml` npm lib, not manual parser. Catch errors gracefully. |
| Form schema mismatch with actual data | High | Medium | Show raw editor as fallback when form can't render |
| Monaco memory usage with many tabs | Medium | Medium | Only mount active tab's Monaco, destroy others |

## Security Considerations
- Don't render raw HTML from config content
- Validate content via zod before saving
- Backup before every write operation
- Warn if file contains potential secrets (regex check for API keys, tokens)

## Next Steps
After this phase: Phase 6 adds diff view mode and inspector panel.

## Unresolved Questions
1. **Monaco instance per tab vs shared**: Mounting/unmounting Monaco is slow (~200ms). Should we keep hidden instances? Memory trade-off.
2. **YAML library choice**: `yaml` (npm) vs `js-yaml`? The `yaml` package supports YAML 1.2 and preserves comments. Recommend `yaml`.
3. **Form schema discovery**: For v1.0, hardcode schemas per known type. Dynamic schema from frontmatter meta fields is v1.5.
