import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { ConfigItem } from "@/lib/types";

interface FrontmatterSectionProps {
  item: ConfigItem;
}

export function FrontmatterSection({ item }: FrontmatterSectionProps) {
  const fm = item.metadata.frontmatter;
  if (!fm || Object.keys(fm).length === 0) return null;

  return (
    <div>
      <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        Frontmatter
      </h4>
      <div className="space-y-1.5">
        {Object.entries(fm).map(([key, value]) => (
          <div key={key} className="text-xs">
            <span className="text-muted-foreground">{key}: </span>
            {Array.isArray(value) ? (
              <div className="flex flex-wrap gap-1 mt-0.5">
                {value.map((v, i) => (
                  <Badge key={i} variant="secondary" className="text-[10px]">
                    {String(v)}
                  </Badge>
                ))}
              </div>
            ) : (
              <span className="font-mono">
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </span>
            )}
          </div>
        ))}
      </div>
      <Separator className="my-3" />
    </div>
  );
}
