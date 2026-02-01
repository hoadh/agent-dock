// Agent Dock - Claude Code Configuration Manager
// Rust backend modules

mod commands;
mod config;
mod scanner;
mod state;
mod watcher;

use log::info;
use state::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    env_logger::init();

    let app_state = AppState::new();

    tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_fs::init())
        .manage(app_state)
        .invoke_handler(tauri::generate_handler![
            commands::get_registry,
            commands::scan_local_directory,
            commands::rescan_registry,
            commands::get_config_item,
            commands::read_config_content,
            commands::write_config_file,
            commands::search_registry,
            commands::get_items_by_type,
            commands::delete_config_file,
        ])
        .setup(|app| {
            // Start watching global config dir
            if let Some(home) = dirs::home_dir() {
                let claude_dir = home.join(".claude");
                if claude_dir.exists() {
                    match watcher::start_watcher(app.handle(), claude_dir.clone()) {
                        Ok(watcher_state) => {
                            // Store watcher in managed state to prevent drop
                            app.manage(watcher_state);
                            info!("Global watcher started: {}", claude_dir.display());
                        }
                        Err(e) => {
                            eprintln!("Failed to start global watcher: {}", e);
                        }
                    }
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
