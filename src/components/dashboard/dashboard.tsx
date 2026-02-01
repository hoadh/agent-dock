import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";
import { useRegistryStore } from "@/stores/registry-store";
import { StatsGrid } from "./stats-grid";
import { HealthCheck } from "./health-check";
import { RecentChanges } from "./recent-changes";

export function Dashboard() {
  const refresh = useRegistryStore((s) => s.refresh);
  const isLoading = useRegistryStore((s) => s.isLoading);

  return (
    <div className="h-full overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Overview</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => refresh()}
          disabled={isLoading}
          className="h-7 text-xs gap-1"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      <StatsGrid />

      <div className="grid grid-cols-2 gap-6">
        <HealthCheck />
        <RecentChanges />
      </div>
    </div>
  );
}
