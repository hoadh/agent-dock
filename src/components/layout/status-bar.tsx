import { useRegistryStore } from "@/stores/registry-store";
import { useEditorStore } from "@/stores/editor-store";

export function StatusBar() {
  const itemCount = useRegistryStore((s) => s.items.length);
  const localPath = useRegistryStore((s) => s.localPath);
  const isDirty = useEditorStore((s) => s.isDirty);
  const mode = useEditorStore((s) => s.mode);

  return (
    <div className="h-6 flex items-center justify-between px-3 bg-primary text-primary-foreground text-xs border-t shrink-0">
      <div className="flex items-center gap-3">
        <span>{itemCount} configs</span>
        {localPath && (
          <span className="truncate max-w-[200px]">Project: {localPath}</span>
        )}
      </div>
      <div className="flex items-center gap-3">
        <span>{mode.toUpperCase()}</span>
        {isDirty && <span className="text-yellow-300">Modified</span>}
      </div>
    </div>
  );
}
