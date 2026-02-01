import { cn } from "@/lib/utils";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useConfig } from "@/hooks/use-config";
import type { ConfigItem } from "@/lib/types";

interface NavItemProps {
  item: ConfigItem;
}

export function NavItem({ item }: NavItemProps) {
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const setSelectedItem = useSidebarStore((s) => s.setSelectedItem);
  const { openConfig } = useConfig();
  const isSelected = selectedItemId === item.id;

  const handleClick = () => {
    setSelectedItem(item.id);
    openConfig(item.id);
  };

  return (
    <button
      onClick={handleClick}
      className={cn(
        "flex items-center w-full px-2 py-1 text-xs rounded-sm hover:bg-accent text-left gap-2",
        isSelected && "bg-accent text-accent-foreground",
      )}
    >
      <span className="truncate flex-1">{item.name}</span>
      {item.scope === "local" && (
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
      )}
      {!item.is_valid && (
        <span className="h-1.5 w-1.5 rounded-full bg-destructive shrink-0" />
      )}
    </button>
  );
}
