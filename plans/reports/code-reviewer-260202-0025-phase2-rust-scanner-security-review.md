# Code Review: Phase 2 Rust Scanner Engine - Security & Correctness

## Scope
- Files reviewed: 14 Rust source files
- Lines of code analyzed: ~1,238 lines
- Review focus: Security vulnerabilities, correctness, edge cases, panic risks
- Component: Scanner engine, file watcher, IPC commands, state management

## Overall Assessment
**CRITICAL SECURITY ISSUES FOUND**

Implementation has correct architecture and good error handling patterns, but contains a **critical path traversal vulnerability** that could allow malicious frontend code to read/write files outside .claude directories. Several correctness issues and potential panics also identified.

## Critical Issues

### 1. SEVERE: Path Traversal Vulnerability in Path Validation
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/commands.rs:40, 63`

**Issue:** The `.contains(".claude")` check is trivially bypassable.

```rust
// CURRENT (INSECURE):
let canonical = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
let path_str = canonical.to_string_lossy();
if !path_str.contains(".claude") {
    return Err("Access denied: path must be within a .claude directory".to_string());
}
```

**Attack vectors:**
1. Symlink attack: Create `/tmp/.claude -> /etc`, then request `/tmp/.claude/passwd`
2. Path injection: Request `/home/user/.claude_fake/../.ssh/id_rsa` - contains ".claude" but accesses SSH keys
3. Filename manipulation: Request `/tmp/malicious.claude.txt` - contains ".claude" but not in a .claude directory
4. Case sensitivity: On case-insensitive filesystems, use `.CLAUDE` or `.Claude`

**Impact:** Arbitrary file read/write on user's system, potential credential theft, configuration corruption.

**Required fix:** Validate that canonicalized path has `.claude` as a **directory component**, not substring:

```rust
// SECURE VERSION:
let canonical = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
let mut valid = false;
for ancestor in canonical.ancestors() {
    if ancestor.file_name() == Some(OsStr::new(".claude")) {
        valid = true;
        break;
    }
}
if !valid {
    return Err("Access denied: path must be within a .claude directory".to_string());
}
```

### 2. CRITICAL: Race Condition in write_config_file
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/commands.rs:54-71`

**Issue:** Path validation operates on canonicalized path, but write operates on original path.

```rust
let canonical = std::fs::canonicalize(&path).map_err(|e| { /* ... */ })?;
// Validate canonical path
if !path_str.contains(".claude") { /* ... */ }
// But write to ORIGINAL path - TOCTOU vulnerability
std::fs::write(&path, &content).map_err(|e| e.to_string())?;
```

**Attack:** Attacker can swap the file between validation and write (TOCTOU - Time Of Check Time Of Use).

**Fix:** Write to the validated canonical path instead:
```rust
std::fs::write(&canonical, &content).map_err(|e| e.to_string())?;
```

### 3. CRITICAL: New File Creation Bypasses Validation
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/commands.rs:56-59`

**Issue:** For non-existent files, validation is skipped if parent exists.

```rust
let canonical = std::fs::canonicalize(&path).map_err(|e| {
    // File might not exist yet for new files
    if Path::new(&path).parent().map(|p| p.exists()).unwrap_or(false) {
        return e.to_string();  // Returns error WITHOUT validation
    }
    format!("Invalid path: {}", e)
})?;
```

**Attack:** Create new files outside .claude by exploiting this branch.

**Fix:** For new files, validate parent directory path:
```rust
let canonical = match std::fs::canonicalize(&path) {
    Ok(p) => p,
    Err(_) => {
        // For new files, validate parent directory
        let parent = Path::new(&path).parent()
            .ok_or_else(|| "Invalid path: no parent".to_string())?;
        let parent_canonical = std::fs::canonicalize(parent)
            .map_err(|e| format!("Invalid parent path: {}", e))?;

        // Validate parent is in .claude directory
        // ... validation logic ...

        parent_canonical.join(Path::new(&path).file_name().unwrap())
    }
};
```

## High Priority Findings

### 4. Potential Panic in Regex Compilation
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/hook_parser.rs:12, 18, 25, 36`

**Issue:** Regex compilation uses `.unwrap()` which will panic if regex is invalid.

```rust
let string_re = Regex::new(r#"(\w+)\s*:\s*["']([^"']+)["']"#).unwrap();
```

**Impact:** App crash if regex engine changes or patterns become invalid.

**Fix:** Use `lazy_static` or `once_cell` to compile regexes once at startup with proper error handling, or handle compilation errors gracefully.

### 5. Number Parsing Fallback Hides Errors
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/hook_parser.rs:30`

**Issue:** Failed f64 to JSON Number conversion silently returns 0.

```rust
Value::Number(serde_json::Number::from_f64(n).unwrap_or(serde_json::Number::from(0)))
```

**Impact:** Data corruption - NaN/Infinity become 0 without warning.

**Fix:** Skip the value or log warning when conversion fails.

### 6. Mutex Poisoning Not Handled
**Location:** Multiple files - all `.lock()` calls

**Issue:** Code uses `.map_err(|e| e.to_string())?` for poisoned mutexes, but poison errors contain no useful information.

**Examples:**
- `/Users/alex/Code/agent-dock/src-tauri/src/commands.rs:9, 15, 22, 29, 74, 82, 91`
- `/Users/alex/Code/agent-dock/src-tauri/src/state.rs` - implicitly via commands

**Impact:** Unhelpful error messages to users when threads panic.

**Recommendation:**
1. Use `.unwrap_or_else(|poisoned| poisoned.into_inner())` to recover from poison
2. Or provide informative error: `"Internal state error - please restart the application"`

### 7. Backup Path Manipulation Vulnerability
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/config/backup.rs:12`

**Issue:** Backup filename is derived from original extension, could overwrite unintended files.

```rust
let backup_path = source.with_extension(format!("{}.bak", ext));
```

**Attack:** If `path` is `/tmp/.claude/../../etc/passwd`, backup becomes `/etc/passwd.bak`, potentially overwriting existing backups.

**Fix:** Since this is called AFTER path validation (line 68 in commands.rs), it's mitigated IF the path validation is fixed per issue #1. However, as defense in depth, consider placing backups in a dedicated directory.

### 8. Directory Traversal in scan_component_dir
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/mod.rs:90`

**Issue:** Recursive directory scanning doesn't limit depth or prevent symlink loops.

```rust
items.extend(scan_component_dir(&path, base_path, comp_type, scope));
```

**Impact:**
- Infinite loops if circular symlinks present
- Stack overflow on deeply nested directories
- DoS via malicious directory structures

**Fix:** Add depth limit parameter (e.g., max depth 10), check for symlinks with `fs::symlink_metadata`.

## Medium Priority Improvements

### 9. Timestamp Overflow Not Handled
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/mod.rs:456-460`

**Issue:** `.unwrap_or(0)` silently returns 0 for timestamp errors.

```rust
let modified = meta.modified().ok()
    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
    .map(|d| d.as_secs())
    .unwrap_or(0);
```

**Impact:** Files with timestamps before 1970 or far in future show as 0, breaking sort/filter by date.

**Fix:** Use current time or `u64::MAX` to indicate invalid timestamp.

### 10. String Truncation Loses UTF-8 Boundary
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/frontmatter.rs:44-48`

**Issue:** Slicing string at byte index without UTF-8 boundary check.

```rust
if l.len() > 200 {
    format!("{}...", &l[..197])  // May panic on multi-byte chars
} else {
    l.to_string()
}
```

**Impact:** Panic if character boundary is not at byte 197.

**Fix:** Use `.char_indices()` to find valid boundary or use `.chars().take(197).collect::<String>()`.

### 11. YAML to JSON Conversion Loses Type Information
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/yaml_parser.rs:44-47`

**Issue:** Non-string YAML keys converted to strings via serialization roundtrip.

```rust
other => serde_yaml::to_string(&other)
    .unwrap_or_default()
    .trim()
    .to_string(),
```

**Impact:** Numeric or boolean YAML keys become strings, changing semantics.

**Fix:** Acceptable for this use case (config files should have string keys), but document this limitation.

### 12. File Watcher Extension Filter Incomplete
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/watcher/mod.rs:34-37`

**Issue:** Hardcoded extension list may miss valid config files.

```rust
matches!(ext, "md" | "json" | "yaml" | "yml" | "cjs" | "js" | "toml")
```

**Impact:** Changes to `.toml` files emit events but aren't scanned (not in scan_component_dir). `.mjs` files won't trigger events.

**Fix:** Either add toml scanning or remove from filter. Consider adding `.mjs` for ESM hooks.

### 13. Watcher State Never Cleaned Up
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/watcher/mod.rs:14-15`

**Issue:** `_debouncer` is wrapped in `Mutex<Option<>>` but never set to `None` or stopped.

```rust
_debouncer: Mutex<Option<notify_debouncer_full::Debouncer<...>>>,
```

**Impact:**
- Watcher runs for entire app lifetime (intended but wasteful)
- No way to stop/restart watcher for local directories
- Local directory changes won't trigger watcher (only global dir is watched)

**Fix:** Add command to start/stop local directory watcher when project changes.

### 14. Registry Last Scan Time Can Be Stale
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/scanner/registry.rs:24, 36, 48`

**Issue:** `rescan()` clears items but preserves stale paths if directories were deleted.

```rust
let global = self.global_path.clone();
let local = self.local_path.clone();
self.items.clear();
// Paths not updated if dirs deleted
```

**Impact:** Registry reports incorrect paths after directory deletion.

**Fix:** Check path existence and clear stale paths.

## Low Priority Suggestions

### 15. Error Context Could Be More Specific
**Location:** Multiple `map_err(|e| e.to_string())` calls

**Issue:** Generic `.to_string()` loses error type information.

**Recommendation:** Use `anyhow` or `thiserror` crates for better error context and stack traces.

### 16. Clone-Heavy Registry Access
**Location:** All command handlers clone Registry

**Issue:** Every IPC call clones entire registry (potentially hundreds of items).

```rust
Ok(registry.clone())  // Deep clone of all items
```

**Impact:** Performance degradation with large configs.

**Optimization:** Return references where possible, or use Arc for shared data.

### 17. Incomplete ChangeType Usage
**Location:** `/Users/alex/Code/agent-dock/src-tauri/src/watcher/events.rs:12-16`

**Issue:** `ChangeType` enum has Created/Deleted/Unknown variants but watcher always emits Modified.

```rust
event_type: events::ChangeType::Modified,  // Always Modified
```

**Impact:** Frontend can't distinguish create vs modify vs delete.

**Fix:** Map notify event types to ChangeType variants properly.

## Positive Observations

1. **Good separation of concerns** - Scanner, registry, commands, watcher well-modularized
2. **Comprehensive file type support** - Handles MD, JSON, YAML, CJS, JS appropriately
3. **Non-blocking metadata extraction** - Content not stored in registry (lazy-load pattern)
4. **Proper use of logging** - Uses log crate instead of println
5. **Backup before write** - Good safety measure (though has issues #7)
6. **Debounced file watching** - Prevents event storms
7. **No SQL injection risk** - No database queries
8. **No shell command injection** - No shell execution with user input

## Recommended Actions

### Immediate (Block Release)
1. **FIX CRITICAL PATH TRAVERSAL** - Issue #1 (implement proper ancestor validation)
2. **FIX RACE CONDITION** - Issue #2 (write to canonical path)
3. **FIX NEW FILE BYPASS** - Issue #3 (validate parent directory)

### High Priority (Before Production)
4. Fix regex panic potential - Issue #4 (lazy_static regexes)
5. Handle mutex poisoning - Issue #6 (recover or inform user)
6. Add directory traversal protection - Issue #8 (depth limit, symlink detection)
7. Fix UTF-8 boundary panic - Issue #10 (use char_indices)

### Medium Priority (Next Sprint)
8. Fix watcher extension list inconsistency - Issue #12
9. Implement local directory watcher management - Issue #13
10. Add comprehensive error types - Issue #15

### Low Priority (Technical Debt)
11. Optimize registry cloning - Issue #16
12. Implement proper change type detection - Issue #17

## Metrics
- Type Coverage: N/A (Rust is statically typed)
- Test Coverage: Unknown (no test files found)
- Critical Issues: 3
- High Priority Issues: 4
- Medium Priority Issues: 6
- Low Priority Issues: 3
- Panics Found: 2 locations (regex compilation, string slicing)
- Security Vulnerabilities: 3 critical (path traversal, TOCTOU, validation bypass)

## Unresolved Questions

1. **Testing strategy** - No unit tests found. Are integration tests planned?
2. **Error recovery** - What happens if registry scan fails mid-operation? Partial state?
3. **Concurrent access** - Can multiple IPC calls trigger concurrent rescans? Race conditions?
4. **File size limits** - Should there be max file size for read_config_content to prevent OOM?
5. **Permission handling** - What if .claude directory is read-only? Error messages clear?
6. **Local watcher** - Is local project directory watching implemented? Code only watches global.
7. **Backup retention** - `.bak` files accumulate forever. Cleanup strategy?

---

**RECOMMENDATION: DO NOT DEPLOY TO PRODUCTION** until critical path traversal vulnerabilities (#1, #2, #3) are resolved. This is a severe security issue allowing arbitrary file access.
