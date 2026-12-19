//! Cross-platform TCP port occupancy diagnostics.
//!
//! A port is probed with a real `TcpListener` bind on loopback. When the
//! bind fails, the listening process is identified with the platform's own
//! tooling behind `cfg` gates:
//! - Windows: `netstat -ano -p TCP`, then PowerShell CIM for name/path
//!   (falling back to `tasklist` for the name).
//! - macOS / Linux: `lsof -nP -iTCP:<port> -sTCP:LISTEN`, with `ss -tlnp`
//!   as a Linux fallback when `lsof` is unavailable.
//!
//! Killing is deliberately conservative: the caller must have confirmed in
//! the UI, and this module re-verifies that the PID still listens on the
//! port, and refuses system PIDs, our own PID and PIDs owned by Nexus.

use serde::{Deserialize, Serialize};
use std::net::TcpListener;
use std::process::Command;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum PortState {
    Free,
    Owned,
    Occupied,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortStatus {
    pub port: u16,
    pub label: String,
    pub state: PortState,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
    pub process_path: Option<String>,
    pub detail: String,
}

fn run_capture(program: &str, args: &[&str]) -> Option<String> {
    let mut cmd = Command::new(program);
    cmd.args(args);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);
    let out = cmd.output().ok()?;
    Some(String::from_utf8_lossy(&out.stdout).to_string())
}

/// Parse `netstat -ano -p TCP` output; returns the PID listening on `port`.
pub fn parse_netstat(text: &str, port: u16) -> Option<u32> {
    let suffix = format!(":{port}");
    for line in text.lines() {
        let cols: Vec<&str> = line.split_whitespace().collect();
        // Proto  LocalAddress  ForeignAddress  State  PID
        if cols.len() >= 5
            && cols[0].eq_ignore_ascii_case("TCP")
            && cols[1].ends_with(&suffix)
            && cols[3].eq_ignore_ascii_case("LISTENING")
        {
            if let Ok(pid) = cols[4].parse::<u32>() {
                return Some(pid);
            }
        }
    }
    None
}

/// Parse `lsof -Fpcn` field output; returns (pid, command name).
pub fn parse_lsof(text: &str) -> Option<(u32, Option<String>)> {
    let mut pid: Option<u32> = None;
    let mut name: Option<String> = None;
    for line in text.lines() {
        if let Some(rest) = line.strip_prefix('p') {
            if pid.is_none() {
                pid = rest.trim().parse::<u32>().ok();
            }
        } else if let Some(rest) = line.strip_prefix('c') {
            if name.is_none() && !rest.trim().is_empty() {
                name = Some(rest.trim().to_string());
            }
        }
    }
    pid.map(|p| (p, name))
}

/// Parse `ss -tlnp` output; returns the PID listening on `port`.
pub fn parse_ss(text: &str, port: u16) -> Option<u32> {
    let suffix = format!(":{port}");
    for line in text.lines() {
        if !line.contains(&suffix) {
            continue;
        }
        if let Some(idx) = line.find("pid=") {
            let digits: String = line[idx + 4..]
                .chars()
                .take_while(|c| c.is_ascii_digit())
                .collect();
            if let Ok(pid) = digits.parse::<u32>() {
                return Some(pid);
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn lookup_listener(port: u16) -> Option<(u32, Option<String>, Option<String>)> {
    let text = run_capture("netstat", &["-ano", "-p", "TCP"])?;
    let pid = parse_netstat(&text, port)?;
    // Name + executable path via CIM; fall back to tasklist for the name.
    let script = format!(
        "Get-CimInstance Win32_Process -Filter \"ProcessId={pid}\" | Select-Object Name,ExecutablePath | ConvertTo-Json -Compress"
    );
    let mut name: Option<String> = None;
    let mut path: Option<String> = None;
    if let Some(json) = run_capture(
        "powershell",
        &["-NoProfile", "-NonInteractive", "-Command", &script],
    ) {
        if let Ok(value) = serde_json::from_str::<serde_json::Value>(json.trim()) {
            name = value
                .get("Name")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            path = value
                .get("ExecutablePath")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
        }
    }
    if name.is_none() {
        let filter = format!("PID eq {pid}");
        if let Some(csv) = run_capture(
            "tasklist",
            &["/FI", &filter, "/FO", "CSV", "/NH"],
        ) {
            // "Image Name","PID",...
            let first = csv.lines().next().unwrap_or("");
            let trimmed = first.trim().trim_start_matches('"');
            if let Some(end) = trimmed.find('"') {
                let candidate = &trimmed[..end];
                if !candidate.is_empty() && !candidate.starts_with("INFO") {
                    name = Some(candidate.to_string());
                }
            }
        }
    }
    Some((pid, name, path))
}

#[cfg(not(target_os = "windows"))]
fn lookup_listener(port: u16) -> Option<(u32, Option<String>, Option<String>)> {
    let port_arg = format!("-iTCP:{port}");
    let mut found: Option<(u32, Option<String>)> = run_capture(
        "lsof",
        &["-nP", &port_arg, "-sTCP:LISTEN", "-Fpcn"],
    )
    .and_then(|text| parse_lsof(&text));

    #[cfg(target_os = "linux")]
    if found.is_none() {
        if let Some(text) = run_capture("ss", &["-tlnp"]) {
            if let Some(pid) = parse_ss(&text, port) {
                found = Some((pid, None));
            }
        }
    }

    let (pid, mut name) = found?;
    let mut path: Option<String> = None;
    #[cfg(target_os = "linux")]
    {
        if let Ok(exe) = std::fs::read_link(format!("/proc/{pid}/exe")) {
            path = Some(exe.to_string_lossy().to_string());
            if name.is_none() {
                name = exe
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string());
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        let pid_arg = pid.to_string();
        if let Some(comm) = run_capture("ps", &["-p", &pid_arg, "-o", "comm="]) {
            let comm = comm.trim().to_string();
            if !comm.is_empty() {
                if name.is_none() {
                    name = Some(
                        comm.rsplit('/')
                            .next()
                            .unwrap_or(&comm)
                            .to_string(),
                    );
                }
                path = Some(comm);
            }
        }
    }
    Some((pid, name, path))
}

/// Diagnose one port. `owned_pids` are child PIDs Nexus itself spawned
/// (server / runner / bridge) plus, implicitly, this process.
pub fn check_port(port: u16, label: &str, owned_pids: &[u32]) -> PortStatus {
    match TcpListener::bind(("127.0.0.1", port)) {
        Ok(listener) => {
            drop(listener);
            PortStatus {
                port,
                label: label.to_string(),
                state: PortState::Free,
                pid: None,
                process_name: None,
                process_path: None,
                detail: format!("127.0.0.1:{port} is free"),
            }
        }
        Err(bind_err) => match lookup_listener(port) {
            Some((pid, name, path)) => {
                let owned = pid == std::process::id() || owned_pids.contains(&pid);
                PortStatus {
                    port,
                    label: label.to_string(),
                    state: if owned {
                        PortState::Owned
                    } else {
                        PortState::Occupied
                    },
                    pid: Some(pid),
                    process_name: name.clone(),
                    process_path: path,
                    detail: if owned {
                        format!(
                            "127.0.0.1:{port} is held by Nexus ({}, PID {pid})",
                            name.as_deref().unwrap_or("unknown")
                        )
                    } else {
                        format!(
                            "127.0.0.1:{port} is held by another process ({}, PID {pid})",
                            name.as_deref().unwrap_or("unknown")
                        )
                    },
                }
            }
            None => PortStatus {
                port,
                label: label.to_string(),
                state: PortState::Unknown,
                pid: None,
                process_name: None,
                process_path: None,
                detail: format!(
                    "127.0.0.1:{port} cannot be bound ({bind_err}) and the owner could not be identified"
                ),
            },
        },
    }
}

fn is_system_pid(pid: u32) -> bool {
    #[cfg(target_os = "windows")]
    {
        // 0 = System Idle, 4 = System.
        pid == 0 || pid == 4
    }
    #[cfg(not(target_os = "windows"))]
    {
        pid <= 1
    }
}

/// Kill the process listening on `port`, after re-verifying identity.
/// Refuses system PIDs, our own PID and Nexus-owned child PIDs.
pub fn kill_port_owner(port: u16, expected_pid: u32, owned_pids: &[u32]) -> Result<String, String> {
    if is_system_pid(expected_pid) {
        return Err(format!("Refusing to kill system process PID {expected_pid}"));
    }
    if expected_pid == std::process::id() {
        return Err("Refusing to kill the Nexus desktop process itself".to_string());
    }
    if owned_pids.contains(&expected_pid) {
        return Err(format!(
            "PID {expected_pid} is a Nexus-owned service; use Restart services instead"
        ));
    }
    // Re-verify: the same PID must still be the listener on this port.
    match lookup_listener(port) {
        Some((pid, name, _)) if pid == expected_pid => {
            #[cfg(target_os = "windows")]
            {
                let pid_arg = expected_pid.to_string();
                let mut cmd = Command::new("taskkill");
                cmd.args(["/PID", &pid_arg, "/T", "/F"]);
                cmd.creation_flags(CREATE_NO_WINDOW);
                let status = cmd.status().map_err(|e| e.to_string())?;
                if !status.success() {
                    return Err(format!(
                        "taskkill failed for PID {expected_pid} (exit {:?}); it may need administrator rights",
                        status.code()
                    ));
                }
            }
            #[cfg(not(target_os = "windows"))]
            {
                let pid_arg = expected_pid.to_string();
                let status = Command::new("kill")
                    .args(["-TERM", &pid_arg])
                    .status()
                    .map_err(|e| e.to_string())?;
                if !status.success() {
                    return Err(format!(
                        "kill -TERM failed for PID {expected_pid} (exit {:?})",
                        status.code()
                    ));
                }
            }
            Ok(format!(
                "Terminated {} (PID {expected_pid}) that was holding port {port}",
                name.as_deref().unwrap_or("process")
            ))
        }
        Some((pid, _, _)) => Err(format!(
            "Port {port} is now held by PID {pid}, not {expected_pid}; refresh diagnostics before killing"
        )),
        None => Err(format!(
            "No listener found on port {port} anymore; nothing to kill"
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_netstat_listening_pid() {
        let text = "\r\nActive Connections\r\n\r\n  Proto  Local Address          Foreign Address        State           PID\r\n  TCP    127.0.0.1:18080        0.0.0.0:0              LISTENING       12345\r\n  TCP    127.0.0.1:18080        127.0.0.1:50000        ESTABLISHED     999\r\n  TCP    0.0.0.0:8787           0.0.0.0:0              LISTENING       678\r\n";
        assert_eq!(parse_netstat(text, 18080), Some(12345));
        assert_eq!(parse_netstat(text, 8787), Some(678));
        assert_eq!(parse_netstat(text, 9999), None);
    }

    #[test]
    fn parses_lsof_fields() {
        let text = "p4242\ncnode\nf23\nn127.0.0.1:8787\n";
        assert_eq!(parse_lsof(text), Some((4242, Some("node".to_string()))));
        assert_eq!(parse_lsof(""), None);
    }

    #[test]
    fn parses_ss_pid() {
        let text = "State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process\nLISTEN 0      511        127.0.0.1:18080      0.0.0.0:*     users:((\"node\",pid=31337,fd=18))\n";
        assert_eq!(parse_ss(text, 18080), Some(31337));
        assert_eq!(parse_ss(text, 8787), None);
    }

    #[test]
    fn free_port_reports_free() {
        // Bind port 0 to learn a free port, release it, then diagnose.
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        drop(listener);
        let status = check_port(port, "test", &[]);
        assert_eq!(status.state, PortState::Free);
        assert_eq!(status.pid, None);
    }

    #[test]
    fn held_port_reports_occupied_or_owned() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        // We hold it ourselves, so it must classify as owned, never free.
        let status = check_port(port, "test", &[]);
        assert_eq!(status.state, PortState::Owned);
        assert_eq!(status.pid, Some(std::process::id()));
        drop(listener);
    }

    /// Manual harness against the real machine: run with
    /// `cargo test real_machine_ports -- --ignored --nocapture`.
    /// Expects a Nexus instance holding 8787/18080 (occupied or owned)
    /// and verifies a random free port reports free.
    #[test]
    #[ignore]
    fn real_machine_ports() {
        for port in [8787u16, 18080] {
            let status = check_port(port, "real", &[]);
            println!("{}: {:?}", port, status);
            assert_ne!(status.state, PortState::Free, "port {port} should be held");
            assert!(status.pid.is_some(), "port {port} owner pid expected");
        }
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let free = listener.local_addr().unwrap().port();
        drop(listener);
        assert_eq!(check_port(free, "free", &[]).state, PortState::Free);
    }

    #[test]
    fn kill_refuses_self_and_system() {
        assert!(kill_port_owner(18080, std::process::id(), &[]).is_err());
        #[cfg(target_os = "windows")]
        assert!(kill_port_owner(18080, 4, &[]).is_err());
        #[cfg(not(target_os = "windows"))]
        assert!(kill_port_owner(18080, 1, &[]).is_err());
        assert!(kill_port_owner(18080, 424242, &[424242]).is_err());
    }
}
