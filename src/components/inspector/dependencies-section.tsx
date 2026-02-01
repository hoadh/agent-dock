import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { ConfigItem } from "@/lib/types";

interface DependenciesSectionProps {
  item: ConfigItem;
}

export function DependenciesSection({ item }: DependenciesSectionProps) {
  const deps = item.metadata.dependencies;
  if (!deps || deps.length === 0) return null;

  return (
    <div>
      <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        Dependencies ({deps.length})
      </h4>
      <div className="flex flex-wrap gap-1">
        {deps.map((dep) => (
          <Badge key={dep} variant="outline" className="text-[10px]">
            {dep}
          </Badge>
        ))}
      </div>
      <Separator className="my-3" />
    </div>
  );
}
