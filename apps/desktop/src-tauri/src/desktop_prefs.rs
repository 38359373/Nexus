//! Persisted desktop preferences (tray behaviour).
//!
//! Stored as JSON in the Tauri app-config directory
//! (`desktop-settings.json`). No platform-specific paths are hardcoded here:
//! the caller resolves the directory through Tauri's path API, which maps to
//! `%APPDATA%` on Windows, `~/Library/Application Support` on macOS and
//! `$XDG_CONFIG_HOME`/`~/.config` on Linux.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DesktopPrefs {
    /// Hide to tray instead of quitting when the main window is closed.
    #[serde(default = "default_true")]
    pub close_to_tray: bool,
    /// Hide to tray when the main window is minimized.
    #[serde(default = "default_true")]
    pub minimize_to_tray: bool,
    /// Whether the one-time "still running in tray" notice was shown.
    #[serde(default)]
    pub first_hide_notified: bool,
}

fn default_true() -> bool {
    true
}

impl Default for DesktopPrefs {
    fn default() -> Self {
        Self {
            close_to_tray: true,
            minimize_to_tray: true,
            first_hide_notified: false,
        }
    }
}

/// Preferences plus the file they persist to.
pub struct PrefsStore {
    path: PathBuf,
    pub prefs: DesktopPrefs,
}

impl PrefsStore {
    pub fn load(dir: PathBuf) -> Self {
        let path = dir.join("desktop-settings.json");
        let prefs = std::fs::read_to_string(&path)
            .ok()
            .and_then(|text| serde_json::from_str::<DesktopPrefs>(&text).ok())
            .unwrap_or_default();
        Self { path, prefs }
    }

    pub fn save(&self) -> Result<(), String> {
        if let Some(parent) = self.path.parent() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let text = serde_json::to_string_pretty(&self.prefs).map_err(|e| e.to_string())?;
        // Write-then-rename so a crash mid-write cannot corrupt the file.
        let tmp = self.path.with_extension("json.tmp");
        std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, &self.path).map_err(|e| e.to_string())
    }

    pub fn path(&self) -> &PathBuf {
        &self.path
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_close_and_minimize_to_tray() {
        let prefs = DesktopPrefs::default();
        assert!(prefs.close_to_tray);
        assert!(prefs.minimize_to_tray);
        assert!(!prefs.first_hide_notified);
    }

    #[test]
    fn missing_fields_fall_back_to_defaults() {
        let prefs: DesktopPrefs = serde_json::from_str("{}").unwrap();
        assert!(prefs.close_to_tray);
        let prefs: DesktopPrefs =
            serde_json::from_str(r#"{"close_to_tray":false}"#).unwrap();
        assert!(!prefs.close_to_tray);
        assert!(prefs.minimize_to_tray);
    }

    #[test]
    fn round_trips_through_disk() {
        let dir = std::env::temp_dir().join(format!(
            "nexus-prefs-test-{}",
            std::process::id()
        ));
        let mut store = PrefsStore::load(dir.clone());
        store.prefs.close_to_tray = false;
        store.prefs.first_hide_notified = true;
        store.save().unwrap();
        let reloaded = PrefsStore::load(dir.clone());
        assert!(!reloaded.prefs.close_to_tray);
        assert!(reloaded.prefs.first_hide_notified);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
