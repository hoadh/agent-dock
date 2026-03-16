import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { useRegistryStore } from "@/stores/registry-store";
import type { ComponentType } from "@/lib/types";
import {
  Sparkles,
  Terminal,
  Bot,
  Webhook,
  GitBranch,
  Palette,
  Puzzle,
  Server,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const TYPE_CONFIG: Record<ComponentType, { label: string; icon: LucideIcon }> =
  {
    skill: { label: "Skills", icon: Sparkles },
    command: { label: "Commands", icon: Terminal },
    agent: { label: "Agents", icon: Bot },
    hook: { label: "Hooks", icon: Webhook },
    workflow: { label: "Workflows", icon: GitBranch },
    output_style: { label: "Styles", icon: Palette },
    plugin: { label: "Plugins", icon: Puzzle },
    mcp_server: { label: "MCP Servers", icon: Server },
  };

export function StatsGrid() {
  const items = useRegistryStore((s) => s.items);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const item of items) {
      c[item.component_type] = (c[item.component_type] || 0) + 1;
    }
    return c;
  }, [items]);

  return (
    <div className="grid grid-cols-4 gap-3">
      {(
        Object.entries(TYPE_CONFIG) as [
          ComponentType,
          (typeof TYPE_CONFIG)[ComponentType],
        ][]
      ).map(([type, config]) => {
        const Icon = config.icon;
        return (
          <Card key={type} className="p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">{config.label}</p>
                <p className="text-2xl font-bold">{counts[type] || 0}</p>
              </div>
              <Icon className="h-5 w-5 text-muted-foreground" />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
