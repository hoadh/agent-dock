use std::path::Path;

/// Create a .bak backup of a file before modifying it.
pub fn create_backup(path: &str) -> Result<(), String> {
    let source = Path::new(path);
    if source.exists() {
        let ext = source
            .extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_string();
        let backup_path = source.with_extension(format!("{}.bak", ext));
        std::fs::copy(source, &backup_path).map_err(|e| {
            format!(
                "Failed to create backup {}: {}",
                backup_path.display(),
                e
            )
        })?;
    }
    Ok(())
}
