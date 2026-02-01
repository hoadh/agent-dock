use std::path::{Path, PathBuf};
use tauri::State;

use crate::scanner::types::*;
use crate::state::AppState;

/// Validate that a canonical path is inside a .claude/ directory component.
/// Checks ancestor directories, not just string containment.
fn validate_claude_path(canonical: &Path) -> Result<(), String> {
    let mut current = Some(canonical);
    while let Some(p) = current {
        if let Some(name) = p.file_name() {
            if name == ".claude" && p.is_dir() {
                return Ok(());
            }
        }
        current = p.parent();
    }
    Err("Access denied: path must be within a .claude directory".to_string())
}

/// Resolve and validate a path for reading (file must exist).
fn resolve_read_path(path: &str) -> Result<PathBuf, String> {
    let canonical = std::fs::canonicalize(path)
        .map_err(|e| format!("Cannot resolve path: {}", e))?;
    validate_claude_path(&canonical)?;
    Ok(canonical)
}

/// Resolve and validate a path for writing (file may not exist yet).
fn resolve_write_path(path: &str) -> Result<PathBuf, String> {
    let p = Path::new(path);

    // If file exists, canonicalize and check
    if p.exists() {
        let canonical = std::fs::canonicalize(p)
            .map_err(|e| format!("Cannot resolve path: {}", e))?;
        validate_claude_path(&canonical)?;
        return Ok(canonical);
    }

    // For new files, canonicalize the parent directory
    let parent = p
        .parent()
        .ok_or_else(|| "Invalid path: no parent directory".to_string())?;

    if !parent.exists() {
        return Err("Invalid path: parent directory does not exist".to_string());
    }

    let canonical_parent = std::fs::canonicalize(parent)
        .map_err(|e| format!("Cannot resolve parent: {}", e))?;

    // Validate the parent is within .claude
    validate_claude_path(&canonical_parent)?;

    // Construct the final path using canonical parent + filename
    let filename = p
        .file_name()
        .ok_or_else(|| "Invalid path: no filename".to_string())?;
    Ok(canonical_parent.join(filename))
}

#[tauri::command]
pub fn get_registry(state: State<AppState>) -> Result<Registry, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.clone())
}

#[tauri::command]
pub fn scan_local_directory(state: State<AppState>, path: String) -> Result<Registry, String> {
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.scan_local(Path::new(&path));
    Ok(registry.clone())
}

#[tauri::command]
pub fn rescan_registry(state: State<AppState>) -> Result<Registry, String> {
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.rescan();
    Ok(registry.clone())
}

#[tauri::command]
pub fn get_config_item(state: State<AppState>, id: String) -> Result<Option<ConfigItem>, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.get_by_id(&id).cloned())
}

/// Lazy-load file content (not stored in registry).
#[tauri::command]
pub fn read_config_content(path: String) -> Result<String, String> {
    let canonical = resolve_read_path(&path)?;
    std::fs::read_to_string(&canonical).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn write_config_file(
    state: State<AppState>,
    path: String,
    content: String,
) -> Result<(), String> {
    let resolved = resolve_write_path(&path)?;

    // Create backup before writing (using resolved path)
    let resolved_str = resolved.to_string_lossy().to_string();
    crate::config::backup::create_backup(&resolved_str)?;

    // Write to resolved path (prevents TOCTOU)
    std::fs::write(&resolved, &content).map_err(|e| e.to_string())?;

    // Rescan registry to pick up changes
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.rescan();

    Ok(())
}

#[tauri::command]
pub fn search_registry(state: State<AppState>, query: String) -> Result<Vec<ConfigItem>, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry.search(&query).into_iter().cloned().collect())
}

#[tauri::command]
pub fn get_items_by_type(
    state: State<AppState>,
    component_type: ComponentType,
) -> Result<Vec<ConfigItem>, String> {
    let registry = state.registry.lock().map_err(|e| e.to_string())?;
    Ok(registry
        .get_by_type(&component_type)
        .into_iter()
        .cloned()
        .collect())
}

#[tauri::command]
pub fn delete_config_file(
    state: State<AppState>,
    path: String,
) -> Result<(), String> {
    let resolved = resolve_read_path(&path)?;

    // Create backup before deleting
    let resolved_str = resolved.to_string_lossy().to_string();
    crate::config::backup::create_backup(&resolved_str)?;

    std::fs::remove_file(&resolved).map_err(|e| format!("Failed to delete: {}", e))?;

    // Rescan registry
    let mut registry = state.registry.lock().map_err(|e| e.to_string())?;
    registry.rescan();

    Ok(())
}
