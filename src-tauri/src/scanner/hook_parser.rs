use once_cell::sync::Lazy;
use regex::Regex;
use serde_json::Value;
use std::collections::HashMap;

static STRING_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"(\w+)\s*:\s*["']([^"']+)["']"#).expect("invalid string regex"));
static BOOL_RE: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"(\w+)\s*:\s*(true|false)").expect("invalid bool regex"));
static NUM_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r"(\w+)\s*:\s*(\d+(?:\.\d+)?)(?:\s*[,}\n])").expect("invalid num regex")
});
static EXPORTS_RE: Lazy<Regex> = Lazy::new(|| {
    Regex::new(r#"(?:module\.)?exports\.(\w+)\s*=\s*["']([^"']+)["']"#)
        .expect("invalid exports regex")
});

/// Extract metadata from CJS hook files without executing them.
/// Looks for patterns like: module.exports = { event: "...", matcher: "...", ... }
/// Also handles: exports.event = "..."
pub fn parse_hook_file(content: &str) -> HashMap<String, Value> {
    let mut meta = HashMap::new();

    // Match string key-value pairs: key: "value" or key: 'value'
    for cap in STRING_RE.captures_iter(content) {
        meta.insert(cap[1].to_string(), Value::String(cap[2].to_string()));
    }

    // Match boolean key-value pairs: key: true/false
    for cap in BOOL_RE.captures_iter(content) {
        let val = &cap[2] == "true";
        meta.insert(cap[1].to_string(), Value::Bool(val));
    }

    // Match number key-value pairs: key: 123
    for cap in NUM_RE.captures_iter(content) {
        if let Ok(n) = cap[2].parse::<f64>() {
            if let Some(num) = serde_json::Number::from_f64(n) {
                meta.insert(cap[1].to_string(), Value::Number(num));
            }
        }
    }

    // Try to extract exports.X = "Y" pattern
    for cap in EXPORTS_RE.captures_iter(content) {
        meta.entry(cap[1].to_string())
            .or_insert_with(|| Value::String(cap[2].to_string()));
    }

    meta
}

/// Extract a human-readable description from hook metadata or comments.
pub fn extract_hook_description(content: &str, meta: &HashMap<String, Value>) -> Option<String> {
    // Check parsed metadata first
    for key in &["description", "desc", "name"] {
        if let Some(Value::String(s)) = meta.get(*key) {
            return Some(s.clone());
        }
    }

    // Try to find a leading comment block
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("//") {
            let comment = trimmed.trim_start_matches('/').trim();
            if !comment.is_empty() && comment.len() > 5 {
                return Some(comment.to_string());
            }
        }
        if trimmed.starts_with("/*") {
            let comment = trimmed
                .trim_start_matches("/*")
                .trim_end_matches("*/")
                .trim();
            if !comment.is_empty() {
                return Some(comment.to_string());
            }
        }
        // Stop looking after first non-comment, non-empty line
        if !trimmed.is_empty() && !trimmed.starts_with("//") && !trimmed.starts_with("/*") {
            break;
        }
    }

    None
}
