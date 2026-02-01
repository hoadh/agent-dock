import { AlertTriangle, CheckCircle } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRegistryStore } from "@/stores/registry-store";

export function HealthCheck() {
  const items = useRegistryStore((s) => s.items);

  const issues = items
    .filter((i) => !i.is_valid)
    .map((i) => ({
      name: i.name,
      scope: i.scope,
      errors: i.validation_errors,
      path: i.relative_path,
    }));

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium flex items-center gap-2">
        {issues.length === 0 ? (
          <>
            <CheckCircle className="h-4 w-4 text-green-500" />
            All configs valid
          </>
        ) : (
          <>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
            {issues.length} issue{issues.length !== 1 ? "s" : ""} found
          </>
        )}
      </h3>
      <ScrollArea className="max-h-[300px]">
        <div className="space-y-2">
          {issues.map((issue, i) => (
            <div key={i} className="rounded-md border p-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">{issue.name}</span>
                <span className="text-muted-foreground">{issue.scope}</span>
              </div>
              <p className="text-muted-foreground font-mono mt-1">
                {issue.path}
              </p>
              <ul className="mt-1 text-destructive">
                {issue.errors.map((err, j) => (
                  <li key={j}>- {err}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
}
