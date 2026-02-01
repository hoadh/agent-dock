import { open } from "@tauri-apps/plugin-dialog";
import { Button } from "@/components/ui/button";
import { FolderOpen } from "lucide-react";
import { useRegistryStore } from "@/stores/registry-store";
import { usePreferencesStore } from "@/stores/preferences-store";

export function ProjectSelector() {
  const scanLocal = useRegistryStore((s) => s.scanLocal);
  const localPath = useRegistryStore((s) => s.localPath);
  const setLastProject = usePreferencesStore((s) => s.setLastProject);

  const selectProject = async () => {
    const selected = await open({ directory: true, multiple: false });
    if (selected) {
      await scanLocal(selected as string);
      setLastProject(selected as string);
    }
  };

  return (
    <Button
      variant="ghost"
      size="sm"
      className="w-full justify-start text-xs gap-2 h-7"
      onClick={selectProject}
    >
      <FolderOpen className="h-3.5 w-3.5" />
      <span className="truncate">
        {localPath ? localPath.split("/").pop() : "Select Project"}
      </span>
    </Button>
  );
}
