import { useCallback } from "react";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import { usePreferencesStore } from "@/stores/preferences-store";

export function AppShell() {
  const sidebarWidth = usePreferencesStore((s) => s.sidebarWidth);
  const inspectorWidth = usePreferencesStore((s) => s.inspectorWidth);
  const setSidebarWidth = usePreferencesStore((s) => s.setSidebarWidth);
  const setInspectorWidth = usePreferencesStore((s) => s.setInspectorWidth);

  const handleSidebarResize = useCallback(
    (size: { asPercentage: number }) => setSidebarWidth(size.asPercentage),
    [setSidebarWidth],
  );

  const handleInspectorResize = useCallback(
    (size: { asPercentage: number }) => setInspectorWidth(size.asPercentage),
    [setInspectorWidth],
  );

  return (
    <div className="flex-1 overflow-hidden">
      <ResizablePanelGroup direction="horizontal" className="h-full">
        <ResizablePanel
          defaultSize={sidebarWidth}
          minSize={15}
          maxSize={35}
          onResize={handleSidebarResize}
        >
          <div className="h-full bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">Sidebar</p>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel defaultSize={100 - sidebarWidth - inspectorWidth}>
          <div className="h-full flex flex-col">
            <p className="text-xs text-muted-foreground p-4">Editor</p>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel
          defaultSize={inspectorWidth}
          minSize={15}
          maxSize={35}
          onResize={handleInspectorResize}
        >
          <div className="h-full bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">Inspector</p>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
