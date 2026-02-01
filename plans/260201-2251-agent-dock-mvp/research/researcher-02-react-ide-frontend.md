# React IDE Frontend Patterns - Agent Dock

Research findings for IDE-like config manager with Monaco, shadcn/ui, Zustand, dynamic forms.

## 1. Monaco Editor in React

**Package**: `@monaco-editor/react` (380k+ weekly downloads)

**Lazy Loading** (CRITICAL - Monaco is 2.1MB, ~80% of bundle):

```tsx
import { Suspense, lazy } from 'react';
const MonacoEditor = lazy(() => import('@monaco-editor/react'));

<Suspense fallback={<EditorSkeleton />}>
  <MonacoEditor />
</Suspense>
```

Vite/Webpack auto-detect dynamic imports, shared deps (React) stay in main bundle. File cached after first load.

**Custom Language Support** (YAML frontmatter):

```tsx
import { Editor } from '@monaco-editor/react';
import { useMonaco } from '@monaco-editor/react';

function ConfigEditor() {
  const monaco = useMonaco();

  useEffect(() => {
    if (!monaco) return;

    // Register custom language
    monaco.languages.register({ id: 'yaml-frontmatter' });

    // Define tokenizer for YAML with frontmatter
    monaco.languages.setMonarchTokensProvider('yaml-frontmatter', {
      tokenizer: {
        root: [
          [/^---$/, 'delimiter.frontmatter'],
          [/^[a-zA-Z_]+:/, 'key'],
          // ... add YAML rules
        ]
      }
    });
  }, [monaco]);

  return <Editor language="yaml-frontmatter" />;
}
```

**Schema Validation Integration**:

```tsx
// Set diagnostics for schema validation
monaco.languages.yaml.yamlDefaults.setDiagnosticsOptions({
  validate: true,
  schemas: [{
    uri: 'http://myserver/skill-schema.json',
    fileMatch: ['*.skill.yaml'],
    schema: yourZodSchemaAsJSON
  }]
});
```

**Theming** (match shadcn/ui):

```tsx
monaco.editor.defineTheme('agent-dock', {
  base: 'vs-dark', // or 'vs' for light
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#020817', // slate-950 from shadcn
    'editor.foreground': '#e2e8f0', // slate-200
    // Extract from CSS vars: hsl(var(--background))
  }
});

<Editor theme="agent-dock" />
```

## 2. shadcn/ui for IDE Layouts

**Core Components**: ResizablePanelGroup (built on react-resizable-panels), Sidebar, Command (cmdk), Tabs, Sheet

**3-Panel IDE Layout** (Sidebar + Editor + Inspector):

```tsx
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';

<ResizablePanelGroup direction="horizontal">
  {/* Sidebar - config tree */}
  <ResizablePanel defaultSize={20} minSize={15}>
    <ConfigTree />
  </ResizablePanel>

  <ResizableHandle withHandle />

  {/* Main editor area */}
  <ResizablePanel defaultSize={60}>
    <Tabs>
      <TabsList>
        <TabsTrigger>skill.yaml</TabsTrigger>
        <TabsTrigger>agent.yaml</TabsTrigger>
      </TabsList>
      <TabsContent>
        <Suspense fallback={<Skeleton />}>
          <MonacoEditor />
        </Suspense>
      </TabsContent>
    </Tabs>
  </ResizablePanel>

  <ResizableHandle withHandle />

  {/* Inspector - form fields */}
  <ResizablePanel defaultSize={20} minSize={15}>
    <SchemaForm />
  </ResizablePanel>
</ResizablePanelGroup>
```

**Command Palette** (Cmd+K quick actions):

```tsx
import { Command, CommandDialog, CommandInput, CommandList, CommandItem } from '@/components/ui/command';

const [open, setOpen] = useState(false);

useEffect(() => {
  const down = (e: KeyboardEvent) => {
    if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      setOpen(true);
    }
  };
  document.addEventListener('keydown', down);
  return () => document.removeEventListener('keydown', down);
}, []);

<CommandDialog open={open} onOpenChange={setOpen}>
  <CommandInput placeholder="Search configs..." />
  <CommandList>
    <CommandItem onSelect={() => createNewSkill()}>
      New Skill
    </CommandItem>
    <CommandItem onSelect={() => showDiff()}>
      Compare Global vs Local
    </CommandItem>
  </CommandList>
</CommandDialog>
```

## 3. Zustand Store Patterns

**For 100+ config registry**: Use slices + selective subscriptions to avoid re-renders

```tsx
import { create } from 'zustand';
import { devtools, subscribeWithSelector } from 'zustand/middleware';

interface ConfigStore {
  configs: Map<string, Config>; // 100+ items
  activeConfigId: string | null;
  editorState: { content: string; isDirty: boolean };

  actions: {
    loadConfigs: () => Promise<void>;
    setActiveConfig: (id: string) => void;
    updateEditorContent: (content: string) => void;
  };
}

export const useConfigStore = create<ConfigStore>()(
  devtools(
    subscribeWithSelector((set, get) => ({
      configs: new Map(),
      activeConfigId: null,
      editorState: { content: '', isDirty: false },

      actions: {
        loadConfigs: async () => {
          const configs = await fetchConfigs();
          set({ configs: new Map(configs.map(c => [c.id, c])) });
        },

        setActiveConfig: (id) => {
          const config = get().configs.get(id);
          set({
            activeConfigId: id,
            editorState: { content: config?.content || '', isDirty: false }
          });
        },

        updateEditorContent: (content) => {
          set(state => ({
            editorState: { ...state.editorState, content, isDirty: true }
          }));
        }
      }
    }))
  )
);

// Selective subscription (only re-render when activeConfigId changes)
const activeId = useConfigStore(state => state.activeConfigId);
```

**Undo/Redo Middleware**:

Two options based on scale:
- **zundo** (<700B): Simple snapshot-based, good for moderate history
- **zustand-travel**: JSON Patch delta storage, 10x faster for large state (>10KB), long histories

```tsx
import { temporal } from 'zundo';

export const useConfigStore = create<ConfigStore>()(
  temporal(
    (set) => ({
      editorState: { content: '', isDirty: false },
      updateEditorContent: (content) => set({ editorState: { content, isDirty: true } })
    }),
    {
      limit: 50, // max 50 history states
      partialize: (state) => ({ editorState: state.editorState }), // only track editor
      handleSet: (handleSet) =>
        debounce((state) => handleSet(state), 300) // debounce typing
    }
  )
);

// Usage
const { undo, redo } = useConfigStore.temporal.getState();
```

## 4. Form Generation from Schema

**Pattern**: YAML frontmatter schema → Zod schema → react-hook-form fields

```tsx
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

// Parse YAML frontmatter schema
interface FieldSchema {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array';
  required?: boolean;
  validation?: { min?: number; max?: number; pattern?: string };
}

// Generate Zod schema dynamically
function generateZodSchema(fields: FieldSchema[]) {
  const shape: Record<string, z.ZodTypeAny> = {};

  fields.forEach(field => {
    let schema: z.ZodTypeAny;

    switch (field.type) {
      case 'string':
        schema = z.string();
        if (field.validation?.min) schema = schema.min(field.validation.min);
        if (field.validation?.pattern) schema = schema.regex(new RegExp(field.validation.pattern));
        break;
      case 'number':
        schema = z.number();
        if (field.validation?.min) schema = schema.min(field.validation.min);
        break;
      case 'boolean':
        schema = z.boolean();
        break;
      case 'array':
        schema = z.array(z.string());
        break;
    }

    if (!field.required) schema = schema.optional();
    shape[field.name] = schema;
  });

  return z.object(shape);
}

// Dynamic form component
function DynamicConfigForm({ configType }: { configType: 'skill' | 'command' | 'agent' }) {
  const schema = useMemo(() => {
    const fields = getFieldsForConfigType(configType); // from YAML frontmatter
    return generateZodSchema(fields);
  }, [configType]);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: useConfigStore(s => s.editorState.parsedData)
  });

  return (
    <Form {...form}>
      {fields.map(field => (
        <FormField
          key={field.name}
          control={form.control}
          name={field.name}
          render={({ field }) => (
            <FormItem>
              <FormLabel>{field.name}</FormLabel>
              <FormControl>
                {renderFieldByType(field.type, field)}
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ))}
    </Form>
  );
}
```

## 5. Monaco DiffEditor

**API**: Exported from @monaco-editor/react alongside Editor

```tsx
import { DiffEditor } from '@monaco-editor/react';

function ConfigDiffView() {
  const diffEditorRef = useRef<any>(null);

  const globalConfig = useConfigStore(s => s.getGlobalConfig());
  const localConfig = useConfigStore(s => s.getLocalConfig());

  function handleMount(editor: any) {
    diffEditorRef.current = editor;

    // Access individual editors
    const originalEditor = editor.getOriginalEditor();
    const modifiedEditor = editor.getModifiedEditor();

    // Navigate to next diff
    editor.getModifiedEditor().trigger('keyboard', 'editor.action.diffReview.next');
  }

  return (
    <DiffEditor
      original={globalConfig.content}
      modified={localConfig.content}
      language="yaml"
      theme="agent-dock"
      onMount={handleMount}
      options={{
        readOnly: true,
        renderSideBySide: true, // inline: false
        enableSplitViewResizing: true,
        diffWordWrap: 'on'
      }}
    />
  );
}
```

**Integration Pattern** (toggling between edit/diff modes):

```tsx
const [viewMode, setViewMode] = useState<'edit' | 'diff'>('edit');

{viewMode === 'edit' ? (
  <Suspense fallback={<Skeleton />}>
    <MonacoEditor />
  </Suspense>
) : (
  <Suspense fallback={<Skeleton />}>
    <DiffEditor original={global} modified={local} />
  </Suspense>
)}
```

---

## Sources

- [@monaco-editor/react npm](https://www.npmjs.com/package/@monaco-editor/react)
- [Code-Splitting React](https://legacy.reactjs.org/docs/code-splitting.html)
- [shadcn/ui Resizable](https://ui.shadcn.com/docs/components/resizable)
- [shadcn/ui Sidebar](https://ui.shadcn.com/docs/components/sidebar)
- [zundo GitHub](https://github.com/charkour/zundo)
- [zustand-travel GitHub](https://github.com/mutativejs/zustand-travel)
- [React Hook Form with Zod 2026](https://dev.to/marufrahmanlive/react-hook-form-with-zod-complete-guide-for-2026-1em1)
- [Creating Dynamic Forms React Zod](https://dev.to/franciscolunadev82/creating-dynamic-forms-with-react-typescript-react-hook-form-and-zod-3d8)
- [Monaco DiffEditor Medium](https://medium.com/@letscodefuture/creating-a-json-or-code-diff-viewer-with-react-and-monaco-editor-48e2dc0ef562)
- [Monaco React Docs](https://monaco-react.surenatoyan.com/)

## Unresolved Questions

None - all 5 topics covered with practical patterns for Agent Dock MVP.
