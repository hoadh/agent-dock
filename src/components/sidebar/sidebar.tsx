import { useMemo } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ScopeToggle } from "./scope-toggle";
import { ProjectSelector } from "./project-selector";
import { SearchInput } from "./search-input";
import { NavSection } from "./nav-section";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { ComponentType, ConfigItem } from "@/lib/types";

const SECTION_ORDER: ComponentType[] = [
  "skill",
  "command",
  "agent",
  "hook",
  "workflow",
  "output_style",
  "plugin",
  "mcp_server",
];

export function Sidebar() {
  const items = useRegistryStore((s) => s.items);
  const scopeFilter = useSidebarStore((s) => s.scopeFilter);
  const searchQuery = useSidebarStore((s) => s.searchQuery);

  const filteredItems = useMemo(() => {
    let result = items;

    if (scopeFilter !== "all") {
      result = result.filter((i) => i.scope === scopeFilter);
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.metadata.description?.toLowerCase().includes(q),
      );
    }

    return result;
  }, [items, scopeFilter, searchQuery]);

  const groupedItems = useMemo(() => {
    const groups = new Map<ComponentType, ConfigItem[]>();
    for (const type of SECTION_ORDER) {
      groups.set(
        type,
        filteredItems.filter((i) => i.component_type === type),
      );
    }
    return groups;
  }, [filteredItems]);

  return (
    <div className="h-full flex flex-col">
      <div className="p-2 space-y-2">
        <ScopeToggle />
        <ProjectSelector />
      </div>
      <Separator />
      <SearchInput />
      <ScrollArea className="flex-1">
        <div className="p-1 space-y-0.5">
          {SECTION_ORDER.map((type) => (
            <NavSection
              key={type}
              type={type}
              items={groupedItems.get(type) || []}
            />
          ))}
          {filteredItems.length === 0 && (
            <p className="text-xs text-muted-foreground p-4 text-center">
              {searchQuery ? "No matching configs" : "No configs found"}
            </p>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
