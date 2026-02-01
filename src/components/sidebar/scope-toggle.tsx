import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSidebarStore, type ScopeFilter } from "@/stores/sidebar-store";

export function ScopeToggle() {
  const scopeFilter = useSidebarStore((s) => s.scopeFilter);
  const setScopeFilter = useSidebarStore((s) => s.setScopeFilter);

  return (
    <Tabs
      value={scopeFilter}
      onValueChange={(v) => setScopeFilter(v as ScopeFilter)}
    >
      <TabsList className="w-full grid grid-cols-3 h-7">
        <TabsTrigger value="all" className="text-xs">
          All
        </TabsTrigger>
        <TabsTrigger value="global" className="text-xs">
          Global
        </TabsTrigger>
        <TabsTrigger value="local" className="text-xs">
          Local
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
