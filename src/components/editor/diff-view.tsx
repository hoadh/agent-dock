import { lazy, Suspense, useEffect, useState, useCallback } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useEditorStore } from "@/stores/editor-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useRegistryStore } from "@/stores/registry-store";
import { tauriApi } from "@/lib/tauri";

const MonacoDiffEditor = lazy(() =>
  import("@monaco-editor/react").then((m) => ({ default: m.DiffEditor })),
);

export function DiffView() {
  const content = useEditorStore((s) => s.content);
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const items = useRegistryStore((s) => s.items);
  const getById = useRegistryStore((s) => s.getById);

  const [counterpartContent, setCounterpartContent] = useState<string | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [labels, setLabels] = useState<{
    original: string;
    modified: string;
  }>({ original: "Global", modified: "Local" });

  const loadCounterpart = useCallback(async () => {
    if (!selectedItemId) return;
    const item = getById(selectedItemId);
    if (!item) return;

    const targetScope = item.scope === "global" ? "local" : "global";
    const counterpart = items.find(
      (i) =>
        i.component_type === item.component_type &&
        i.relative_path === item.relative_path &&
        i.scope === targetScope,
    );

    if (counterpart) {
      setLoading(true);
      try {
        const cpContent = await tauriApi.readConfigContent(
          counterpart.file_path,
        );
        setCounterpartContent(cpContent);

        if (item.scope === "global") {
          setLabels({ original: "Global (current)", modified: "Local" });
        } else {
          setLabels({ original: "Global", modified: "Local (current)" });
        }
      } catch {
        setCounterpartContent(null);
      } finally {
        setLoading(false);
      }
    } else {
      setCounterpartContent(null);
      setLabels({
        original: item.scope === "global" ? "Global (current)" : "Global",
        modified: item.scope === "local" ? "Local (current)" : "Local",
      });
    }
  }, [selectedItemId, getById, items]);

  useEffect(() => {
    loadCounterpart();
  }, [loadCounterpart]);

  if (loading) {
    return <Skeleton className="h-full w-full" />;
  }

  if (counterpartContent === null) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center text-muted-foreground">
          <p className="text-sm">No counterpart found</p>
          <p className="text-xs mt-1">
            This config only exists in one scope. Use "Override locally" to
            create a local copy.
          </p>
        </div>
      </div>
    );
  }

  const item = selectedItemId ? getById(selectedItemId) : null;
  const isGlobal = item?.scope === "global";

  return (
    <Suspense fallback={<Skeleton className="h-full w-full" />}>
      <MonacoDiffEditor
        height="100%"
        original={isGlobal ? content : counterpartContent}
        modified={isGlobal ? counterpartContent : content}
        originalLanguage="markdown"
        modifiedLanguage="markdown"
        theme="vs-dark"
        options={{
          readOnly: true,
          minimap: { enabled: false },
          fontSize: 13,
          wordWrap: "on",
          scrollBeyondLastLine: false,
          renderSideBySide: true,
          padding: { top: 12 },
        }}
      />
      <div className="flex justify-between px-3 py-1 border-t text-[10px] text-muted-foreground">
        <span>{labels.original}</span>
        <span>{labels.modified}</span>
      </div>
    </Suspense>
  );
}
