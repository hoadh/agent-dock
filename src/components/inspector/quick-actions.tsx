import { Button } from "@/components/ui/button";
import {
  ExternalLink,
  Copy,
  Trash2,
  ArrowDownToLine,
  RotateCcw,
} from "lucide-react";
import { useScopeActions } from "@/hooks/use-scope-actions";
import type { ConfigItem } from "@/lib/types";

interface QuickActionsProps {
  item: ConfigItem;
}

export function QuickActions({ item }: QuickActionsProps) {
  const {
    overrideLocally,
    resetToGlobal,
    openInVSCode,
    copyPath,
    deleteConfig,
    findCounterpart,
    localPath,
  } = useScopeActions();

  const counterpart = findCounterpart(item);
  const canOverride = item.scope === "global" && localPath !== null;
  const canReset = item.scope === "local" && counterpart !== null;

  const handleDelete = () => {
    if (window.confirm(`Delete "${item.name}"? A backup will be created.`)) {
      deleteConfig(item);
    }
  };

  return (
    <div>
      <h4 className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
        Actions
      </h4>
      <div className="space-y-1">
        {canOverride && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start h-7 text-xs gap-2"
            onClick={() => overrideLocally(item)}
          >
            <ArrowDownToLine className="h-3 w-3" />
            Override locally
          </Button>
        )}
        {canReset && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start h-7 text-xs gap-2"
            onClick={() => {
              if (
                window.confirm(
                  "Delete local override and revert to global version?",
                )
              ) {
                resetToGlobal(item);
              }
            }}
          >
            <RotateCcw className="h-3 w-3" />
            Reset to global
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start h-7 text-xs gap-2"
          onClick={() => openInVSCode(item)}
        >
          <ExternalLink className="h-3 w-3" />
          Open in VS Code
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start h-7 text-xs gap-2"
          onClick={() => copyPath(item)}
        >
          <Copy className="h-3 w-3" />
          Copy path
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start h-7 text-xs gap-2 text-destructive hover:text-destructive"
          onClick={handleDelete}
        >
          <Trash2 className="h-3 w-3" />
          Delete
        </Button>
      </div>
    </div>
  );
}
