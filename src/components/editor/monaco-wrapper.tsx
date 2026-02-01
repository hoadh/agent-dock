import { lazy, Suspense, useRef, useCallback } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useEditorStore } from "@/stores/editor-store";

const MonacoEditor = lazy(() =>
  import("@monaco-editor/react").then((m) => ({ default: m.default })),
);

function detectLanguage(filename: string): string {
  if (filename.endsWith(".json")) return "json";
  if (filename.endsWith(".yaml") || filename.endsWith(".yml")) return "yaml";
  if (filename.endsWith(".md")) return "markdown";
  if (filename.endsWith(".cjs") || filename.endsWith(".js")) return "javascript";
  return "plaintext";
}

export function MonacoWrapper() {
  const editorRef = useRef<unknown>(null);
  const content = useEditorStore((s) => s.content);
  const updateContent = useEditorStore((s) => s.updateContent);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const tabs = useEditorStore((s) => s.tabs);
  const activeTab = tabs.find((t) => t.id === activeTabId);

  const handleMount = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (editor: any, monaco: any) => {
      editorRef.current = editor;

      monaco.editor.defineTheme("agent-dock-dark", {
        base: "vs-dark",
        inherit: true,
        rules: [],
        colors: {
          "editor.background": "#020817",
          "editor.foreground": "#e2e8f0",
          "editorLineNumber.foreground": "#475569",
          "editor.selectionBackground": "#1e293b",
          "editor.lineHighlightBackground": "#0f172a",
        },
      });
      monaco.editor.setTheme("agent-dock-dark");
      editor.focus();
    },
    [],
  );

  const handleChange = useCallback(
    (value: string | undefined) => {
      if (value !== undefined) {
        updateContent(value);
      }
    },
    [updateContent],
  );

  return (
    <Suspense fallback={<Skeleton className="h-full w-full" />}>
      <MonacoEditor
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
