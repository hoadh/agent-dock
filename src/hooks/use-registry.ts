import { useEffect } from "react";
import { useRegistryStore } from "@/stores/registry-store";

export function useRegistry() {
  const loadRegistry = useRegistryStore((s) => s.loadRegistry);
  const isLoading = useRegistryStore((s) => s.isLoading);
  const error = useRegistryStore((s) => s.error);
  const items = useRegistryStore((s) => s.items);

  useEffect(() => {
    loadRegistry();
  }, [loadRegistry]);

  return { items, isLoading, error };
}
