import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useRegistryStore } from "@/stores/registry-store";
import { MetadataSection } from "./metadata-section";
import { FrontmatterSection } from "./frontmatter-section";
import { DependenciesSection } from "./dependencies-section";
import { QuickActions } from "./quick-actions";

export function InspectorPanel() {
  const selectedItemId = useSidebarStore((s) => s.selectedItemId);
  const getById = useRegistryStore((s) => s.getById);

  const item = selectedItemId ? getById(selectedItemId) : null;

  if (!item) {
    return (
      <div className="h-full flex items-center justify-center p-4">
        <p className="text-xs text-muted-foreground text-center">
          Select an item to inspect
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-3 space-y-0">
        {/* Header */}
        <div className="mb-3">
          <h3 className="text-sm font-medium truncate">{item.name}</h3>
          <p className="text-[10px] text-muted-foreground font-mono truncate mt-0.5">
            {item.relative_path}
          </p>
          <div className="flex gap-1 mt-1.5">
            <Badge
              variant={item.scope === "local" ? "default" : "secondary"}
              className="text-[10px]"
            >
              {item.scope}
            </Badge>
            {!item.is_valid && (
              <Badge variant="destructive" className="text-[10px]">
                invalid
              </Badge>
            )}
          </div>
          {item.metadata.description && (
            <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
              {item.metadata.description}
            </p>
          )}
        </div>

        <Separator className="my-3" />

        {/* Validation errors */}
        {item.validation_errors.length > 0 && (
          <>
            <div>
              <h4 className="text-[10px] font-semibold uppercase tracking-wider text-destructive mb-1">
                Validation Errors
              </h4>
              <ul className="space-y-0.5">
                {item.validation_errors.map((err, i) => (
                  <li key={i} className="text-xs text-destructive">
                    {err}
                  </li>
                ))}
              </ul>
            </div>
            <Separator className="my-3" />
          </>
        )}

        <MetadataSection item={item} />
        <FrontmatterSection item={item} />
        <DependenciesSection item={item} />
        <QuickActions item={item} />
      </div>
    </ScrollArea>
  );
}
