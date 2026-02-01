import { useEffect } from "react";
import { Titlebar } from "./components/layout/titlebar";
import { AppShell } from "./components/layout/app-shell";
import { StatusBar } from "./components/layout/status-bar";
import { ErrorBoundary } from "./components/error-boundary";
import { CommandPalette } from "./components/command-palette";
import { useRegistry } from "./hooks/use-registry";
import { useFileWatcher } from "./hooks/use-file-watcher";
import { usePreferencesStore } from "./stores/preferences-store";

function App() {
  const { isLoading, error } = useRegistry();
  useFileWatcher();

  const theme = usePreferencesStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return (
    <ErrorBoundary>
      <div className="h-screen flex flex-col bg-background text-foreground">
        <Titlebar />
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-muted-foreground">Scanning configs...</p>
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center">
            <p className="text-destructive">Error: {error}</p>
          </div>
        ) : (
          <AppShell />
        )}
        <StatusBar />
        <CommandPalette />
      </div>
    </ErrorBoundary>
  );
}

export default App;
