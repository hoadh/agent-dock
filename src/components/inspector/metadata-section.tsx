import { Separator } from "@/components/ui/separator";
import type { ConfigItem } from "@/lib/types";

interface MetadataSectionProps {
  item: ConfigItem;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(timestamp: number): string {
  if (!timestamp) return "Unknown";
  return new Date(timestamp * 1000).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MetadataSection({ item }: MetadataSectionProps) {
  const rows = [
    { label: "Type", value: item.component_type.replace("_", " ") },
    { label: "Scope", value: item.scope },
    { label: "Size", value: formatBytes(item.metadata.file_size) },
    { label: "Modified", value: formatDate(item.metadata.modified_at) },
    { label: "Created", value: formatDate(item.metadata.created_at) },
  ];

  if (item.metadata.version) {
    rows.push({ label: "Version", value: item.metadata.version });
  }

  return (
    <div>
      <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        Metadata
      </h4>
      <div className="space-y-1.5">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between text-xs">
            <span className="text-muted-foreground">{row.label}</span>
            <span className="font-mono capitalize">{row.value}</span>
          </div>
        ))}
      </div>
      <Separator className="my-3" />
    </div>
  );
}
