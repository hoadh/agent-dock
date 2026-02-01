import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Save } from "lucide-react";
import { useEditorStore } from "@/stores/editor-store";
import { useConfig } from "@/hooks/use-config";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { EditorMode } from "@/lib/types";

export function EditorToolbar() {
  const mode = useEditorStore((s) => s.mode);
  const setMode = useEditorStore((s) => s.setMode);
  const isDirty = useEditorStore((s) => s.isDirty);
  const content = useEditorStore((s) => s.content);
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
    <div className="flex items-center justify-between px-2 py-1 border-b shrink-0">
      <Tabs value={mode} onValueChange={(v) => setMode(v as EditorMode)}>
        <TabsList className="h-7">
          <TabsTrigger value="raw" className="text-xs px-3">
            Raw
          </TabsTrigger>
          <TabsTrigger value="form" className="text-xs px-3">
            Form
          </TabsTrigger>
          <TabsTrigger value="diff" className="text-xs px-3">
            Diff
          </TabsTrigger>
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
