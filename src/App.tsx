import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Titlebar } from "./components/layout/titlebar";
import { Button } from "./components/ui/button";

function App() {
  const [greeting, setGreeting] = useState("");

  useEffect(() => {
    // Apply dark theme by default
    document.documentElement.classList.add("dark");
  }, []);

  const testIpc = async () => {
    const result = await invoke<string>("greet", { name: "Developer" });
    setGreeting(result);
  };

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      <Titlebar />
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center space-y-4">
          <h1 className="text-2xl font-bold">Agent Dock</h1>
          <p className="text-sm text-muted-foreground">
            Claude Code Configuration Manager
          </p>
          <Button onClick={testIpc} variant="outline" size="sm">
            Test IPC
          </Button>
          {greeting && (
            <p className="text-xs text-muted-foreground">{greeting}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
