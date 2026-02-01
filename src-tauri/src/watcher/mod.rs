pub mod events;

use log::{info, warn};
use notify_debouncer_full::{new_debouncer, notify::RecursiveMode, DebounceEventResult};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

use events::ConfigChangeEvent;

/// Holds the debouncer to prevent it from being dropped.
pub struct WatcherState {
    /// We store the debouncer in a Mutex<Option<>> so we can stop it later.
    _debouncer: Mutex<Option<notify_debouncer_full::Debouncer<notify_debouncer_full::notify::RecommendedWatcher, notify_debouncer_full::FileIdMap>>>,
}

/// Start watching a directory for changes. Emits "config-files-changed" events.
pub fn start_watcher(app: &AppHandle, path: PathBuf) -> Result<WatcherState, String> {
    let app_clone = app.clone();

    let mut debouncer = new_debouncer(
        Duration::from_millis(500),
        None,
        move |result: DebounceEventResult| {
            match result {
                Ok(events) => {
                    let paths: Vec<String> = events
                        .iter()
                        .flat_map(|e| e.paths.iter())
                        .filter(|p| {
                            // Only emit for relevant file types
                            let ext = p.extension().and_then(|e| e.to_str()).unwrap_or("");
                            matches!(
                                ext,
                                "md" | "json" | "yaml" | "yml" | "cjs" | "js" | "toml"
                            )
                        })
                        .map(|p| p.to_string_lossy().to_string())
                        .collect();

                    if !paths.is_empty() {
                        let event = ConfigChangeEvent {
                            changed_paths: paths,
                            event_type: events::ChangeType::Modified,
                        };
                        if let Err(e) = app_clone.emit("config-files-changed", &event) {
                            warn!("Failed to emit config change event: {}", e);
                        }
                    }
                }
                Err(errs) => {
                    warn!("Watcher errors: {:?}", errs);
                }
            }
        },
    )
    .map_err(|e| e.to_string())?;

    debouncer
        .watch(&path, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;

    info!("File watcher started for: {}", path.display());

    Ok(WatcherState {
        _debouncer: Mutex::new(Some(debouncer)),
    })
}
