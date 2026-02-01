import { useEffect, useState } from "react";
import {
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
} from "@/components/ui/command";
import { useRegistryStore } from "@/stores/registry-store";
import { useSidebarStore } from "@/stores/sidebar-store";
import { useConfig } from "@/hooks/use-config";
import { usePreferencesStore } from "@/stores/preferences-store";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const items = useRegistryStore((s) => s.items);
  const setSelectedItem = useSidebarStore((s) => s.setSelectedItem);
  const { openConfig } = useConfig();
  const theme = usePreferencesStore((s) => s.theme);
  const setTheme = usePreferencesStore((s) => s.setTheme);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const handleSelectConfig = (id: string) => {
    setSelectedItem(id);
    openConfig(id);
    setOpen(false);
  };

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Search configs and actions..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>

        <CommandGroup heading="Configs">
          {items.slice(0, 20).map((item) => (
            <CommandItem
              key={item.id}
              value={`${item.name} ${item.component_type}`}
              onSelect={() => handleSelectConfig(item.id)}
            >
              <span className="flex-1">{item.name}</span>
              <span className="text-xs text-muted-foreground">
                {item.component_type}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Actions">
          <CommandItem
            onSelect={() => {
              setTheme(theme === "dark" ? "light" : "dark");
              setOpen(false);
            }}
          >
            Toggle Theme ({theme === "dark" ? "Light" : "Dark"})
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
