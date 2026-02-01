import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEditorStore } from "@/stores/editor-store";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

export function EditorTabBar() {
  const tabs = useEditorStore((s) => s.tabs);
  const activeTabId = useEditorStore((s) => s.activeTabId);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const closeTab = useEditorStore((s) => s.closeTab);

  if (tabs.length === 0) return null;

  const handleCloseTab = (tabId: string) => {
    const tab = tabs.find((t) => t.id === tabId);
    if (tab?.is_dirty) {
      if (!window.confirm("You have unsaved changes. Close anyway?")) return;
    }
    closeTab(tabId);
  };

  return (
    <ScrollArea className="w-full border-b shrink-0">
      <div className="flex">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "flex items-center gap-2 px-3 py-1.5 text-xs border-r min-w-0 shrink-0",
              tab.id === activeTabId
                ? "bg-background text-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted",
            )}
          >
            {tab.is_dirty && (
              <span className="h-2 w-2 rounded-full bg-yellow-500 shrink-0" />
            )}
            <span className="truncate max-w-[120px]">{tab.name}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleCloseTab(tab.id);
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
