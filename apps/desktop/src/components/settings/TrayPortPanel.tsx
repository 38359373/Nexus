import React, { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";

interface DesktopPrefs {
  close_to_tray: boolean;
  minimize_to_tray: boolean;
  first_hide_notified: boolean;
}

interface PortStatus {
  port: number;
  label: string;
  state: "free" | "owned" | "occupied" | "unknown";
  pid: number | null;
  process_name: string | null;
  process_path: string | null;
  detail: string;
}

const STATE_TEXT: Record<PortStatus["state"], { zh: string; en: string; cls: string }> = {
  free: { zh: "空闲", en: "Free", cls: "text-[var(--success)]" },
  owned: { zh: "Nexus 服务占用（正常）", en: "Held by Nexus (expected)", cls: "text-[var(--success)]" },
  occupied: { zh: "被其他进程占用", en: "Held by another process", cls: "text-red-500" },
  unknown: { zh: "无法识别占用者", en: "Owner unknown", cls: "text-amber-500" },
};

/**
 * Tray behaviour toggles + port occupancy diagnostics (8787 bridge /
 * 18080 core). Rendered inside Settings -> Advanced. All state comes from
 * the Rust supervisor commands; nothing here is mocked.
 */
export const TrayPortPanel: React.FC<{ isZh: boolean }> = ({ isZh }) => {
  const [prefs, setPrefs] = useState<DesktopPrefs | null>(null);
  const [ports, setPorts] = useState<PortStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [killTarget, setKillTarget] = useState<PortStatus | null>(null);
  const [killConfirmText, setKillConfirmText] = useState("");
  const [killing, setKilling] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const t = (zh: string, en: string) => (isZh ? zh : en);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [p, list] = await Promise.all([
        invoke<DesktopPrefs>("desktop_get_prefs"),
        invoke<PortStatus[]>("desktop_get_port_diagnostics"),
      ]);
      setPrefs(p);
      setPorts(list);
      setError(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const savePrefs = async (next: DesktopPrefs) => {
    setPrefs(next);
    try {
      const saved = await invoke<DesktopPrefs>("desktop_set_prefs", {
        closeToTray: next.close_to_tray,
        minimizeToTray: next.minimize_to_tray,
      });
      setPrefs(saved);
      setError(null);
    } catch (e) {
      setError(String(e));
      void refresh();
    }
  };

  const handleKill = async () => {
    if (!killTarget || killTarget.pid == null) return;
    if (killConfirmText.trim() !== String(killTarget.pid)) return;
    setKilling(true);
    try {
      const msg = await invoke<string>("desktop_kill_port_owner", {
        port: killTarget.port,
        pid: killTarget.pid,
      });
      setNotice(msg);
      setKillTarget(null);
      setKillConfirmText("");
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setKilling(false);
    }
  };

  const handleRestartServices = async () => {
    setRestarting(true);
    try {
      await invoke("desktop_restart_services");
      setNotice(t("服务重启已开始，稍后刷新端口状态确认。", "Service restart started; refresh port status shortly."));
      setTimeout(() => void refresh(), 4000);
    } catch (e) {
      setError(String(e));
    } finally {
      setRestarting(false);
    }
  };

  return (
    <>
      {/* Tray behaviour */}
      <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4">
        <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
          <Activity className="w-4 h-4 text-theme-primary" />
          <span>{t("托盘与后台运行", "Tray & Background")}</span>
        </div>
        <p className="text-xs text-theme-muted">
          {t(
            "关闭或最小化窗口时隐藏到系统托盘，桥接与本地服务继续在后台运行；从托盘菜单选择 Quit Nexus 才会真正退出。",
            "Closing or minimizing hides Nexus to the system tray while the bridge and local services keep running. Use Quit Nexus in the tray menu to exit for real."
          )}
        </p>
        {prefs ? (
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 text-xs text-theme-secondary">
              <span>{t("关闭窗口时最小化到托盘（默认开启）", "Close to tray instead of quitting (default on)")}</span>
              <input
                type="checkbox"
                checked={prefs.close_to_tray}
                onChange={(e) => void savePrefs({ ...prefs, close_to_tray: e.target.checked })}
                className="accent-[#444347] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-xs text-theme-secondary">
              <span>{t("最小化窗口时隐藏到托盘", "Minimize to tray")}</span>
              <input
                type="checkbox"
                checked={prefs.minimize_to_tray}
                onChange={(e) => void savePrefs({ ...prefs, minimize_to_tray: e.target.checked })}
                className="accent-[#444347] w-4 h-4"
              />
            </label>
          </div>
        ) : (
          <div className="text-xs text-theme-muted flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {t("正在读取托盘设置…", "Loading tray settings…")}
          </div>
        )}
      </div>

      {/* Port diagnostics */}
      <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
            <Activity className="w-4 h-4 text-theme-primary" />
            <span>{t("端口占用诊断", "Port Diagnostics")}</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void handleRestartServices()}
              disabled={restarting}
              className="flex items-center gap-1 px-3 py-1.5 bg-theme-card-muted hover:bg-theme-card-hover text-theme-secondary rounded-lg text-xs font-medium border border-theme-subtle transition disabled:opacity-50"
            >
              {restarting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              <span>{t("重启服务", "Restart services")}</span>
            </button>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 bg-theme-card-muted hover:bg-theme-card-hover text-theme-secondary rounded-lg text-xs font-medium border border-theme-subtle transition disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>{t("刷新", "Refresh")}</span>
            </button>
          </div>
        </div>
        <p className="text-xs text-theme-muted">
          {t(
            "8787 为 MCP Bridge，18080 为本地核心服务。端口由桌面监督进程固定配置，暂不支持改端口；被其他进程占用时可在此确认后结束该进程。",
            "8787 is the MCP Bridge and 18080 is the local core service. Ports are fixed by the desktop supervisor (changing them is not supported yet); if another process holds one, you can end it here after confirmation."
          )}
        </p>
        {error && (
          <div className="flex items-start gap-2 text-xs text-red-500">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span className="break-all">{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-start gap-2 text-xs text-[var(--success)]">
            <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span className="break-all">{notice}</span>
          </div>
        )}
        <div className="space-y-2">
          {ports.map((p) => {
            const state = STATE_TEXT[p.state];
            return (
              <div
                key={p.port}
                className="flex items-start justify-between gap-3 p-3 rounded-lg bg-theme-card-muted border border-theme-subtle"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-theme-primary">
                    {p.label} · 127.0.0.1:{p.port}
                    <span className={`ml-2 font-medium ${state.cls}`}>{isZh ? state.zh : state.en}</span>
                  </div>
                  {(p.pid != null || p.process_name || p.process_path) && (
                    <div className="text-[11px] text-theme-muted mt-1 break-all">
                      {p.process_name ?? t("未知进程", "unknown process")}
                      {p.pid != null ? ` · PID ${p.pid}` : ""}
                      {p.process_path ? ` · ${p.process_path}` : ""}
                    </div>
                  )}
                </div>
                {p.state === "occupied" && p.pid != null && (
                  <button
                    type="button"
                    onClick={() => {
                      setKillTarget(p);
                      setKillConfirmText("");
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-500 border border-red-500/30 hover:bg-red-500/20 transition"
                  >
                    {t("结束占用进程", "Kill process")}
                  </button>
                )}
              </div>
            );
          })}
          {!loading && ports.length === 0 && !error && (
            <div className="text-xs text-theme-muted">{t("暂无端口数据，点击刷新。", "No port data yet; click Refresh.")}</div>
          )}
        </div>
      </div>

      {/* Strong kill confirmation: type the PID */}
      {killTarget && killTarget.pid != null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-theme-card border border-theme-subtle rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
                <AlertTriangle className="w-4 h-4 text-red-500" />
                <span>{t("确认结束占用进程", "Confirm killing process")}</span>
              </div>
              <button
                type="button"
                onClick={() => setKillTarget(null)}
                className="text-theme-muted hover:text-theme-primary"
                aria-label={t("取消", "Cancel")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-theme-muted break-all">
              {t(
                `将强制结束 ${killTarget.process_name ?? "未知进程"}（PID ${killTarget.pid}${killTarget.process_path ? `，${killTarget.process_path}` : ""}），它正占用端口 ${killTarget.port}。未保存的数据可能丢失。后端会再次核对 PID 与端口，系统进程与 Nexus 自身进程会被拒绝。`,
                `This force-kills ${killTarget.process_name ?? "the process"} (PID ${killTarget.pid}${killTarget.process_path ? `, ${killTarget.process_path}` : ""}) holding port ${killTarget.port}. Unsaved data may be lost. The backend re-verifies PID and port, and refuses system and Nexus-owned processes.`
              )}
            </p>
            <div>
              <label className="block text-xs font-medium text-theme-secondary mb-1.5">
                {t(`输入 PID ${killTarget.pid} 以确认`, `Type PID ${killTarget.pid} to confirm`)}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={killConfirmText}
                onChange={(e) => setKillConfirmText(e.target.value)}
                className="w-full bg-theme-input-bg border border-theme-input-border rounded-lg px-3 py-2 text-xs font-mono text-theme-primary focus:outline-none"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setKillTarget(null)}
                className="px-4 py-2 bg-theme-card-muted text-theme-secondary rounded-lg text-xs font-medium border border-theme-subtle"
              >
                {t("取消", "Cancel")}
              </button>
              <button
                type="button"
                disabled={killing || killConfirmText.trim() !== String(killTarget.pid)}
                onClick={() => void handleKill()}
                className="px-4 py-2 bg-red-500 text-white rounded-lg text-xs font-semibold disabled:opacity-40"
              >
                {killing ? t("正在结束…", "Killing…") : t("确认结束进程", "Kill process")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
