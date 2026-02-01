import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { ChevronRight } from "lucide-react";
import { useSidebarStore } from "@/stores/sidebar-store";
import type { ComponentType, ConfigItem } from "@/lib/types";
import { NavItem } from "./nav-item";

const TYPE_LABELS: Record<ComponentType, string> = {
  skill: "Skills",
  command: "Commands",
  agent: "Agents",
  hook: "Hooks",
  workflow: "Workflows",
  output_style: "Output Styles",
  plugin: "Plugins",
  mcp_server: "MCP Servers",
};

interface NavSectionProps {
  type: ComponentType;
  items: ConfigItem[];
}

export function NavSection({ type, items }: NavSectionProps) {
  const expandedSections = useSidebarStore((s) => s.expandedSections);
  const toggleSection = useSidebarStore((s) => s.toggleSection);
  const isExpanded = expandedSections.has(type);

  if (items.length === 0) return null;

  return (
    <Collapsible open={isExpanded} onOpenChange={() => toggleSection(type)}>
      <CollapsibleTrigger className="flex items-center w-full px-2 py-1 text-xs font-medium hover:bg-accent rounded-sm">
        <ChevronRight
          className={`h-3.5 w-3.5 mr-1 transition-transform ${isExpanded ? "rotate-90" : ""}`}
        />
        <span className="flex-1 text-left">{TYPE_LABELS[type]}</span>
        <Badge variant="secondary" className="h-4 text-[10px] px-1.5">
          {items.length}
        </Badge>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="ml-4 border-l pl-2">
          {items.map((item) => (
            <NavItem key={item.id} item={item} />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
