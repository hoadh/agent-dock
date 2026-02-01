import { useEffect } from "react";
import { useEditorStore } from "@/stores/editor-store";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { tauriApi } from "@/lib/tauri";
import { EditorTabBar } from "./editor-tab-bar";
import { EditorToolbar } from "./editor-toolbar";
import { MonacoWrapper } from "./monaco-wrapper";
import { FormEditor } from "./form-editor";
import { DiffView } from "./diff-view";
import { Dashboard } from "@/components/dashboard/dashboard";

export function EditorArea() {
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const mode = useEditorStore((s) => s.mode);

  // Cmd+S keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        const { isDirty, content } = useEditorStore.getState();
        const selectedId = useSidebarStore.getState().selectedItemId;
        const item = selectedId
          ? useRegistryStore.getState().getById(selectedId)
          : null;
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

  if (tabs.length === 0 || !activeTabId) {
    return <Dashboard />;
  }

  return (
    <div className="h-full flex flex-col">
      <EditorTabBar />
      <EditorToolbar />
      <div className="flex-1 overflow-hidden">
        {mode === "raw" && <MonacoWrapper />}
        {mode === "form" && <FormEditor />}
        {mode === "diff" && <DiffView />}
      </div>
    </div>
  );
}
