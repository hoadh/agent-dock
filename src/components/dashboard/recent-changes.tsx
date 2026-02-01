import { ScrollArea } from "@/components/ui/scroll-area";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useConfig } from "@/hooks/use-config";

function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor(Date.now() / 1000 - timestamp);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function RecentChanges() {
  const items = useRegistryStore((s) => s.items);
  const setSelectedItem = useSidebarStore((s) => s.setSelectedItem);
  const { openConfig } = useConfig();

  const recent = [...items]
    .sort((a, b) => b.metadata.modified_at - a.metadata.modified_at)
    .slice(0, 15);

  const handleClick = (id: string) => {
    setSelectedItem(id);
    openConfig(id);
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">Recent Changes</h3>
      <ScrollArea className="max-h-[300px]">
        <div className="space-y-1">
          {recent.map((item) => (
            <button
              key={item.id}
              onClick={() => handleClick(item.id)}
              className="w-full text-left rounded-md hover:bg-accent p-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium truncate">{item.name}</span>
                <span className="text-muted-foreground shrink-0 ml-2">
                  {formatTimeAgo(item.metadata.modified_at)}
                </span>
              </div>
              <span className="text-muted-foreground">
                {item.component_type} - {item.scope}
              </span>
            </button>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
