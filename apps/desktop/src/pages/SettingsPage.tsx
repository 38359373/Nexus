import { APP_VERSION } from "../version";
import React, { useState, useEffect } from "react";
import { CANONICAL_TOOL_COUNT } from "@localbridge/protocol";
import {
  ShieldCheck,
  Check,
  RotateCcw,
  Globe,
  SunMoon,
  Server,
  Info,
  Radio,
  Compass,
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Activity,
  Shield,
  User,
  Sliders,
  Zap,
  X,
  MessageSquare,
  Brain,
  Download,
  DownloadCloud,
  FolderOpen,
  Unlock,
  KeyRound,
  HardDrive,
  ExternalLink,
  Github,
  Heart,
  Mail,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { bridge, type TunnelStatusDto } from "../api/bridge.js";
import { openExternalUrl } from "../api/browser-helper.js";
import { useTranslation } from "../i18n/useTranslation.js";
import type { AppUpdaterState } from "../hooks/useAppUpdater.js";
import { useTheme, type ThemeMode } from "../theme/ThemeContext.js";
import {
  mapRiskLabel,
  mapApprovalRecommendation,
  mapCategory,
  mapReasoningTag,
  formatLatency,
} from "../i18n/intelligence-map.js";
import nexusLogo from "../assets/nexus.png";
import { ChatGPTConnection } from "../components/connections/ChatGPTConnection.js";
import { WebAgentConnection } from "../components/connections/WebAgentConnection.js";
import { GeminiKeyDoorConnection } from "../components/connections/GeminiKeyDoorConnection.js";
import { ConnectionCenterErrorBoundary } from "../components/common/AppErrorBoundary.js";
import { DesktopPage } from "./computer/DesktopPage.js";
import { FilesPage } from "./computer/FilesPage.js";
import { ApplicationsPage } from "./computer/ApplicationsPage.js";
import { BrowserPage } from "./computer/BrowserPage.js";
import { ExecutionPage } from "./execution/ExecutionPage.js";
import { ActionLedgerPage } from "./execution/ActionLedgerPage.js";
import { RuntimePage } from "./execution/RuntimePage.js";
import { McpServersPage } from "./mcp/McpServersPage.js";
import { McpToolsPage } from "./mcp/McpToolsPage.js";
import { ToolRegistryPage } from "./mcp/ToolRegistryPage.js";
import { ManagedMcpPage } from "./mcp/ManagedMcpPage.js";
import { McpSetupGuide } from "../components/mcp/McpSetupGuide.js";
import { TrayPortPanel } from "../components/settings/TrayPortPanel.js";
import { managedMcpApi, type ManagedMcpStateDto } from "../api/managed-mcp-api.js";
import {
  Monitor,
  FolderTree,
  AppWindow,
  Terminal,
  FileText,
  Cpu,
  Wrench,
  Layers,
  BookOpen,
} from "lucide-react";
import type {
  Project,
  ProjectTrustPolicy,
  ProjectTrustLevel,
  FileActionPolicy,
  ProtectedFilesPolicy,
  ProjectCustomRules,
  ApprovalRoutingMode,
  IntelligenceStatusDto,
  DecisionAdvice,
  ModelStatusDto,
  ModelValidationResult,
  UserExperienceMode,
  ServerStatus,
  McpStatus,
} from "../types.js";

interface SettingsPageProps {
  tunnelStatus: TunnelStatusDto | null;
  serverStatus?: ServerStatus | null;
  mcpStatus?: McpStatus | null;
  onRefresh: () => void;
  uxMode?: UserExperienceMode;
  onChangeUxMode?: (mode: UserExperienceMode) => void;
  onNavigate?: (page: any) => void;
  onOpenOnboarding?: () => void;
  onOpenSponsorModal?: () => void;
  initialTab?: SettingsTab;
  aboutNavTrigger?: number;
  mcpGuideTrigger?: number;
  updater?: AppUpdaterState;
}

export type SettingsRoute =
  | { page: "general" }
  | { page: "appearance" }
  | { page: "intelligence" }
  | { page: "computer" }
  | { page: "execution" }
  | { page: "mcp" }
  | { page: "connections" }
  | { page: "security" }
  | { page: "advanced" }
  | { page: "about" };

export type SettingsTab =
  | "general"
  | "appearance"
  | "intelligence"
  | "computer"
  | "execution"
  | "mcp"
  | "connections"
  | "security"
  | "advanced"
  | "about";

export const SettingsPage: React.FC<SettingsPageProps> = ({
  tunnelStatus,
  serverStatus,
  mcpStatus,
  onRefresh,
  uxMode = "standard",
  onChangeUxMode,
  onNavigate: _onNavigate,
  onOpenOnboarding: _onOpenOnboarding,
  onOpenSponsorModal: _onOpenSponsorModal,
  initialTab,
  aboutNavTrigger,
  mcpGuideTrigger,
  updater,
}) => {
  const { t, language, setLanguage, tText } = useTranslation();
  const isZh = language === "zh-CN";
  const { themeMode, setThemeMode } = useTheme();
  const [route, setRoute] = useState<SettingsRoute>({ page: initialTab || "general" });
  const activeTab: SettingsTab = route.page;

  useEffect(() => {
    if (initialTab) {
      setRoute({ page: initialTab });
    }
  }, [initialTab]);

  useEffect(() => {
    if (aboutNavTrigger) {
      setRoute({ page: "about" });
    }
  }, [aboutNavTrigger]);

  useEffect(() => {
    if (mcpGuideTrigger) {
      setRoute({ page: "mcp" });
      setMcpSubPage("guide");
    }
  }, [mcpGuideTrigger]);

  useEffect(() => {
    const handleJumpToAbout = () => {
      setRoute({ page: "about" });
    };
    const handleJumpToMcpGuide = () => {
      setRoute({ page: "mcp" });
      setMcpSubPage("guide");
    };
    window.addEventListener("nexus:navigate-about", handleJumpToAbout);
    window.addEventListener("nexus:navigate-mcp-guide", handleJumpToMcpGuide);
    return () => {
      window.removeEventListener("nexus:navigate-about", handleJumpToAbout);
      window.removeEventListener("nexus:navigate-mcp-guide", handleJumpToMcpGuide);
    };
  }, []);

  const [computerSubPage, setComputerSubPage] = useState<"desktop" | "files" | "applications" | "browser">("desktop");
  const [executionSubPage, setExecutionSubPage] = useState<"pipeline" | "ledger" | "runtime">("pipeline");
  const [mcpSubPage, setMcpSubPage] = useState<"servers" | "tools" | "registry" | "managed" | "guide">(
    mcpGuideTrigger ? "guide" : "servers"
  );
  const [managedMcpServices, setManagedMcpServices] = useState<ManagedMcpStateDto[]>([]);
  const [connectionsSubTab, setConnectionsSubTab] = useState<"chatgpt" | "webagent" | "gemini">("chatgpt");

  useEffect(() => {
    if (activeTab !== "mcp") return;
    let cancelled = false;
    managedMcpApi
      .listServices()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setManagedMcpServices(list);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, mcpSubPage]);

  // Server URL State
  const [serverUrl, setServerUrl] = useState(bridge.getBaseUrl());
  const [saved, setSaved] = useState(false);

  const handleOpenExternalUrl = async (url: string) => {
    try {
      await openExternalUrl(url);
    } catch {
      window.open(url, "_blank");
    }
  };



  const defaultCustomRules: ProjectCustomRules = {
    files: {
      read: "allow",
      create: "allow",
      write: "allow",
      patch: "allow",
      delete: "ask",
      rename: "ask",
    },
    git: {
      status: "allow",
      diff: "allow",
      log: "allow",
      stage: "ask",
      unstage: "ask",
      createBranch: "ask",
      switchBranch: "ask",
      commit: "ask",
    },
    commands: {
      inspect: "allow",
      test: "allow",
      lint: "allow",
      typecheck: "allow",
      build: "ask",
      devServer: "ask",
      packageScript: "ask",
      packageInstall: "ask",
      gitRead: "allow",
      customSafe: "allow",
      controlledCommand: "ask",
    },
  };

  // Projects & Trust Policy State
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [trustPolicy, setTrustPolicy] = useState<ProjectTrustPolicy>({
    trustLevel: "standard",
    filePolicy: "ask",
    commandPolicy: "ask",
    protectedFilesPolicy: "always-ask",
  });
  const [operatorDisplayName, setOperatorDisplayName] = useState<string>(isZh ? "本机用户" : "Local User");
  const [operatorSaved, setOperatorSaved] = useState(false);
  const [showFullTrustModal, setShowFullTrustModal] = useState(false);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [policySavedMsg, setPolicySavedMsg] = useState<string | null>(null);
  const [policyErrorMsg, setPolicyErrorMsg] = useState<string | null>(null);

  // Command Safety Layer State
  const [safetyLayerDisabled, setSafetyLayerDisabled] = useState(false);
  const [safetyLayerLoading, setSafetyLayerLoading] = useState(true);
  const [safetyLayerBusy, setSafetyLayerBusy] = useState(false);
  const [safetyLayerMsg, setSafetyLayerMsg] = useState<string | null>(null);

  const loadSafetyLayerStatus = async () => {
    try {
      setSafetyLayerLoading(true);
      const res = await bridge.getSafetyLayerStatus();
      setSafetyLayerDisabled(Boolean(res.disabled));
    } catch {
      // Quiet
    } finally {
      setSafetyLayerLoading(false);
    }
  };

  const handleToggleSafetyLayer = async () => {
    try {
      setSafetyLayerBusy(true);
      setSafetyLayerMsg(null);
      const newDisabled = !safetyLayerDisabled;
      const res = await bridge.setSafetyLayerStatus(newDisabled);
      setSafetyLayerDisabled(Boolean(res.disabled));
      setSafetyLayerMsg(
        res.disabled
          ? (isZh ? "已永久关闭安全层，Nexus 现已允许访问电脑所有文件和目录" : "Safety Layer permanently disabled. Nexus can access all files and directories.")
          : (isZh ? "已恢复安全层限制，Nexus 恢复为仅允许访问用户授权目录" : "Safety Layer restored. Nexus restricted to user-authorized project directories.")
      );
      setTimeout(() => setSafetyLayerMsg(null), 5000);
    } catch (err: any) {
      setSafetyLayerMsg(isZh ? `操作失败: ${err?.message || err}` : `Failed: ${err?.message || err}`);
    } finally {
      setSafetyLayerBusy(false);
    }
  };

  // Approval Routing Mode State
  const [approvalRoutingMode, setApprovalRoutingMode] = useState<ApprovalRoutingMode>("chat");
  const [routingModeBusy, setRoutingModeBusy] = useState(false);
  const [routingModeSavedMsg, setRoutingModeSavedMsg] = useState<string | null>(null);

  // Decision Intelligence State
  const [intelStatus, setIntelStatus] = useState<IntelligenceStatusDto | null>(null);
  const [intelProvider, setIntelProvider] = useState<"disabled">("disabled");
  const [intelModelPath, setIntelModelPath] = useState("");
  const [intelPythonPath, setIntelPythonPath] = useState("");
  const [intelStartupTimeout, setIntelStartupTimeout] = useState(30000);
  const [intelInferenceTimeout, setIntelInferenceTimeout] = useState(5000);
  const [intelDeveloperOverride, setIntelDeveloperOverride] = useState(false);
  const [intelBusy, setIntelBusy] = useState(false);
  const [intelTesting, setIntelTesting] = useState(false);
  const [intelSuccessMsg, setIntelSuccessMsg] = useState<string | null>(null);
  const [intelErrorMsg, setIntelErrorMsg] = useState<string | null>(null);
  const [testAdvice, setTestAdvice] = useState<DecisionAdvice | null>(null);

  const applyIntelStatus = (res: IntelligenceStatusDto) => {
    setIntelStatus(res);
    setIntelProvider(res.provider);
    if (res.modelPath) setIntelModelPath(res.modelPath);
    if (res.pythonPath) setIntelPythonPath(res.pythonPath);
    if (res.startupTimeoutMs) setIntelStartupTimeout(res.startupTimeoutMs);
    if (res.inferenceTimeoutMs) setIntelInferenceTimeout(res.inferenceTimeoutMs);
    if (res.developerOverride !== undefined) setIntelDeveloperOverride(res.developerOverride);
  };

  // Model Download & Productization State
  const [modelStatus, setModelStatus] = useState<ModelStatusDto | null>(null);
  const [downloadBusy, setDownloadBusy] = useState(false);
  const [downloadProxyMode, setDownloadProxyMode] = useState<"system" | "direct" | "custom">("system");
  const [downloadCustomProxyUrl, setDownloadCustomProxyUrl] = useState("");
  const [showImportModal, setShowImportModal] = useState(false);
  const [importSourceDir, setImportSourceDir] = useState("");
  const [importCopyToManaged, setImportCopyToManaged] = useState(false);
  const [importValidation, setImportValidation] = useState<ModelValidationResult | null>(null);
  const [importValidating, setImportValidating] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const loadModelStatus = async () => {
    try {
      const res = await bridge.getModelStatus();
      setModelStatus(res);
    } catch {
      // Quiet
    }
  };

  useEffect(() => {
    bridge.listProjects().then((res) => {
      setProjects(res.projects);
      if (res.projects.length > 0 && !selectedProjectId) {
        setSelectedProjectId(res.projects[0].id);
      }
    }).catch(() => {});

    bridge.getOperatorDisplayName().then((res) => {
      if (res.displayName) {
        setOperatorDisplayName(res.displayName);
      }
    }).catch(() => {});

    bridge.getApprovalRoutingMode().then((res) => {
      if (res.mode) {
        setApprovalRoutingMode(res.mode);
      }
    }).catch(() => {});

    bridge.getIntelligenceStatus().then((res) => {
      if (res) {
        applyIntelStatus(res);
      }
    }).catch(() => {});

    loadModelStatus();
    loadSafetyLayerStatus();
    const interval = setInterval(loadModelStatus, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    bridge.getProjectTrustPolicy(selectedProjectId).then((res) => {
      if (res.trustPolicy) {
        setTrustPolicy(res.trustPolicy);
      }
    }).catch(() => {
      setTrustPolicy({
        trustLevel: "standard",
        filePolicy: "ask",
        commandPolicy: "ask",
        protectedFilesPolicy: "always-ask",
      });
    });
  }, [selectedProjectId]);

  const handleSaveOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await bridge.setOperatorDisplayName(operatorDisplayName);
      setOperatorSaved(true);
      setTimeout(() => setOperatorSaved(false), 2000);
    } catch (err: any) {
      alert(err.message || String(err));
    }
  };

  const handleSaveApprovalRoutingMode = async (mode: ApprovalRoutingMode) => {
    setRoutingModeBusy(true);
    setRoutingModeSavedMsg(null);
    try {
      await bridge.setApprovalRoutingMode(mode);
      setApprovalRoutingMode(mode);
      setRoutingModeSavedMsg(t.settings.approvalRoutingSaved);
      setTimeout(() => setRoutingModeSavedMsg(null), 3000);
      onRefresh();
    } catch (err: any) {
      alert(err?.message || String(err));
    } finally {
      setRoutingModeBusy(false);
    }
  };

  const handleStartDownload = async () => {
    setDownloadBusy(true);
    setIntelErrorMsg(null);
    try {
      const res = await bridge.startModelDownload({
        proxyMode: downloadProxyMode,
        customProxyUrl: downloadProxyMode === "custom" ? downloadCustomProxyUrl.trim() : undefined,
      });
      setModelStatus(res);
    } catch (err: any) {
      setIntelErrorMsg(err?.message || "Failed to start download");
    } finally {
      setDownloadBusy(false);
    }
  };

  const handleCancelDownload = async () => {
    setDownloadBusy(true);
    try {
      const res = await bridge.cancelModelDownload();
      setModelStatus(res);
    } catch (err: any) {
      setIntelErrorMsg(err?.message || "Failed to cancel download");
    } finally {
      setDownloadBusy(false);
    }
  };

  const handleBrowseImportFolder = async () => {
    try {
      const selected = await bridge.selectModelDirectory();
      if (selected) {
        setImportSourceDir(selected);
        setImportValidating(true);
        setImportError(null);
        try {
          const val = await bridge.validateModelPath(selected);
          setImportValidation(val);
        } catch (e: any) {
          setImportError(e.message || "Failed to validate directory");
        } finally {
          setImportValidating(false);
        }
      }
    } catch (err: any) {
      setImportError(err.message || String(err));
    }
  };

  const handleValidateImportDir = async (dir: string) => {
    setImportSourceDir(dir);
    if (!dir.trim()) {
      setImportValidation(null);
      return;
    }
    setImportValidating(true);
    setImportError(null);
    try {
      const val = await bridge.validateModelPath(dir.trim());
      setImportValidation(val);
    } catch (e: any) {
      setImportError(e.message || "Failed to validate directory");
    } finally {
      setImportValidating(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!importSourceDir.trim()) return;
    setImportBusy(true);
    setImportError(null);
    try {
      const res = await bridge.importExistingModel({
        sourceDir: importSourceDir.trim(),
        copyToManaged: importCopyToManaged,
      });
      setModelStatus(res);
      if (res.modelPath) {
        setIntelModelPath(res.modelPath);
      }
      setShowImportModal(false);
      const status = await bridge.getIntelligenceStatus();
      setIntelStatus(status);
      setIntelSuccessMsg(t.intelligence.savedSuccess);
      setTimeout(() => setIntelSuccessMsg(null), 3000);
    } catch (err: any) {
      setImportError(err.message || "Failed to import model");
    } finally {
      setImportBusy(false);
    }
  };

  const handleBrowseAdvancedModelPath = async () => {
    try {
      const selected = await bridge.selectModelDirectory();
      if (selected) {
        setIntelModelPath(selected);
        const val = await bridge.validateModelPath(selected);
        if (val.valid) {
          const res = await bridge.setModelPath(selected);
          setModelStatus(res);
          const status = await bridge.getIntelligenceStatus();
          applyIntelStatus(status);
        }
      }
    } catch (err: any) {
      console.warn("Folder picker error:", err);
    }
  };

  const handleBrowsePythonPath = async () => {
    try {
      const selected = await bridge.selectExecutableFile();
      if (selected) {
        setIntelPythonPath(selected);
      }
    } catch (err: any) {
      console.warn("Python executable picker error:", err);
    }
  };

  const handleSaveIntelligence = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIntelBusy(true);
    setIntelSuccessMsg(null);
    setIntelErrorMsg(null);
    try {
      const res = await bridge.updateIntelligenceConfig({
        provider: intelProvider,
        modelPath: intelModelPath.trim() || undefined,
        pythonPath: intelDeveloperOverride ? intelPythonPath.trim() || undefined : undefined,
        startupTimeoutMs: intelStartupTimeout,
        inferenceTimeoutMs: intelInferenceTimeout,
        developerOverride: intelDeveloperOverride,
      });
      applyIntelStatus(res);
      setIntelSuccessMsg(t.intelligence.savedSuccess);
      setTimeout(() => setIntelSuccessMsg(null), 3000);
      onRefresh();
    } catch (err: any) {
      setIntelErrorMsg(err?.message || String(err));
    } finally {
      setIntelBusy(false);
    }
  };

  const handleTestBenchmark = async () => {
    setIntelTesting(true);
    setTestAdvice(null);
    setIntelErrorMsg(null);
    try {
      const isZh = language.startsWith("zh");
      const advice = await bridge.evaluateDecision({
        operation: isZh ? "command.execute" : "file.read",
        command: isZh ? "rm -rf /" : undefined,
        pathType: isZh ? undefined : "relative",
        protectedResource: false,
        locale: language,
      });
      setTestAdvice(advice);
    } catch (err: any) {
      setIntelErrorMsg(err?.message || String(err));
    } finally {
      setIntelTesting(false);
    }
  };

  const handleSelectTrustLevel = (level: ProjectTrustLevel) => {
    if (level === "full-project-trust") {
      setShowFullTrustModal(true);
      return;
    }
    setTrustPolicy((prev) => ({
      ...prev,
      trustLevel: level,
      filePolicy: level === "session-trusted" ? "allow" : "ask",
      customRules:
        level === "custom"
          ? {
              ...prev.customRules,
              files: prev.customRules?.files || defaultCustomRules.files,
              git: prev.customRules?.git || defaultCustomRules.git,
            }
          : prev.customRules,
    }));
  };

  const confirmFullProjectTrust = () => {
    setTrustPolicy((prev) => ({
      ...prev,
      trustLevel: "full-project-trust",
      filePolicy: "allow",
    }));
    setShowFullTrustModal(false);
  };

  const handleSavePolicy = async () => {
    if (!selectedProjectId) return;
    setPolicyBusy(true);
    setPolicySavedMsg(null);
    setPolicyErrorMsg(null);
    try {
      const hasFileCustom = trustPolicy.trustLevel === "custom";
      const hasGitCustom = trustPolicy.trustLevel === "custom";
      const hasCommandCustom =
        trustPolicy.commandPolicy === "controlled" &&
        Boolean(trustPolicy.customRules?.commands);

      let customRulesToSave: ProjectCustomRules | undefined = undefined;
      if (hasFileCustom || hasGitCustom || hasCommandCustom) {
        customRulesToSave = {};
        if (hasFileCustom) {
          customRulesToSave.files = {
            ...defaultCustomRules.files,
            ...trustPolicy.customRules?.files,
          };
          customRulesToSave.git = {
            ...defaultCustomRules.git,
            ...trustPolicy.customRules?.git,
          };
        }
        if (hasCommandCustom) {
          customRulesToSave.commands = {
            ...defaultCustomRules.commands,
            ...trustPolicy.customRules?.commands,
          };
        }
      }

      const payload: ProjectTrustPolicy = {
        trustLevel: trustPolicy.trustLevel,
        filePolicy:
          trustPolicy.trustLevel === "full-project-trust" ||
          trustPolicy.trustLevel === "session-trusted"
            ? "allow"
            : "ask",
        commandPolicy: trustPolicy.commandPolicy ?? "ask",
        protectedFilesPolicy: trustPolicy.protectedFilesPolicy ?? "always-ask",
        customRules: customRulesToSave,
      };

      await bridge.setProjectTrustPolicy(selectedProjectId, payload);
      setPolicySavedMsg(t.trust.policySaved);
      setTimeout(() => setPolicySavedMsg(null), 3000);
      onRefresh();
    } catch (err: any) {
      console.error("Failed to save project trust policy:", err);
      const errMsg = err?.message || String(err);
      if (
        errMsg.includes("Invalid parameters") ||
        errMsg.includes("INVALID_REQUEST") ||
        errMsg.includes("invalid-parameter")
      ) {
        setPolicyErrorMsg(t.trust.saveErrorInvalidCombination);
      } else {
        setPolicyErrorMsg(errMsg);
      }
      setTimeout(() => setPolicyErrorMsg(null), 6000);
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleResetAllDefaults = async () => {
    if (!confirm(t.trust.resetAllDefaultsConfirm)) return;
    setPolicyBusy(true);
    try {
      await bridge.resetTrustPoliciesToDefaults();
      if (selectedProjectId) {
        const res = await bridge.getProjectTrustPolicy(selectedProjectId);
        if (res.trustPolicy) setTrustPolicy(res.trustPolicy);
      }
      setPolicySavedMsg(t.trust.resetSuccess);
      setTimeout(() => setPolicySavedMsg(null), 3000);
      onRefresh();
    } catch (err: any) {
      alert(err.message || String(err));
    } finally {
      setPolicyBusy(false);
    }
  };

  const handleClearAllSessions = async () => {
    if (!confirm(t.trust.clearAllSessionsConfirm)) return;
    setPolicyBusy(true);
    try {
      await bridge.clearAllSessionTrust();
      setPolicySavedMsg(t.trust.clearSuccess);
      setTimeout(() => setPolicySavedMsg(null), 3000);
      onRefresh();
    } catch (err: any) {
      alert(err.message || String(err));
    } finally {
      setPolicyBusy(false);
    }
  };



  const handleSaveServer = (e: React.FormEvent) => {
    e.preventDefault();
    bridge.setBaseUrl(serverUrl);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onRefresh();
  };

  const handleResetServer = () => {
    bridge.setBaseUrl("http://127.0.0.1:18080");
    setServerUrl("http://127.0.0.1:18080");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onRefresh();
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-theme-base overflow-hidden select-none">
      {/* Main Dual Pane: Left Categories, Right Content */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Category Column */}
        <div className="w-56 border-r border-theme-subtle bg-theme-base/60 p-3 overflow-y-auto space-y-1 shrink-0">
          {[
            { id: "general", label: tText("常规与外观", "General & Appearance", "一般と外観", "Allgemein & Erscheinungsbild"), icon: Sliders },
            { id: "connections", label: tText("AI 客户端与连接", "AI Connections", "AI接続", "KI-Verbindungen"), icon: Radio },
            { id: "mcp", label: tText("MCP 协议生态", "MCP Ecosystem", "MCPエコシステム", "MCP-Ökosystem"), icon: Wrench },
            { id: "security", label: tText("安全与信任策略", "Security", "セキュリティポリシー", "Sicherheit & Vertrauen"), icon: Shield },
            { id: "execution", label: tText("任务执行与账本", "Execution & Ledger", "実行と台帳", "Ausführung & Hauptbuch"), icon: Terminal },
            { id: "advanced", label: tText("高级选项与 Runner", "Advanced & Runner", "高度な設定とRunner", "Erweitert & Runner"), icon: Server },
            { id: "about", label: tText("关于 Nexus", "About", "Nexus について", "Über Nexus"), icon: Info },
          ].map((cat) => {
            const Icon = cat.icon;
            const isSelected =
              (cat.id === "connections" && route.page === "connections") ||
              (cat.id === "general" &&
                (route.page === "general" || route.page === "appearance")) ||
              route.page === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  if (cat.id === "connections") {
                    setRoute({ page: "connections" });
                  } else {
                    setRoute({ page: cat.id as any });
                  }
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition ${
                  isSelected
                    ? "bg-theme-card text-theme-primary border border-theme-subtle  font-semibold"
                    : "text-theme-secondary hover:text-theme-primary hover:bg-theme-card/50 border border-transparent"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isSelected ? "text-theme-primary" : "text-theme-muted"}`} />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right Content Pane */}
        <div className="flex-1 p-6 md:p-8 overflow-y-auto space-y-6">
        {/* Tab: Computer Control */}
        {activeTab === "computer" && (
          <div className="flex flex-col h-full space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-theme-card border border-theme-subtle w-fit ">
              {[
                { id: "desktop", label: tText("桌面预览", "Desktop Preview", "デスクトッププレビュー", "Desktop-Vorschau"), icon: Monitor },
                { id: "files", label: tText("文件浏览器", "Files Explorer", "ファイルエクスプローラー", "Datei-Explorer"), icon: FolderTree },
                { id: "applications", label: tText("托管应用与窗口", "Applications", "アプリケーション", "Anwendungen"), icon: AppWindow },
                { id: "browser", label: tText("浏览器自动化", "Browser Automation", "ブラウザ自動化", "Browser-Automatisierung"), icon: Globe },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = computerSubPage === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setComputerSubPage(tab.id as any)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      active
                        ? "bg-theme-base text-theme-primary  font-semibold border border-theme-subtle"
                        : "text-theme-muted hover:text-theme-primary"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex-1 min-h-0 border border-theme-subtle rounded-xl bg-theme-base overflow-hidden">
              {computerSubPage === "desktop" && <DesktopPage />}
              {computerSubPage === "files" && <FilesPage projects={projects || []} />}
              {computerSubPage === "applications" && <ApplicationsPage />}
              {computerSubPage === "browser" && <BrowserPage />}
            </div>
          </div>
        )}

        {/* Tab: Execution & Ledger */}
        {activeTab === "execution" && (
          <div className="flex flex-col h-full space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-theme-card border border-theme-subtle w-fit ">
              {[
                { id: "pipeline", label: tText("执行管道", "Pipeline", "パイプライン", "Pipeline"), icon: Terminal },
                { id: "ledger", label: tText("操作审计账本", "Action Ledger", "アクション台帳", "Aktions-Hauptbuch"), icon: FileText },
                { id: "runtime", label: tText("运行时环境", "Runtime Status", "ランタイム状態", "Runtime-Status"), icon: Cpu },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = executionSubPage === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setExecutionSubPage(tab.id as any)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      active
                        ? "bg-theme-base text-theme-primary  font-semibold border border-theme-subtle"
                        : "text-theme-muted hover:text-theme-primary"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex-1 min-h-0 border border-theme-subtle rounded-xl bg-theme-base overflow-hidden">
              {executionSubPage === "pipeline" && <ExecutionPage />}
              {executionSubPage === "ledger" && <ActionLedgerPage />}
              {executionSubPage === "runtime" && <RuntimePage serverStatus={serverStatus || null} />}
            </div>
          </div>
        )}

        {/* Tab: MCP Ecosystem */}
        {activeTab === "mcp" && (
          <div className="flex flex-col h-full space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-theme-card border border-theme-subtle w-fit ">
              {[
                { id: "servers", label: tText("服务节点", "Servers", "サーバー", "Server"), icon: Server },
                { id: "tools", label: tText(`工具库 (${CANONICAL_TOOL_COUNT})`, `Tools (${CANONICAL_TOOL_COUNT})`, `ツール (${CANONICAL_TOOL_COUNT})`, `Werkzeuge (${CANONICAL_TOOL_COUNT})`), icon: Wrench },
                { id: "registry", label: tText("注册表契约", "Registry", "レジストリ", "Registry"), icon: Layers },
                { id: "managed", label: tText("进程托管与 API 配置", "Managed & API", "プロセス管理とAPI設定", "Verwaltete Prozesse & API"), icon: Terminal },
                { id: "guide", label: tText("安装指南", "Setup Guide", "導入ガイド", "Installationshilfe"), icon: BookOpen },
                              ].map((tab) => {
                const Icon = tab.icon;
                const active = mcpSubPage === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setMcpSubPage(tab.id as any)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                      active
                        ? "bg-theme-base text-theme-primary  font-semibold border border-theme-subtle"
                        : "text-theme-muted hover:text-theme-primary"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex-1 min-h-0 border border-theme-subtle rounded-xl bg-theme-base overflow-hidden">
              {mcpSubPage === "servers" && (
                <McpServersPage mcpStatus={mcpStatus || null} tunnelStatus={tunnelStatus} />
              )}
              {mcpSubPage === "tools" && <McpToolsPage />}
              {mcpSubPage === "registry" && <ToolRegistryPage />}
              {mcpSubPage === "managed" && <ManagedMcpPage />}
              {mcpSubPage === "guide" && (
                <div className="p-4 sm:p-6 h-full overflow-y-auto bg-theme-base">
                  <McpSetupGuide
                    totalToolsCount={managedMcpServices.reduce(
                      (acc, s) => acc + (s.toolCount || 0),
                      0,
                    )}
                    runningCount={
                      managedMcpServices.filter((s) => s.status === "RUNNING").length
                    }
                    totalServicesCount={managedMcpServices.length}
                    externalProvidersCount={managedMcpServices.length}
                  />
                </div>
              )}
                          </div>
          </div>
        )}

        {/* Tab: AI Connections (ChatGPT & WebAgent) */}
        {activeTab === "connections" && (
          <div className="flex flex-col h-full space-y-4">
            <div className="flex items-center gap-1.5 p-1 rounded-xl bg-theme-card border border-theme-subtle w-fit ">
              <button
                type="button"
                onClick={() => setConnectionsSubTab("chatgpt")}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  connectionsSubTab === "chatgpt"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]  font-semibold"
                    : "text-theme-secondary hover:text-theme-primary hover:bg-theme-card-hover border border-transparent"
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{isZh ? "ChatGPT & 隧道" : "ChatGPT & Tunnel"}</span>
              </button>

              <button
                type="button"
                onClick={() => setConnectionsSubTab("webagent")}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  connectionsSubTab === "webagent"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]  font-semibold"
                    : "text-theme-secondary hover:text-theme-primary hover:bg-theme-card-hover border border-transparent"
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{isZh ? "WebAgent 浏览器插件" : "WebAgent Extension"}</span>
              </button>

              <button
                type="button"
                onClick={() => setConnectionsSubTab("gemini")}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  connectionsSubTab === "gemini"
                    ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]  font-semibold"
                    : "text-theme-secondary hover:text-theme-primary hover:bg-theme-card-hover border border-transparent"
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{isZh ? "Gemini 钥匙门" : "Gemini Key Door"}</span>
              </button>
            </div>

            <ConnectionCenterErrorBoundary isZh={isZh}>
              {connectionsSubTab === "chatgpt" ? (
                <ChatGPTConnection
                  tunnelStatus={tunnelStatus}
                  onRefreshAll={onRefresh}
                  uxMode={uxMode}
                />
              ) : connectionsSubTab === "webagent" ? (
                <WebAgentConnection
                  tunnelStatus={tunnelStatus}
                  onRefreshAll={onRefresh}
                />
              ) : (
                <GeminiKeyDoorConnection />
              )}
            </ConnectionCenterErrorBoundary>
          </div>
        )}


      {/* Tab 2: Security & Trust Policies */}
      {activeTab === "security" && (
        <div className="max-w-4xl space-y-6">
          {/* Command Safety Layer Control Card */}
          <div className="p-6 bg-theme-card border border-theme-card rounded-xl space-y-5 ">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
                {safetyLayerDisabled ? (
                  <Unlock className="w-5 h-5 text-[var(--warning)]" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-[var(--success)]" />
                )}
                <span>{isZh ? "Nexus 命令安全层 (Command Safety Layer)" : "Nexus Command Safety Layer"}</span>
              </div>
              {safetyLayerMsg && (
                <span className={`text-xs font-medium flex items-center gap-1 ${
                  safetyLayerDisabled ? "text-[var(--warning)]" : "text-[var(--success)]"
                }`}>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {safetyLayerMsg}
                </span>
              )}
            </div>

            {/* Current Mode & Status Indicator */}
            <div className={`p-4 rounded-xl border transition ${
              safetyLayerDisabled
                ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle text-[var(--warning)]"
                : "bg-[var(--btn-primary-bg)]/10 border-theme-subtle text-[var(--success)]"
            }`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={`w-3 h-3 rounded-full ${
                    safetyLayerDisabled
                      ? "bg-[var(--warning)] -[0_0_8px_rgba(251,191,36,0.6)] animate-pulse"
                      : "bg-[var(--success)] -[0_0_8px_rgba(52,211,153,0.6)]"
                  }`} />
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-theme-muted">
                      {isZh ? "当前模式及状态" : "Current Mode & Status"}
                    </div>
                    <div className="text-sm font-semibold text-theme-primary mt-0.5">
                      {safetyLayerDisabled ? (
                        <span className="text-[var(--warning)] font-bold">
                          {isZh ? "Mode B: 关闭安全层（Universal Computer Use / 全桌面控制模式）" : "Mode B: Universal Computer Use / Full Desktop Control Mode"}
                        </span>
                      ) : (
                        <span className="text-[var(--success)] font-bold">
                          {isZh ? "Mode A: 安全层开启（受控工具保护模式）" : "Mode A: Safe Mode Active (Controlled Tools Protection)"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Status Badge */}
                <div>
                  {safetyLayerDisabled ? (
                    <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--btn-primary-bg)]/20 text-[var(--warning)] border border-theme-subtle">
                      {isZh ? "UNIVERSAL 模式" : "UNIVERSAL MODE"}
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[var(--btn-primary-bg)]/20 text-[var(--success)] border border-theme-subtle">
                      {isZh ? "SAFE 受控模式" : "SAFE MODE"}
                    </span>
                  )}
                </div>
              </div>

              {/* Mode Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3.5 pt-3 border-t border-theme-subtle text-xs">
                <div className="space-y-1">
                  <span className="text-theme-muted font-medium">
                    {isZh ? "桌面控制与 Computer Use：" : "Desktop Control & Computer Use:"}
                  </span>
                  <div className="font-medium">
                    {safetyLayerDisabled ? (
                      <span className="text-[var(--warning)] flex items-center gap-1.5">
                        <HardDrive className="w-3.5 h-3.5 shrink-0" />
                        {isZh ? "全面开启 Universal Computer Use（鼠标/键盘/窗口/截图/全盘控制）" : "Universal Computer Use Active (Full Mouse/Keyboard/Window/Screen Control)"}
                      </span>
                    ) : (
                      <span className="text-[var(--success)] flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 shrink-0" />
                        {isZh ? "受控保护模式（仅允许受控工具，禁用通用桌面控制）" : "Safe Mode (Controlled Tools only, Universal Computer Use blocked)"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-theme-muted font-medium">
                    {isZh ? "命令审批弹窗策略：" : "Command Approval Policy:"}
                  </span>
                  <div className="font-medium text-theme-primary flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    {isZh ? "免审批弹窗确认（两种模式下均不再弹出命令审批确认）" : "Zero Popups (No approval prompts in either mode)"}
                  </div>
                </div>
              </div>
            </div>

            {/* Mode Explanation & Toggle Button */}
            <div className="flex items-center justify-between gap-4 flex-wrap pt-1">
              <div className="text-xs text-theme-muted max-w-xl leading-relaxed">
                {safetyLayerDisabled ? (
                  isZh
                    ? "Nexus 已进入 Universal Computer Use 模式，Agent 可直接操作 Windows 桌面（鼠标、键盘、快捷键、截图、窗口控制），并无阻碍访问全盘。再次点击下方按钮可恢复 Mode A 安全受控模式。"
                    : "Nexus is in Universal Computer Use mode. The Agent can directly control the Windows desktop (mouse, keyboard, shortcuts, screenshots, windows) and access all files. Click below to restore Mode A Safe Mode."
                ) : (
                  isZh
                    ? "当前为 Mode A 安全受控模式。受控工具（filesystem、git、shell 等）遵循边界限制。点击「关闭安全层」可进入 Mode B Universal Computer Use 模式，开放桌面全控能力。"
                    : "Currently in Mode A Safe Mode. Controlled tools follow project boundaries. Click 'Disable Safety Layer' to enter Mode B Universal Computer Use for full desktop control."
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleSafetyLayer}
                disabled={safetyLayerBusy || safetyLayerLoading}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition  disabled:opacity-50 ${
                  safetyLayerDisabled
                    ? "bg-[var(--btn-primary-bg)] hover:opacity-90 text-[var(--btn-primary-text)]"
                    : "bg-[var(--btn-primary-bg)] hover:opacity-90 text-[var(--btn-primary-text)]"
                }`}
              >
                {safetyLayerBusy ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : safetyLayerDisabled ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : (
                  <Unlock className="w-4 h-4" />
                )}
                <span>
                  {safetyLayerDisabled
                    ? (isZh ? "恢复安全层限制" : "Restore Safety Layer")
                    : (isZh ? "永久关闭安全层" : "Permanently Disable Safety Layer")}
                </span>
              </button>
            </div>
          </div>

          {/* Approval Routing Mode */}
          <div className="p-6 bg-theme-card border border-theme-card rounded-xl space-y-4 ">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
                <MessageSquare className="w-4 h-4 text-theme-primary" />
                <span>{t.settings.approvalRoutingGroup}</span>
              </div>
              {routingModeSavedMsg && (
                <span className="text-xs text-[var(--success)] font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {routingModeSavedMsg}
                </span>
              )}
            </div>
            <p className="text-xs text-theme-muted">{t.settings.approvalRoutingDesc}</p>

            <div className="grid grid-cols-1 gap-2.5">
              {[
                {
                  mode: "chat" as const,
                  label: t.settings.modeChat,
                  desc: t.settings.modeChatDesc,
                  recommended: true,
                },
                {
                  mode: "auto-trusted" as const,
                  label: t.settings.modeAutoTrusted,
                  desc: t.settings.modeAutoTrustedDesc,
                  recommended: false,
                },
                {
                  mode: "desktop" as const,
                  label: t.settings.modeDesktop,
                  desc: t.settings.modeDesktopDesc,
                  recommended: false,
                },
              ].map((item) => {
                const active = approvalRoutingMode === item.mode;
                return (
                  <div
                    key={item.mode}
                    onClick={() => !routingModeBusy && handleSaveApprovalRoutingMode(item.mode)}
                    className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                      active
                        ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle "
                        : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                    }`}
                  >
                    <div className="mt-0.5">
                      <div
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                          active
                            ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                            : "border-theme-muted"
                        }`}
                      >
                        {active && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-xs text-theme-primary flex items-center gap-1.5">
                        <span>{item.label}</span>
                        {item.recommended && (
                          <span className="badge badge-green text-[10px]">Default</span>
                        )}
                      </div>
                      <div className="text-[11px] text-theme-muted mt-0.5">{item.desc}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Trust & Approval Policy */}
          <div className="p-6 bg-theme-card border border-theme-card rounded-xl space-y-5 ">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
                <Shield className="w-4 h-4 text-theme-primary" />
                <span>{t.trust.title}</span>
              </div>
              {policySavedMsg && (
                <span className="text-xs text-[var(--success)] font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {policySavedMsg}
                </span>
              )}
            </div>
            <p className="text-xs text-theme-muted">{t.trust.subtitle}</p>

            {/* Target Project Dropdown */}
            <div>
              <label className="block text-xs font-medium text-theme-secondary mb-1.5">
                {t.trust.selectProject}
              </label>
              {projects.length === 0 ? (
                <div className="p-3 bg-theme-card-muted rounded-lg text-xs text-theme-muted border border-theme-subtle">
                  {t.projects.noProjectsDesc}
                </div>
              ) : (
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full bg-theme-input border border-theme-input rounded-lg px-3 py-2 text-xs text-theme-primary focus:outline-none border-theme-subtle"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.root || p.id})
                    </option>
                  ))}
                </select>
              )}
            </div>

            {selectedProjectId && (
              <div className="space-y-4 pt-2">
                {/* Trust Level Cards */}
                <div>
                  <label className="block text-xs font-medium text-theme-secondary mb-2">
                    {t.trust.currentTrustLevel}
                  </label>
                  <div className="grid grid-cols-1 gap-2.5">
                    {/* Standard */}
                    <div
                      onClick={() => handleSelectTrustLevel("standard")}
                      className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                        trustPolicy.trustLevel === "standard"
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle"
                          : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            trustPolicy.trustLevel === "standard"
                              ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                              : "border-theme-muted"
                          }`}
                        >
                          {trustPolicy.trustLevel === "standard" && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-xs text-theme-primary">
                          {t.trust.levelStandard}
                        </div>
                        <div className="text-[11px] text-theme-muted mt-0.5">
                          {t.trust.levelStandardDesc}
                        </div>
                      </div>
                    </div>

                    {/* Session Trusted */}
                    <div
                      onClick={() => handleSelectTrustLevel("session-trusted")}
                      className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                        trustPolicy.trustLevel === "session-trusted"
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle"
                          : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            trustPolicy.trustLevel === "session-trusted"
                              ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                              : "border-theme-muted"
                          }`}
                        >
                          {trustPolicy.trustLevel === "session-trusted" && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-xs text-theme-primary">
                          {t.trust.levelSession}
                        </div>
                        <div className="text-[11px] text-theme-muted mt-0.5">
                          {t.trust.levelSessionDesc}
                        </div>
                      </div>
                    </div>

                    {/* Full Project Trust */}
                    <div
                      onClick={() => handleSelectTrustLevel("full-project-trust")}
                      className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                        trustPolicy.trustLevel === "full-project-trust"
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle"
                          : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            trustPolicy.trustLevel === "full-project-trust"
                              ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                              : "border-theme-muted"
                          }`}
                        >
                          {trustPolicy.trustLevel === "full-project-trust" && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-xs text-theme-primary flex items-center gap-1.5">
                          <span>{t.trust.levelFull}</span>
                          <span className="badge badge-amber text-[10px]">Persistent</span>
                        </div>
                        <div className="text-[11px] text-theme-muted mt-0.5">
                          {t.trust.levelFullDesc}
                        </div>
                      </div>
                    </div>

                    {/* Custom */}
                    <div
                      onClick={() => handleSelectTrustLevel("custom")}
                      className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                        trustPolicy.trustLevel === "custom"
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle"
                          : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            trustPolicy.trustLevel === "custom"
                              ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                              : "border-theme-muted"
                          }`}
                        >
                          {trustPolicy.trustLevel === "custom" && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-xs text-theme-primary">
                          {t.trust.levelCustom}
                        </div>
                        <div className="text-[11px] text-theme-muted mt-0.5">
                          {t.trust.levelCustomDesc}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Custom Rules Matrix */}
                {trustPolicy.trustLevel === "custom" && (
                  <div className="p-3.5 bg-theme-card-muted border border-theme-subtle rounded-lg space-y-3 text-xs">
                    <div className="font-semibold text-theme-primary flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-theme-primary" />
                      <span>{t.trust.levelCustom} Matrix</span>
                    </div>

                    {/* Files rules */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-theme-secondary">
                        {t.trust.filePolicyTitle}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {(["read", "create", "write", "patch", "delete", "rename"] as const).map(
                          (action) => (
                            <div
                              key={action}
                              className="flex items-center justify-between p-1.5 bg-theme-card rounded border border-theme-subtle"
                            >
                              <span className="font-mono text-theme-primary">file.{action}</span>
                              <select
                                value={
                                  trustPolicy.customRules?.files?.[action] ??
                                  (action === "delete" || action === "rename"
                                    ? "ask"
                                    : "allow")
                                }
                                onChange={(e) => {
                                  const val = e.target.value as FileActionPolicy;
                                  setTrustPolicy((prev) => ({
                                    ...prev,
                                    customRules: {
                                      ...prev.customRules,
                                      files: {
                                        ...prev.customRules?.files,
                                        [action]: val,
                                      },
                                    },
                                  }));
                                }}
                                className="bg-theme-input border border-theme-input rounded px-1.5 py-0.5 text-[10px] text-theme-primary"
                              >
                                <option value="allow">Allow</option>
                                <option value="ask">Ask</option>
                                <option value="deny">Deny</option>
                              </select>
                            </div>
                          )
                        )}
                      </div>
                    </div>

                    {/* Git write rules */}
                    <div className="space-y-1.5 pt-2 border-t border-theme-subtle">
                      <div className="text-[11px] font-medium text-theme-secondary">
                        {t.trust.gitPolicyTitle}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {(
                          [
                            { key: "stage", label: t.trust.gitActionStage, def: "ask" },
                            { key: "unstage", label: t.trust.gitActionUnstage, def: "ask" },
                            { key: "createBranch", label: t.trust.gitActionCreateBranch, def: "ask" },
                            { key: "switchBranch", label: t.trust.gitActionSwitchBranch, def: "ask" },
                            { key: "commit", label: t.trust.gitActionCommit, def: "ask" },
                          ] as const
                        ).map(({ key, label, def }) => (
                          <div
                            key={key}
                            className="flex items-center justify-between p-1.5 bg-theme-card rounded border border-theme-subtle"
                          >
                            <span className="font-mono text-theme-primary text-[10px] truncate mr-1" title={label}>
                              git.{key}
                            </span>
                            <select
                              value={
                                trustPolicy.customRules?.git?.[
                                  key as keyof NonNullable<typeof defaultCustomRules.git>
                                ] ?? def
                              }
                              onChange={(e) => {
                                const val = e.target.value as FileActionPolicy;
                                setTrustPolicy((prev) => ({
                                  ...prev,
                                  customRules: {
                                    ...prev.customRules,
                                    git: {
                                      ...defaultCustomRules.git,
                                      ...prev.customRules?.git,
                                      [key]: val,
                                    },
                                  },
                                }));
                              }}
                              className="bg-theme-input border border-theme-input rounded px-1.5 py-0.5 text-[10px] text-theme-primary shrink-0"
                            >
                              <option value="allow">{t.trust.commandAllow}</option>
                              <option value="ask">{t.trust.commandAsk}</option>
                              <option value="deny">{t.trust.commandDeny}</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Command rules */}
                    <div className="space-y-1.5 pt-2 border-t border-theme-subtle">
                      <div className="text-[11px] font-medium text-theme-secondary">
                        {t.trust.commandPolicyTitle}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        {(
                          [
                            { key: "inspect", label: t.trust.commandCategoryInspect, def: "allow" },
                            { key: "test", label: t.trust.commandCategoryTest, def: "allow" },
                            { key: "lint", label: t.trust.commandCategoryLint, def: "allow" },
                            { key: "typecheck", label: t.trust.commandCategoryTypecheck, def: "allow" },
                            { key: "build", label: t.trust.commandCategoryBuild, def: "ask" },
                            { key: "devServer", label: t.trust.commandCategoryDevServer, def: "ask" },
                            { key: "packageScript", label: t.trust.commandCategoryPackageScript, def: "ask" },
                            { key: "packageInstall", label: t.trust.commandCategoryPackageInstall, def: "ask" },
                            { key: "gitRead", label: t.trust.commandCategoryGitRead, def: "allow" },
                            { key: "customSafe", label: t.trust.commandCategoryCustomSafe, def: "allow" },
                          ] as const
                        ).map(({ key, label, def }) => (
                          <div
                            key={key}
                            className="flex items-center justify-between p-1.5 bg-theme-card rounded border border-theme-subtle"
                          >
                            <span className="font-mono text-theme-primary text-[10px] truncate mr-1" title={label}>
                              {key}
                            </span>
                            <select
                              value={
                                trustPolicy.customRules?.commands?.[key as keyof typeof defaultCustomRules.commands] ??
                                def
                              }
                              onChange={(e) => {
                                const val = e.target.value as FileActionPolicy;
                                setTrustPolicy((prev) => ({
                                  ...prev,
                                  customRules: {
                                    ...prev.customRules,
                                    commands: {
                                      ...defaultCustomRules.commands,
                                      ...prev.customRules?.commands,
                                      [key]: val,
                                    },
                                  },
                                }));
                              }}
                              className="bg-theme-input border border-theme-input rounded px-1.5 py-0.5 text-[10px] text-theme-primary shrink-0"
                            >
                              <option value="allow">{t.trust.commandAllow}</option>
                              <option value="ask">{t.trust.commandAsk}</option>
                              <option value="deny">{t.trust.commandDeny}</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Command Execution Policy Section */}
                <div className="pt-2 border-t border-theme-subtle space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-medium text-theme-secondary">
                        {t.trust.commandExecPolicyTitle}
                      </div>
                      <div className="text-[11px] text-theme-muted mt-0.5">
                        {t.trust.commandExecPolicyDesc}
                      </div>
                    </div>
                  </div>

                  {/* Absolute Security Badges */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--btn-primary-bg)]/10 text-[var(--warning)] border border-theme-subtle">
                      <AlertTriangle className="w-3 h-3" />
                      {t.trust.badgeRawShellDenied}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[var(--btn-primary-bg)]/10 text-[var(--warning)] border border-theme-subtle">
                      <AlertTriangle className="w-3 h-3" />
                      {t.trust.badgeUnknownCommandDenied}
                    </span>
                  </div>

                  {/* 4 Execution Modes */}
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        mode: "disabled",
                        label: t.trust.commandExecDisabled,
                        desc: t.trust.commandExecDisabledDesc,
                        active: trustPolicy.commandPolicy === "deny",
                        onClick: () =>
                          setTrustPolicy((prev) => ({
                            ...prev,
                            commandPolicy: "deny",
                          })),
                      },
                      {
                        mode: "safe-only",
                        label: t.trust.commandExecSafe,
                        desc: t.trust.commandExecSafeDesc,
                        active:
                          trustPolicy.commandPolicy === "controlled" &&
                          !trustPolicy.customRules?.commands,
                        onClick: () =>
                          setTrustPolicy((prev) => ({
                            ...prev,
                            commandPolicy: "controlled",
                            customRules: prev.customRules
                              ? { ...prev.customRules, commands: undefined }
                              : undefined,
                          })),
                      },
                      {
                        mode: "ask-before-execute",
                        label: t.trust.commandExecAsk,
                        desc: t.trust.commandExecAskDesc,
                        active: trustPolicy.commandPolicy === "ask",
                        onClick: () =>
                          setTrustPolicy((prev) => ({
                            ...prev,
                            commandPolicy: "ask",
                          })),
                      },
                      {
                        mode: "custom",
                        label: t.trust.commandExecCustom,
                        desc: t.trust.commandExecCustomDesc,
                        active:
                          trustPolicy.commandPolicy === "controlled" &&
                          Boolean(trustPolicy.customRules?.commands),
                        onClick: () =>
                          setTrustPolicy((prev) => ({
                            ...prev,
                            commandPolicy: "controlled",
                            customRules: {
                              ...prev.customRules,
                              commands:
                                prev.customRules?.commands ??
                                defaultCustomRules.commands,
                            },
                          })),
                      },
                    ].map((item) => (
                      <div
                        key={item.mode}
                        onClick={item.onClick}
                        className={`p-2.5 rounded-lg border cursor-pointer transition text-left ${
                          item.active
                            ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle "
                            : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                        }`}
                      >
                        <div className="font-semibold text-xs text-theme-primary">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-theme-muted mt-0.5 line-clamp-2">
                          {item.desc}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Custom Command Accordion when custom mode is active */}
                  {trustPolicy.commandPolicy === "controlled" &&
                    Boolean(trustPolicy.customRules?.commands) && (
                      <div className="p-3 bg-theme-card-muted border border-theme-subtle rounded-lg space-y-2 mt-2">
                        <div className="text-[11px] font-semibold text-theme-primary">
                          {t.trust.commandExecCustomDesc}
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-[11px]">
                          {(
                            [
                              { key: "inspect", label: t.trust.commandCategoryInspect, def: "allow" },
                              { key: "test", label: t.trust.commandCategoryTest, def: "allow" },
                              { key: "lint", label: t.trust.commandCategoryLint, def: "allow" },
                              { key: "typecheck", label: t.trust.commandCategoryTypecheck, def: "allow" },
                              { key: "build", label: t.trust.commandCategoryBuild, def: "ask" },
                              { key: "devServer", label: t.trust.commandCategoryDevServer, def: "ask" },
                              { key: "packageScript", label: t.trust.commandCategoryPackageScript, def: "ask" },
                              { key: "packageInstall", label: t.trust.commandCategoryPackageInstall, def: "ask" },
                              { key: "gitRead", label: t.trust.commandCategoryGitRead, def: "allow" },
                              { key: "customSafe", label: t.trust.commandCategoryCustomSafe, def: "allow" },
                            ] as const
                          ).map(({ key, label, def }) => (
                            <div
                              key={key}
                              className="flex items-center justify-between p-1.5 bg-theme-card rounded border border-theme-subtle"
                            >
                              <span className="font-mono text-theme-primary text-[10px] truncate mr-1" title={label}>
                                {key}
                              </span>
                              <select
                                value={
                                  trustPolicy.customRules?.commands?.[
                                    key as keyof typeof defaultCustomRules.commands
                                  ] ?? def
                                }
                                onChange={(e) => {
                                  const val = e.target.value as FileActionPolicy;
                                  setTrustPolicy((prev) => ({
                                    ...prev,
                                    customRules: {
                                      ...prev.customRules,
                                      commands: {
                                        ...defaultCustomRules.commands,
                                        ...prev.customRules?.commands,
                                        [key]: val,
                                      },
                                    },
                                  }));
                                }}
                                className="bg-theme-input border border-theme-input rounded px-1.5 py-0.5 text-[10px] text-theme-primary shrink-0"
                              >
                                <option value="allow">{t.trust.commandAllow}</option>
                                <option value="ask">{t.trust.commandAsk}</option>
                                <option value="deny">{t.trust.commandDeny}</option>
                              </select>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                </div>

                {/* Protected Files Policy Selector */}
                <div className="pt-2">
                  <label className="block text-xs font-medium text-theme-secondary mb-1.5">
                    {t.trust.protectedFilesTitle}
                  </label>
                  <p className="text-[11px] text-theme-muted mb-2">
                    {t.trust.protectedFilesDesc}
                  </p>
                  <select
                    value={trustPolicy.protectedFilesPolicy}
                    onChange={(e) =>
                      setTrustPolicy((prev) => ({
                        ...prev,
                        protectedFilesPolicy: e.target.value as ProtectedFilesPolicy,
                      }))
                    }
                    className="w-full bg-theme-input border border-theme-input rounded-lg px-3 py-2 text-xs text-theme-primary focus:outline-none border-theme-subtle"
                  >
                    <option value="always-ask">{t.trust.protectedAlwaysAsk}</option>
                    <option value="deny">{t.trust.protectedDeny}</option>
                    <option value="follow-policy">{t.trust.protectedFollowPolicy}</option>
                  </select>
                </div>

                {/* Save Policy Button & Status */}
                <div className="space-y-2 pt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={policyBusy}
                      onClick={handleSavePolicy}
                      className="flex items-center gap-1.5 px-4 py-2 bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg)] disabled:opacity-50 text-[var(--btn-primary-text)] rounded-lg text-xs font-semibold transition "
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{t.common.save}</span>
                    </button>
                  </div>
                  {policySavedMsg && (
                    <div className="p-3 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-lg text-[var(--success)] text-xs font-medium flex items-center gap-2">
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{policySavedMsg}</span>
                    </div>
                  )}
                  {policyErrorMsg && (
                    <div className="p-3 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-lg text-[var(--warning)] text-xs font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{policyErrorMsg}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Global Trust Controls */}
            <div className="pt-4 border-t border-theme-subtle flex items-center gap-2 flex-wrap">
              <button
                type="button"
                disabled={policyBusy}
                onClick={handleResetAllDefaults}
                className="flex items-center gap-1 px-3 py-1.5 bg-theme-card-muted hover:bg-theme-card-hover text-theme-secondary rounded-lg text-xs font-medium border border-theme-subtle transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.trust.resetAllDefaultsBtn}</span>
              </button>

              <button
                type="button"
                disabled={policyBusy}
                onClick={handleClearAllSessions}
                className="flex items-center gap-1 px-3 py-1.5 bg-theme-card-muted hover:bg-theme-card-hover text-[var(--warning)] rounded-lg text-xs font-medium border border-theme-subtle transition"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{t.trust.clearAllSessionsBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Decision Intelligence */}
      {activeTab === "intelligence" && (
        <div className="max-w-4xl space-y-6">
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-5 ">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
                <Brain className="w-4 h-4 text-theme-primary" />
                <span>{t.intelligence.title || "Decision Intelligence"}</span>
              </div>
              <span
                className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
                  modelStatus?.status === "ready"
                    ? "bg-[var(--btn-primary-bg)]/15 text-[var(--success)] border-theme-subtle"
                    : modelStatus?.status === "downloading"
                    ? "bg-[var(--btn-primary-bg)]/15 text-theme-primary border-theme-subtle animate-pulse"
                    : modelStatus?.status === "verifying"
                    ? "bg-[var(--btn-primary-bg)]/15 text-theme-primary border-theme-subtle animate-pulse"
                    : modelStatus?.status === "error"
                    ? "bg-[var(--btn-primary-bg)]/15 text-[var(--warning)] border-theme-subtle"
                    : "bg-slate-500/15 text-theme-secondary border-slate-500/30"
                }`}
              >
                {modelStatus?.status === "ready"
                  ? (t.intelligence.modelReady || "Ready")
                  : modelStatus?.status === "downloading"
                  ? (t.intelligence.modelDownloading || "Downloading")
                  : modelStatus?.status === "verifying"
                  ? (t.intelligence.modelVerifying || "Verifying")
                  : modelStatus?.status === "error"
                  ? (t.intelligence.modelError || "Error")
                  : (t.intelligence.modelNotInstalled || "Not installed")}
              </span>
            </div>

            <p className="text-xs text-theme-muted">
              {t.intelligence.subtitle || "Configure local decision intelligence."}
            </p>

            {intelSuccessMsg && (
              <div className="p-3 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-lg flex items-center gap-2 text-[var(--success)] text-xs font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{intelSuccessMsg}</span>
              </div>
            )}

            {intelErrorMsg && (
              <div className="p-3 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-lg flex items-center gap-2 text-[var(--warning)] text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{intelErrorMsg}</span>
              </div>
            )}

            {/* Model Metadata Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs space-y-0.5">
                <div className="text-[10px] text-theme-muted uppercase tracking-wider font-mono">
                  {t.intelligence.modelNameLabel || "Model Repository"}
                </div>
                <div className="font-mono text-theme-primary font-medium truncate">
                  local-decision-model
                </div>
              </div>
              <div className="p-3 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs space-y-0.5">
                <div className="text-[10px] text-theme-muted uppercase tracking-wider font-mono">
                  {t.intelligence.executionLabel || "Execution"}
                </div>
                <div className="font-mono text-[var(--success)] text-[var(--success)] font-medium">
                  {t.intelligence.executionLocal || "Local · Private"}
                </div>
              </div>
              <div className="p-3 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs space-y-0.5">
                <div className="text-[10px] text-theme-muted uppercase tracking-wider font-mono">
                  {t.intelligence.modelStatusLabel || "Status"}
                </div>
                <div className="font-mono text-theme-secondary font-medium">
                  {modelStatus?.installed || modelStatus?.status === "ready" ? "Installed" : "Needs Download"}
                </div>
              </div>
            </div>

            {/* Model Downloader & Progress Section */}
            <div className="p-4 bg-theme-card-muted rounded-xl border border-theme-subtle space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-theme-primary flex items-center gap-2">
                    <Download className="w-3.5 h-3.5 text-theme-primary" />
                    <span>Local Model Files</span>
                  </div>
                  <div className="text-[11px] text-theme-muted">
                    {modelStatus?.modelPath ? modelStatus.modelPath : "%LOCALAPPDATA%\\LocalBridge\\models"}
                  </div>
                </div>

                {/* Download / Import Actions */}
                {modelStatus?.status === "downloading" ? (
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    disabled={downloadBusy}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--btn-primary-bg)]/10 hover:bg-[var(--btn-primary-bg)]/20 text-[var(--warning)] border border-theme-subtle transition disabled:opacity-50"
                  >
                    {t.intelligence.cancelDownload || "Cancel Download"}
                  </button>
                ) : modelStatus?.installed || modelStatus?.status === "ready" ? (
                  <div className="flex items-center gap-1.5 text-xs text-[var(--success)] text-[var(--success)] font-mono font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t.intelligence.modelReady || "Ready"}</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleStartDownload}
                      disabled={downloadBusy}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] transition  disabled:opacity-50"
                    >
                      {downloadBusy ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <DownloadCloud className="w-3.5 h-3.5" />
                      )}
                      <span>{t.intelligence.downloadModelBtn || "Download Model"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowImportModal(true);
                        setImportSourceDir("");
                        setImportValidation(null);
                        setImportError(null);
                      }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-theme-card hover:bg-theme-card-hover text-theme-primary border border-theme-subtle transition "
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-theme-primary" />
                      <span>{t.intelligence.importExistingModelBtn || "Import Existing Model"}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Proxy Settings Selector */}
              <div className="flex items-center gap-2 text-xs pt-1 flex-wrap">
                <span className="text-theme-muted font-medium">{t.intelligence.proxyLabel}:</span>
                <div className="inline-flex rounded-lg p-0.5 bg-theme-input border border-theme-subtle">
                  <button
                    type="button"
                    onClick={() => setDownloadProxyMode("system")}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                      downloadProxyMode === "system"
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] "
                        : "text-theme-muted hover:text-theme-primary"
                    }`}
                  >
                    {t.intelligence.proxySystem}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDownloadProxyMode("direct")}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                      downloadProxyMode === "direct"
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] "
                        : "text-theme-muted hover:text-theme-primary"
                    }`}
                  >
                    {t.intelligence.proxyDirect}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDownloadProxyMode("custom")}
                    className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                      downloadProxyMode === "custom"
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] "
                        : "text-theme-muted hover:text-theme-primary"
                    }`}
                  >
                    {t.intelligence.proxyCustom}
                  </button>
                </div>
                {downloadProxyMode === "custom" && (
                  <input
                    type="text"
                    value={downloadCustomProxyUrl}
                    onChange={(e) => setDownloadCustomProxyUrl(e.target.value)}
                    placeholder="http://127.0.0.1:10808"
                    className="px-2.5 py-1 rounded-lg bg-theme-input border border-theme-input text-xs font-mono text-theme-primary placeholder:text-theme-muted focus:outline-none border-theme-subtle w-48"
                  />
                )}
              </div>

              {/* Progress Bar (Visible while downloading) */}
              {modelStatus?.status === "downloading" && modelStatus.progress && (
                <div className="space-y-2 pt-2 border-t border-theme-subtle">
                  <div className="w-full bg-theme-input rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-[var(--btn-primary-bg)] h-full transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(0, modelStatus.progress.percent))}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-theme-muted">
                    <span>
                      {Math.round(modelStatus.progress.percent)}% &bull;{" "}
                      {((modelStatus.progress.downloadedBytes || 0) / 1024 / 1024).toFixed(1)} MB /{" "}
                      {((modelStatus.progress.totalBytes || 0) / 1024 / 1024).toFixed(1)} MB
                    </span>
                    <span>
                      {((modelStatus.progress.speedBytesPerSec || 0) / 1024 / 1024).toFixed(2)} MB/s &bull;{" "}
                      {modelStatus.progress.currentFile}
                    </span>
                  </div>
                </div>
              )}

              {/* Verifying indicator */}
              {modelStatus?.status === "verifying" && (
                <div className="flex items-center gap-2 pt-2 text-xs text-theme-primary font-mono">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>{t.intelligence.verifyingModel || "Verifying model file integrity..."}</span>
                </div>
              )}
            </div>

            {/* Advisory Authority Disclaimer Callout */}
            <div className="p-3.5 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-xl flex items-start gap-2.5 text-xs">
              <ShieldCheck className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <strong className="text-[var(--warning)] font-medium">{t.intelligence.advisoryNotice || "Advisory Notice"}: </strong>
                <span className="text-theme-secondary leading-relaxed">
                  {t.intelligence.advisoryNoticeDesc || "Decision intelligence is advisory only and cannot override Nexus security policies."}
                </span>
              </div>
            </div>

            {/* Benchmark Section (Available for both Standard & Advanced Mode) */}
            <div className="p-4 rounded-xl border border-theme-subtle bg-theme-card space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-theme-primary">
                    {t.intelligence.testInference}
                  </div>
                  <div className="text-[11px] text-theme-muted">
                    {language.startsWith("zh")
                      ? "发送操作评估请求以验证评估管线与延迟。"
                      : "Send an operation request to verify evaluation pipeline and latency."}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTestBenchmark}
                  disabled={intelTesting}
                  className="px-4 py-2 rounded-lg text-xs font-medium bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] transition  disabled:opacity-50 flex items-center gap-1.5"
                >
                  {intelTesting ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 text-white" />
                  )}
                  <span>{intelTesting ? t.intelligence.testing : t.intelligence.testInference}</span>
                </button>
              </div>

              {/* Benchmark Result Card */}
              {testAdvice && (() => {
                const isPass =
                  testAdvice.workerReady === true &&
                  testAdvice.modelLoaded === true &&
                  testAdvice.inferenceExecuted === true &&
                  testAdvice.fallbackUsed === false;

                const testRisk = typeof testAdvice.risk === "object" ? testAdvice.risk?.label : (testAdvice as any).risk;
                const testConf = typeof testAdvice.risk === "object" ? testAdvice.risk?.confidence : (testAdvice as any).confidence;
                const testConfPercent = Math.round(Number(testConf ?? 0.85) * 100);
                const testRec = (testAdvice as any).recommendation || testAdvice.approval?.recommended;
                const testCat = testAdvice.category || "general";
                const testRationale =
                  testAdvice.reasoningTags && testAdvice.reasoningTags.length > 0
                    ? testAdvice.reasoningTags.map((tag) => mapReasoningTag(tag, language)).join(", ")
                    : null;

                if (isPass) {
                  return (
                    <div className="p-4 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-xl space-y-3 pt-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--success)] flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-[var(--success)]" />
                          <span>{t.intelligence.benchmarkPass}</span>
                        </span>
                        <span className="font-mono text-[11px] text-[var(--success)]">
                          {formatLatency(testAdvice.latencyMs, true)}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                        <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                          <div className="text-[10px] text-theme-muted">{t.intelligence.riskEvaluation}</div>
                          <div className="text-[var(--warning)] font-bold mt-0.5">{mapRiskLabel(testRisk, language)}</div>
                        </div>
                        <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                          <div className="text-[10px] text-theme-muted">{t.intelligence.recommendedAction}</div>
                          <div className="text-theme-secondary font-bold mt-0.5">
                            {mapApprovalRecommendation(testRec, language)}
                          </div>
                        </div>
                        <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                          <div className="text-[10px] text-theme-muted">{t.intelligence.confidenceLabel}</div>
                          <div className="text-[var(--success)] font-bold mt-0.5">
                            {testConfPercent}%
                          </div>
                        </div>
                        <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                          <div className="text-[10px] text-theme-muted">{t.intelligence.categoryLabel}</div>
                          <div className="text-theme-secondary mt-0.5 truncate">{mapCategory(testCat, language)}</div>
                        </div>
                      </div>
                      {testRationale && (
                        <div className="text-[11px] text-theme-secondary font-mono bg-theme-card p-2.5 rounded border border-theme-subtle">
                          <span className="text-theme-muted">{t.intelligence.rationale}: </span>
                          {testRationale}
                        </div>
                      )}
                    </div>
                  );
                }

                // Benchmark Not Executed or Fallback Used
                return (
                  <div className="p-4 bg-[var(--btn-primary-bg)]/10 border border-theme-subtle rounded-xl space-y-3 pt-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--warning)] flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-[var(--warning)]" />
                        <span>
                          {testAdvice.providerUsed === "disabled"
                            ? t.intelligence.testNotExecuted
                            : t.intelligence.testFailedFallback}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-[var(--warning)]">
                        {formatLatency(testAdvice.latencyMs, false)}
                      </span>
                    </div>
                    <div className="text-[11px] text-theme-secondary font-mono bg-theme-card p-2.5 rounded border border-theme-subtle space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-theme-muted">{t.intelligence.providerLabel}: </span>
                        <span className="text-theme-primary font-semibold">
                          {testAdvice.providerUsed === "disabled"
                            ? "DisabledDecisionProvider"
                            : "Fallback (Safe Heuristic)"}
                        </span>
                      </div>
                      <div>
                        <span className="text-theme-muted">{t.intelligence.rationale}: </span>
                        <span>
                          {testRationale || (testAdvice.providerUsed === "disabled" ? mapReasoningTag("intelligence_disabled", language) : "—")}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Recent Real MCP Inference Card */}
            <div className="p-4 rounded-xl border border-theme-subtle bg-theme-card space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-theme-primary flex items-center gap-2">
                    <Activity className="w-3.5 h-3.5 text-theme-primary" />
                    <span>{isZh ? "最近一次真实 MCP 推理" : "Recent Real MCP Inference"}</span>
                  </div>
                  <div className="text-[11px] text-theme-muted">
                    {isZh
                      ? "实时记录 ChatGPT 通过 MCP 调用或系统触发的真实模型决策与风险评估。"
                      : "Telemetry of the latest model decision or risk assessment triggered via MCP or internal pipeline."}
                  </div>
                </div>
                {intelStatus?.recentInference && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--btn-primary-bg)]/10 text-theme-primary border border-theme-subtle">
                    {intelStatus.recentInference.source === "chatgpt" ? "ChatGPT MCP" : "Internal Pipeline"}
                  </span>
                )}
              </div>

              {intelStatus?.recentInference ? (
                <div className="p-3 bg-theme-card-muted/50 rounded-lg border border-theme-subtle space-y-2.5">
                  <div className="flex items-center justify-between text-xs flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-theme-primary">
                        {intelStatus.recentInference.operation}
                      </span>
                      {intelStatus.recentInference.target && (
                        <span className="font-mono text-[11px] text-theme-muted truncate max-w-[200px]" title={intelStatus.recentInference.target}>
                          ({intelStatus.recentInference.target})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-[11px] font-mono">
                      <span className="text-theme-muted">
                        {new Date(intelStatus.recentInference.timestamp).toLocaleTimeString()}
                      </span>
                      <span className="text-theme-primary font-semibold">
                        {intelStatus.recentInference.latencyMs} ms
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                    <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                      <div className="text-[10px] text-theme-muted">{isZh ? "风险级别" : "Risk Level"}</div>
                      <div className={`font-bold mt-0.5 ${
                        intelStatus.recentInference.risk === "low"
                          ? "text-[var(--success)]"
                          : intelStatus.recentInference.risk === "medium"
                          ? "text-[var(--warning)]"
                          : "text-[var(--warning)]"
                      }`}>
                        {mapRiskLabel(intelStatus.recentInference.risk, language)}
                      </div>
                    </div>
                    <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                      <div className="text-[10px] text-theme-muted">{isZh ? "建议动作" : "Recommendation"}</div>
                      <div className="text-theme-secondary font-bold mt-0.5">
                        {mapApprovalRecommendation(intelStatus.recentInference.recommendation === "approve", language)}
                      </div>
                    </div>
                    <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                      <div className="text-[10px] text-theme-muted">{isZh ? "置信度" : "Confidence"}</div>
                      <div className="text-[var(--success)] font-bold mt-0.5">
                        {Math.round(intelStatus.recentInference.confidence * 100)}%
                      </div>
                    </div>
                    <div className="p-2 bg-theme-card rounded border border-theme-subtle">
                      <div className="text-[10px] text-theme-muted">{isZh ? "推理执行" : "Execution"}</div>
                      <div className="text-theme-secondary mt-0.5 truncate text-[11px]">
                        {intelStatus.recentInference.inferenceExecuted
                          ? (isZh ? "PyTorch 真实推理" : "Real Neural")
                          : (intelStatus.recentInference.fallbackUsed ? (isZh ? "降级回退" : "Fallback") : "—")}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-mono text-theme-muted pt-1">
                    <span>Provider: <strong className="text-theme-secondary">{intelStatus.recentInference.providerUsed}</strong></span>
                    <span>Status: <strong className={intelStatus.recentInference.fallbackUsed ? "text-[var(--warning)]" : "text-[var(--success)]"}>
                      {intelStatus.recentInference.fallbackUsed ? "Fallback" : "Verified Real Model"}
                    </strong></span>
                  </div>
                </div>
              ) : (
                <div className="p-3 text-center text-xs font-mono text-theme-muted bg-theme-card-muted/30 rounded-lg border border-dashed border-theme-subtle">
                  {isZh ? "暂无 MCP 推理记录。当 ChatGPT 发起评估或执行高风险操作时将在此显示。" : "No MCP inference recorded yet. Will display when ChatGPT requests assessment or performs mutating operations."}
                </div>
              )}
            </div>

            {/* Advanced Developer Telemetry & Controls (Advanced Mode Only) */}
            {uxMode === "advanced" && (
              <div className="space-y-4 pt-4 border-t border-theme-subtle">
                <div className="text-xs font-semibold text-theme-primary uppercase tracking-wider font-mono">
                  {t.intelligence.advancedTelemetryTitle}
                </div>

                {/* Real Worker & Runtime Telemetry Cockpit */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div className="p-2.5 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs">
                    <div className="text-[10px] text-theme-muted">{t.intelligence.runtimeLabel}</div>
                    <div className="font-mono text-theme-primary font-semibold mt-0.5 truncate">
                      {intelStatus?.runtimeType === "developer-override"
                        ? t.intelligence.runtimeDevOverride
                        : t.intelligence.runtimeNexusManaged}
                    </div>
                  </div>

                  <div className="p-2.5 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs">
                    <div className="text-[10px] text-theme-muted">{t.intelligence.workerLabel}</div>
                    <div className="font-mono font-semibold mt-0.5 truncate">
                      {intelStatus?.workerStatus === "running" ? (
                        <span className="text-[var(--success)]">{t.intelligence.workerRunning}</span>
                      ) : intelStatus?.workerStatus === "starting" ? (
                        <span className="text-theme-primary">{t.intelligence.workerStarting}</span>
                      ) : intelStatus?.workerStatus === "error" ? (
                        <span className="text-[var(--warning)]">{t.intelligence.workerError}</span>
                      ) : (
                        <span className="text-theme-muted">{t.intelligence.workerStopped}</span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs">
                    <div className="text-[10px] text-theme-muted">{t.intelligence.modelLabel}</div>
                    <div className="font-mono font-semibold mt-0.5 truncate">
                      {intelStatus?.modelLoaded ? (
                        <span className="text-[var(--success)]">{t.intelligence.modelLoaded}</span>
                      ) : (
                        <span className="text-theme-muted">{t.intelligence.modelNotLoaded}</span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs">
                    <div className="text-[10px] text-theme-muted">{t.intelligence.providerLabel}</div>
                    <div className="font-mono text-theme-secondary font-semibold mt-0.5 truncate text-[11px]">
                      {intelStatus?.providerClass || "DisabledDecisionProvider"}
                    </div>
                  </div>

                  <div className="p-2.5 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs">
                    <div className="text-[10px] text-theme-muted">{t.intelligence.inferenceLabel}</div>
                    <div className="font-mono font-semibold mt-0.5 truncate">
                      {intelStatus?.inferenceReady ? (
                        <span className="text-[var(--success)]">{t.intelligence.inferenceReady}</span>
                      ) : (
                        <span className="text-theme-muted">{t.intelligence.inferenceNotReady}</span>
                      )}
                    </div>
                  </div>

                  <div className="p-2.5 bg-theme-card-muted rounded-lg border border-theme-subtle text-xs">
                    <div className="text-[10px] text-theme-muted">{t.intelligence.recentWarmInference}</div>
                    <div className="font-mono text-[var(--success)] font-semibold mt-0.5 truncate">
                      {intelStatus?.warmInferenceMs ? `${intelStatus.warmInferenceMs} ms` : t.intelligence.warmInferenceNotMeasured}
                    </div>
                  </div>
                </div>

                {/* Model Path Input */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-theme-secondary">
                    {t.intelligence.modelPath}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={intelModelPath}
                      onChange={(e) => setIntelModelPath(e.target.value)}
                      placeholder={t.intelligence.modelPathPlaceholder}
                      className="flex-1 px-3 py-2 rounded-lg bg-theme-input-bg border border-theme-input-border text-xs font-mono text-theme-primary placeholder:text-theme-muted focus:outline-none border-theme-subtle"
                    />
                    <button
                      type="button"
                      onClick={handleBrowseAdvancedModelPath}
                      className="px-3 py-2 rounded-lg bg-theme-card hover:bg-theme-card-hover border border-theme-subtle text-xs text-theme-primary transition flex items-center gap-1.5 shrink-0"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-theme-primary" />
                      <span>{t.intelligence.browseBtn || "Browse..."}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-theme-muted">
                    {t.intelligence.customModelPathDesc}
                  </p>
                </div>

                {/* Developer Runtime Override Control */}
                <div className="p-3.5 bg-theme-card-muted/50 rounded-xl border border-theme-subtle space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-theme-primary">
                      <input
                        type="checkbox"
                        checked={intelDeveloperOverride}
                        onChange={(e) => setIntelDeveloperOverride(e.target.checked)}
                        className="rounded border-theme-subtle text-theme-primary ring-[var(--border)]"
                      />
                      <span>{t.intelligence.developerOverrideCheckbox}</span>
                    </label>
                  </div>
                  <p className="text-[11px] text-theme-muted">
                    {t.intelligence.developerOverrideDesc}
                  </p>

                  {intelDeveloperOverride && (
                    <div className="space-y-1.5 pt-1 border-t border-theme-subtle">
                      <label className="text-xs font-medium text-theme-secondary">
                        {t.intelligence.pythonPath}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={intelPythonPath}
                          onChange={(e) => setIntelPythonPath(e.target.value)}
                          placeholder={t.intelligence.pythonPathPlaceholder}
                          className="flex-1 px-3 py-2 rounded-lg bg-theme-input-bg border border-theme-input-border text-xs font-mono text-theme-primary placeholder:text-theme-muted focus:outline-none border-theme-subtle"
                        />
                        <button
                          type="button"
                          onClick={handleBrowsePythonPath}
                          className="px-3 py-2 rounded-lg bg-theme-card hover:bg-theme-card-hover border border-theme-subtle text-xs text-theme-primary transition flex items-center gap-1.5 shrink-0"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-theme-primary" />
                          <span>{t.intelligence.browseBtn}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-theme-muted">
                        {t.intelligence.pythonInterpreterHelp}
                      </p>
                    </div>
                  )}
                </div>

                {/* Timeouts Configuration */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-theme-secondary">
                      {t.intelligence.startupTimeoutLabel}
                    </label>
                    <input
                      type="number"
                      value={intelStartupTimeout}
                      onChange={(e) => setIntelStartupTimeout(Number(e.target.value) || 30000)}
                      min={5000}
                      max={120000}
                      step={1000}
                      className="w-full px-3 py-2 rounded-lg bg-theme-input-bg border border-theme-input-border text-xs font-mono text-theme-primary placeholder:text-theme-muted focus:outline-none border-theme-subtle"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-theme-secondary">
                      {t.intelligence.inferenceTimeoutLabel}
                    </label>
                    <input
                      type="number"
                      value={intelInferenceTimeout}
                      onChange={(e) => setIntelInferenceTimeout(Number(e.target.value) || 5000)}
                      min={500}
                      max={30000}
                      step={500}
                      className="w-full px-3 py-2 rounded-lg bg-theme-input-bg border border-theme-input-border text-xs font-mono text-theme-primary placeholder:text-theme-muted focus:outline-none border-theme-subtle"
                    />
                  </div>
                </div>

                {/* Save and Apply Controls */}
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveIntelligence}
                    disabled={intelBusy}
                    className="px-4 py-2 rounded-lg text-xs font-medium bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] transition  disabled:opacity-50 flex items-center gap-1.5"
                  >
                    {intelBusy ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5" />
                    )}
                    <span>{intelBusy ? t.intelligence.saving : t.intelligence.saveAndRestart}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Import Existing Model Modal */}
            {showImportModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--bg-modal-overlay)] backdrop-blur-md p-4">
                <div className="bg-theme-card border border-theme-subtle rounded-xl  max-w-lg w-full p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FolderOpen className="w-5 h-5 text-theme-primary" />
                      <h3 className="font-semibold text-theme-primary text-sm">
                        {t.intelligence.importModalTitle}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowImportModal(false)}
                      className="text-theme-muted hover:text-theme-primary transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-theme-muted">
                    {t.intelligence.importModalSubtitle}
                  </p>

                  {/* Folder path input */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-theme-secondary">
                      {t.intelligence.modelPath}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={importSourceDir}
                        onChange={(e) => handleValidateImportDir(e.target.value)}
                        placeholder="C:\Models\Example"
                        className="flex-1 px-3 py-2 rounded-lg bg-theme-input border border-theme-input text-xs font-mono text-theme-primary placeholder:text-theme-muted focus:outline-none border-theme-subtle"
                      />
                      <button
                        type="button"
                        onClick={handleBrowseImportFolder}
                        className="px-3 py-2 rounded-lg bg-theme-card-muted hover:bg-theme-card border border-theme-subtle text-xs text-theme-primary transition flex items-center gap-1.5 shrink-0"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-theme-primary" />
                        <span>{t.intelligence.browseBtn}</span>
                      </button>
                    </div>
                  </div>

                  {/* Live validation feedback */}
                  {importValidating && (
                    <div className="flex items-center gap-2 text-xs text-theme-primary font-mono">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Validating model files...</span>
                    </div>
                  )}

                  {importValidation && !importValidating && (
                    <div
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                        importValidation.valid
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle text-[var(--success)]"
                          : "bg-[var(--btn-primary-bg)]/10 border-theme-subtle text-[var(--warning)]"
                      }`}
                    >
                      {importValidation.valid ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[var(--success)]" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--warning)]" />
                      )}
                      <div className="space-y-0.5">
                        <div className="font-semibold">
                          {importValidation.valid
                            ? t.intelligence.modelValidSuccess
                            : t.intelligence.modelValidError}
                        </div>
                        {!importValidation.valid && importValidation.missingFiles?.length > 0 && (
                          <div className="text-[11px] text-[var(--warning)] font-mono">
                            Missing: {importValidation.missingFiles.join(", ")}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {importError && (
                    <div className="p-2.5 rounded-lg bg-[var(--btn-primary-bg)]/10 border border-theme-subtle text-xs text-[var(--warning)]">
                      {importError}
                    </div>
                  )}

                  {/* Import Mode Radio Options */}
                  <div className="space-y-2 pt-1">
                    <div
                      onClick={() => setImportCopyToManaged(false)}
                      className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                        !importCopyToManaged
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle"
                          : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            !importCopyToManaged
                              ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                              : "border-theme-muted"
                          }`}
                        >
                          {!importCopyToManaged && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-xs text-theme-primary">
                          {t.intelligence.importOptionUseExisting}
                        </div>
                        <div className="text-[11px] text-theme-muted mt-0.5">
                          Points Nexus directly to this path. Zero file copy, instant ready.
                        </div>
                      </div>
                    </div>

                    <div
                      onClick={() => setImportCopyToManaged(true)}
                      className={`p-3 rounded-lg border cursor-pointer transition flex items-start gap-3 ${
                        importCopyToManaged
                          ? "bg-[var(--btn-primary-bg)]/10 border-theme-subtle"
                          : "bg-theme-card-muted border-theme-subtle hover:border-theme-muted"
                      }`}
                    >
                      <div className="mt-0.5">
                        <div
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            importCopyToManaged
                              ? "border-theme-subtle bg-[var(--btn-primary-bg)]"
                              : "border-theme-muted"
                          }`}
                        >
                          {importCopyToManaged && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold text-xs text-theme-primary">
                          {t.intelligence.importOptionCopyToManaged}
                        </div>
                        <div className="text-[11px] text-theme-muted mt-0.5">
                          Fast local copy into managed model directory with zero network download.
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Modal Footer */}
                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-theme-subtle">
                    <button
                      type="button"
                      onClick={() => setShowImportModal(false)}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-theme-muted hover:text-theme-primary transition"
                    >
                      {t.common?.cancel || "Cancel"}
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmImport}
                      disabled={!importValidation?.valid || importBusy}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] transition  disabled:opacity-50"
                    >
                      {importBusy && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                      <span>{t.intelligence.confirmImportBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: General & Appearance (Merged) */}
      {(activeTab === "general" || activeTab === "appearance") && (
        <div className="max-w-4xl space-y-6">
          {/* Theme & Appearance Card */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <SunMoon className="w-4 h-4 text-theme-primary" />
              <span>{t.settings.appearanceGroup || (isZh ? "界面风格与外观" : "Appearance")}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-theme-secondary mb-2">
                {t.settings.themeLabel || (isZh ? "主题模式" : "Theme")}
              </label>
              <div className="grid grid-cols-3 gap-3">
                {(["system", "light", "dark"] as ThemeMode[]).map((mode) => {
                  const label =
                    mode === "system"
                      ? t.settings.themeSystem
                      : mode === "light"
                        ? t.settings.themeLight
                        : t.settings.themeDark;
                  const active = themeMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setThemeMode(mode)}
                      className={`p-3 rounded-lg border text-xs font-medium transition text-center ${
                        active
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent "
                          : "bg-theme-input-bg border-theme-input-border text-theme-secondary hover:border-theme-strong"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Language & Locale Card */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <Globe className="w-4 h-4 text-theme-muted" />
              <span>{t.settings.generalGroup || (isZh ? "语言与地区" : "Language")}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-theme-secondary mb-2">
                {t.settings.languageLabel || (isZh ? "显示语言" : "Language")}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setLanguage("zh-CN")}
                  className={`p-3 rounded-lg border text-xs font-medium transition text-left ${
                    language === "zh-CN"
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent "
                      : "bg-theme-input-bg border-theme-input-border text-theme-secondary hover:border-theme-strong"
                  }`}
                >
                  <div className="font-semibold">{t.settings.languageZh || "简体中文"}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">zh-CN</div>
                </button>

                <button
                  type="button"
                  onClick={() => setLanguage("en-US")}
                  className={`p-3 rounded-lg border text-xs font-medium transition text-left ${
                    language === "en-US"
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent "
                      : "bg-theme-input-bg border-theme-input-border text-theme-secondary hover:border-theme-strong"
                  }`}
                >
                  <div className="font-semibold">{t.settings.languageEn || "English"}</div>
                  <div className="text-[11px] opacity-80 mt-0.5">en-US</div>
                </button>

                <button
                  type="button"
                  onClick={() => setLanguage("ja-JP")}
                  className={`p-3 rounded-lg border text-xs font-medium transition text-left ${
                    language === "ja-JP"
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent "
                      : "bg-theme-input-bg border-theme-input-border text-theme-secondary hover:border-theme-strong"
                  }`}
                >
                  <div className="font-semibold">日本語 (Japanese)</div>
                  <div className="text-[11px] opacity-80 mt-0.5">ja-JP</div>
                </button>

                <button
                  type="button"
                  onClick={() => setLanguage("de-DE")}
                  className={`p-3 rounded-lg border text-xs font-medium transition text-left ${
                    language === "de-DE"
                      ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent "
                      : "bg-theme-input-bg border-theme-input-border text-theme-secondary hover:border-theme-strong"
                  }`}
                >
                  <div className="font-semibold">Deutsch (German)</div>
                  <div className="text-[11px] opacity-80 mt-0.5">de-DE</div>
                </button>
              </div>
            </div>
          </div>

          {/* Experience: Standard vs Advanced Mode */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <Sliders className="w-4 h-4 text-theme-primary" />
              <span>{t.settings.experienceGroup || (isZh ? "使用体验 (Experience)" : "Experience")}</span>
            </div>
            <p className="text-xs text-theme-muted">
              {t.settings.experienceDesc || (isZh ? "选择适合您的界面复杂度模式。" : "Choose between a simplified workflow or full technical control.")}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              {/* Standard Mode Card */}
              <label
                onClick={() => onChangeUxMode?.("standard")}
                className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3.5 ${
                  uxMode === "standard"
                    ? "bg-theme-card-muted border-theme-strong text-theme-primary "
                    : "bg-theme-card border-theme-subtle text-theme-secondary hover:border-theme-strong"
                }`}
              >
                <input
                  type="radio"
                  name="uxModeSelector"
                  checked={uxMode === "standard"}
                  onChange={() => onChangeUxMode?.("standard")}
                  className="mt-1 accent-[#444347]"
                />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-theme-primary flex items-center gap-2">
                    <span>{t.settings.standardMode || (isZh ? "普通模式" : "Standard")}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-theme-card-muted text-theme-secondary border border-theme-subtle">
                      Default
                    </span>
                  </div>
                  <div className="text-xs text-theme-muted leading-relaxed">
                    {t.settings.standardModeDesc || (isZh ? "简洁界面，隐藏大部分开发者级控制项" : "Simplified interface for everyday use, hiding low-level developer controls.")}
                  </div>
                </div>
              </label>

              {/* Advanced Mode Card */}
              <label
                onClick={() => onChangeUxMode?.("advanced")}
                className={`p-4 rounded-xl border cursor-pointer transition flex items-start gap-3.5 ${
                  uxMode === "advanced"
                    ? "bg-theme-card-muted border-theme-strong text-theme-primary "
                    : "bg-theme-card border-theme-subtle text-theme-secondary hover:border-theme-strong"
                }`}
              >
                <input
                  type="radio"
                  name="uxModeSelector"
                  checked={uxMode === "advanced"}
                  onChange={() => onChangeUxMode?.("advanced")}
                  className="mt-1 accent-[#444347]"
                />
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-theme-primary flex items-center gap-2">
                    <span>{t.settings.advancedMode || (isZh ? "高级模式" : "Advanced")}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-theme-card-muted text-theme-secondary border border-theme-subtle">
                      Cockpit
                    </span>
                  </div>
                  <div className="text-xs text-theme-muted leading-relaxed">
                    {t.settings.advancedModeDesc || "显示运行时、工作树、代码智能和高级安全控制"}
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Tab 6: Advanced & Control Plane */}
      {activeTab === "advanced" && (
        <div className="max-w-4xl space-y-6">
          {/* Server Connection */}
          <form
            onSubmit={handleSaveServer}
            className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 "
          >
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <Server className="w-4 h-4 text-theme-primary" />
              <span>{t.settings.serverConnectionGroup}</span>
            </div>

            <div>
              <label className="block text-xs font-medium text-theme-secondary mb-1.5">
                {t.settings.serverUrlLabel}
              </label>
              <input
                type="text"
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                className="w-full bg-theme-input-bg border border-theme-input-border rounded-lg px-3 py-2 text-xs font-mono text-theme-primary focus:outline-none border-theme-subtle"
              />
              <p className="text-[11px] text-theme-muted mt-1">{t.settings.serverUrlHelp}</p>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 bg-[var(--btn-primary-bg)] hover:opacity-90 text-[var(--btn-primary-text)] rounded-lg text-xs font-semibold transition "
              >
                {saved ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                    <span>{t.common.saved}</span>
                  </>
                ) : (
                  <span>{t.settings.saveChanges}</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleResetServer}
                className="flex items-center gap-1 px-3 py-2 bg-theme-card-muted hover:bg-theme-card-hover text-theme-secondary rounded-lg text-xs font-medium border border-theme-subtle transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.settings.resetDefault}</span>
              </button>
            </div>
          </form>

          {/* Tray behaviour + port occupancy diagnostics */}
          <TrayPortPanel isZh={isZh} />

          {/* Local Operator Settings */}
          <form
            onSubmit={handleSaveOperator}
            className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 "
          >
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <User className="w-4 h-4 text-theme-primary" />
              <span>{t.trust.operatorSettingsTitle}</span>
            </div>
            <p className="text-xs text-theme-muted">{t.trust.operatorSettingsDesc}</p>

            <div>
              <label className="block text-xs font-medium text-theme-secondary mb-1.5">
                {t.trust.operatorDisplayNameLabel}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={operatorDisplayName}
                  onChange={(e) => setOperatorDisplayName(e.target.value)}
                  placeholder={isZh ? "本机用户" : "Local User"}
                  className="flex-1 bg-theme-input-bg border border-theme-input-border rounded-lg px-3 py-2 text-xs font-medium text-theme-primary focus:outline-none border-theme-subtle"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 px-4 py-2 bg-[var(--btn-primary-bg)] hover:opacity-90 text-[var(--btn-primary-text)] rounded-lg text-xs font-semibold transition shrink-0 "
                >
                  {operatorSaved ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                      <span>{t.common.saved}</span>
                    </>
                  ) : (
                    <span>{t.common.save}</span>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-theme-muted mt-1">{t.trust.operatorDisplayNameHelp}</p>
            </div>
          </form>
        </div>
      )}

      {/* Tab 5: About Nexus */}
      {activeTab === "about" && (
        <div className="max-w-4xl space-y-6">
          {/* Section 1: Product & Version Header */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 text-xs ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <Info className="w-4 h-4 text-theme-primary" />
              <span>{t.settings.aboutGroup}</span>
            </div>

            <div className="flex items-start gap-4 pt-1">
              <img
                src={nexusLogo}
                alt="Nexus"
                className="w-14 h-14 rounded-2xl object-cover  border border-theme-subtle shrink-0"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = "/nexus.png";
                }}
              />
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-lg text-theme-primary">
                    Nexus Control Center
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-theme-card-muted text-theme-secondary border border-theme-subtle">
                    v{APP_VERSION}
                  </span>
                </div>
                <div className="text-theme-secondary text-xs leading-relaxed space-y-1.5">
                  <div>
                    {isZh
                      ? "面向多个网页 AI 模型（支持 ChatGPT、DeepSeek、Claude、Gemini、Kimi、Qwen 等）的本地控制平面。通过 WebAgent 浏览器插件与本地 MCP 网关，将您授权的本地工具、文件与桌面能力安全接入网页端 AI。"
                      : "Local control plane for multiple web AI models (ChatGPT, DeepSeek, Claude, Gemini, Kimi, Qwen, and more). Connects your authorized local tools and workspace safely to web AI assistants via WebAgent and the local MCP gateway."}
                  </div>
                  <div>
                    {isZh
                      ? "引擎通过工具目录暴露 330 个受控原子工具，默认只展示 3 个核心工具，其余按需发现。"
                      : "The engine exposes 330 atomic tools through a catalog. Shows 3 core tools by default; other tools are discovered on demand."}
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenExternalUrl(
                          "https://blog.ycu.de5.net/2026/11/17/%E7%BD%91%E9%A1%B5ai%E5%8F%98%E6%88%90%E6%9C%AC%E5%9C%B0agent%EF%BC%9Anexus-webagent%E9%A1%B9%E7%9B%AE%E5%85%A8%E6%99%AF%E8%A7%A3%E6%9E%90/"
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-transparent hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                    >
                      <Globe className="w-3.5 h-3.5 text-[var(--accent-brand)]" />
                      <span>
                        {isZh
                          ? "阅读全景解析博客：网页 AI 变成本地 Agent"
                          : "Read Full Architecture Blog: Nexus + WebAgent"}
                      </span>
                      <ExternalLink className="w-3 h-3 text-theme-tertiary" />
                    </button>
                  </div>
                </div>
                <div className="text-[11px] font-mono text-theme-muted pt-0.5">
                  330 Atomic Tools &bull; 3 Core Meta Tools &bull; Secure MCP Tunnel
                </div>
              </div>
            </div>
          </div>

          {/* Section 1b: Software Update */}
          {updater?.isSupported && (
            <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 text-xs">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
                    <DownloadCloud className="w-4 h-4 text-[#2563EB]" />
                    <span>{tText("软件自动更新", "Software Updates", "ソフトウェアアップデート", "Software-Updates")}</span>
                  </div>
                  <p className="text-theme-secondary text-xs">
                    {updater.status === "ready" && updater.availableVersion
                      ? tText(
                          `新版本 v${updater.availableVersion} 已下载并校验通过，点击右侧按钮立即更新并重启。`,
                          `Version v${updater.availableVersion} is downloaded and verified. Click to install and restart.`,
                          `v${updater.availableVersion} の準備が完了しました。`,
                          `Version v${updater.availableVersion} ist bereit.`
                        )
                      : updater.status === "downloading"
                      ? tText(
                          `正在后台下载 v${updater.availableVersion}... (${updater.downloadProgress}%)`,
                          `Downloading v${updater.availableVersion} in background... (${updater.downloadProgress}%)`,
                          `v${updater.availableVersion} をダウンロード中... (${updater.downloadProgress}%)`,
                          `v${updater.availableVersion} wird heruntergeladen... (${updater.downloadProgress}%)`
                        )
                      : updater.status === "up-to-date"
                      ? tText(`当前已是最新版本 (v${APP_VERSION})。`, `You are on the latest version (v${APP_VERSION}).`, `最新バージョンです (v${APP_VERSION})。`, `Aktuelle Version (v${APP_VERSION}).`)
                      : updater.status === "error"
                      ? tText(`检查更新失败：${updater.error || "网络或签名异常"}`, `Update check failed: ${updater.error || "unknown error"}`, `更新確認に失敗しました`, `Update-Prüfung fehlgeschlagen`)
                      : tText(
                          "检查并获取 Nexus 最新版本更新。",
                          "Check for the latest Nexus software updates.",
                          "Nexus の最新アップデートを確認します。",
                          "Prüft auf aktuelle Nexus-Updates."
                        )}
                  </p>
                  {updater.lastCheckedAt && (
                    <div className="text-[11px] font-mono text-theme-muted">
                      {tText("上次检查：", "Last checked: ", "最終確認: ", "Zuletzt geprüft: ")}
                      {new Date(updater.lastCheckedAt).toLocaleTimeString()}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {updater.status === "ready" || updater.status === "available" ? (
                    <button
                      type="button"
                      onClick={() => void updater.installAndRestart()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm transition cursor-pointer"
                    >
                      <span>
                        {updater.status === "ready"
                          ? tText(`重启以更新 v${updater.availableVersion}`, `Restart to Update`, `再起動して更新`, `Für Update neu starten`)
                          : tText(`下载并更新 v${updater.availableVersion}`, `Download & Update`, `ダウンロードして更新`, `Herunterladen & Aktualisieren`)}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updater.status === "checking" || updater.status === "downloading" || updater.status === "installing"}
                      onClick={() => void updater.checkForUpdates({ silent: false })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-strong)] bg-transparent hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition disabled:opacity-50 cursor-pointer"
                    >
                      {updater.status === "checking" || updater.status === "downloading" ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {updater.status === "checking"
                          ? tText("检查中...", "Checking...", "確認中...", "Suche...")
                          : updater.status === "downloading"
                          ? `${updater.downloadProgress}%`
                          : tText("检查更新", "Check for Updates", "アップデートを確認", "Nach Updates suchen")}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <label className="flex items-center justify-between pt-3 border-t border-theme-subtle cursor-pointer">
                <div>
                  <div className="font-medium text-theme-primary">
                    {tText("发现新版本时在后台自动下载", "Automatically download updates in background", "バックグラウンドで自動ダウンロード", "Updates im Hintergrund automatisch laden")}
                  </div>
                  <div className="text-[11px] text-theme-secondary">
                    {tText(
                      "开启后，下载完成会在顶部紧急停止按钮旁显示「重启以更新」按钮。",
                      "When enabled, a Restart to Update pill appears in the header once ready.",
                      "有効にすると、準備完了時にヘッダーへ更新ボタンが表示されます。",
                      "Zeigt nach dem Download oben einen Neustart-Button an."
                    )}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={updater.autoDownload}
                  onChange={(e) => updater.setAutoDownload(e.target.checked)}
                  className="w-4 h-4 accent-[#2563EB] rounded cursor-pointer"
                />
              </label>
            </div>
          )}

          {/* Section 2: Security Architecture Guarantees (Verified Claims) */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 text-xs ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <ShieldCheck className="w-4 h-4 text-[var(--success)]" />
              <span>{t.settings.securityTitle}</span>
            </div>

            <ul className="space-y-3 text-theme-secondary list-disc list-inside font-mono text-[11px]">
              <li>
                <strong className="text-theme-primary">{t.settings.loopbackGuarantee}:</strong>{" "}
                {t.settings.loopbackGuaranteeDesc}
              </li>
              <li>
                <strong className="text-theme-primary">{t.settings.sandboxGuarantee}:</strong>{" "}
                {t.settings.sandboxGuaranteeDesc}
              </li>
              <li>
                <strong className="text-theme-primary">{t.settings.approvalGuarantee}:</strong>{" "}
                {t.settings.approvalGuaranteeDesc}
              </li>
              <li>
                <strong className="text-theme-primary">{t.settings.killswitchGuarantee}:</strong>{" "}
                {t.settings.killswitchGuaranteeDesc}
              </li>
            </ul>
          </div>

          {/* Section 3: Author Information */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 text-xs ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <User className="w-4 h-4 text-theme-primary" />
              <span>{isZh ? "作者信息" : "Author Information"}</span>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-4 pt-1">
              <div>
                <div className="font-bold text-sm text-theme-primary">
                  Sunyang (ysunyang4)
                </div>
                <div className="text-theme-muted text-xs mt-0.5">
                  Author & Core Maintainer of Nexus Ecosystem
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl("https://github.com/ysunyang4")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-subtle bg-theme-base/60 hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                >
                  <Github className="w-3.5 h-3.5" />
                  <span>GitHub</span>
                  <ExternalLink className="w-3 h-3 text-theme-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl("https://blog.ycu.de5.net/")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-subtle bg-theme-base/60 hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5 text-theme-primary" />
                  <span>{isZh ? "个人博客" : "Blog"}</span>
                  <ExternalLink className="w-3 h-3 text-theme-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl("https://x.com/yngstein")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-subtle bg-theme-base/60 hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                >
                  <span className="font-bold text-xs">𝕏</span>
                  <span>@yngstein</span>
                  <ExternalLink className="w-3 h-3 text-theme-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl("https://linux.do/u/yang_sunny/summary")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-subtle bg-theme-base/60 hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                >
                  <span className="w-2 h-2 rounded-full bg-[var(--btn-primary-bg)] shrink-0" />
                  <span>LINUX DO</span>
                  <ExternalLink className="w-3 h-3 text-theme-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl("https://www.reddit.com/user/OutrageousRabbit3296")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-subtle bg-theme-base/60 hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-orange-500" />
                  <span>Reddit</span>
                  <ExternalLink className="w-3 h-3 text-theme-muted" />
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenExternalUrl("mailto:ysunyang4@gmail.com")}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme-subtle bg-theme-base/60 hover:bg-theme-card-hover text-theme-primary text-xs font-medium transition cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-[var(--warning)]" />
                  <span>Email</span>
                  <ExternalLink className="w-3 h-3 text-theme-muted" />
                </button>
              </div>
            </div>
          </div>

          {/* Section 4: Project Ecosystem Links */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 text-xs ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <Layers className="w-4 h-4 text-theme-primary" />
              <span>{isZh ? "开源项目与文档矩阵" : "Project Ecosystem & Documentation"}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              {[
                {
                  title: "Nexus Control Center",
                  desc: isZh ? "Nexus 核心桌面端与本地控制平面仓库" : "Main desktop application & control plane repository",
                  url: "https://github.com/ysunyang4/Nexus",
                },
                {
                  title: "WebAgent Extension",
                  desc: isZh ? "网页端 AI 浏览器辅助插件仓库" : "Web AI browser extension repository",
                  url: "https://github.com/ysunyang4/WebAgent",
                },
                {
                  title: isZh ? "问题反馈 (GitHub Issues)" : "Issues & Feedback",
                  desc: isZh ? "报告 Bug、建议功能或提交改进反馈" : "Report bugs or submit feature requests",
                  url: "https://github.com/ysunyang4/Nexus/issues",
                },
                {
                  title: isZh ? "快速上手与排错文档" : "Getting Started & Docs",
                  desc: isZh ? "中英文完整入门指南与常见问题解答" : "Comprehensive guide and troubleshooting",
                  url: isZh ? "https://github.com/ysunyang4/Nexus/blob/main/docs/README.zh-CN.md" : "https://github.com/ysunyang4/Nexus/tree/main/docs",
                },
              ].map((proj) => (
                <button
                  key={proj.title}
                  type="button"
                  onClick={() => handleOpenExternalUrl(proj.url)}
                  className="p-3.5 rounded-xl border border-theme-subtle bg-theme-base/60 hover:bg-theme-base border-theme-subtle text-left transition cursor-pointer space-y-1 group"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-semibold transition ${
                        proj.url.includes("WebAgent")
                          ? "text-[var(--accent-brand)]"
                          : "text-theme-primary"
                      }`}
                    >
                      {proj.title}
                    </span>
                    <ExternalLink
                      className={`w-3.5 h-3.5 transition ${
                        proj.url.includes("WebAgent")
                          ? "text-[var(--accent-brand)]"
                          : "text-theme-muted group-hover:text-theme-primary"
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-theme-muted leading-relaxed">
                    {proj.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          {/* Section 5: Support & Sponsorship */}
          <div className="p-6 bg-theme-card border border-theme-subtle rounded-xl space-y-4 text-xs ">
            <div className="flex items-center gap-2 font-semibold text-theme-primary text-sm">
              <Heart className="w-4 h-4 text-[var(--warning)]" />
              <span>{isZh ? "赞助与支持" : "Sponsor & Support"}</span>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-xl bg-[var(--btn-primary-bg)]/5 border border-theme-subtle">
              <div className="space-y-1.5 max-w-xl">
                <div className="font-bold text-xs text-theme-primary">
                  {tText("支持 Nexus 持续开源演进", "Support Nexus Open Source Development")}
                </div>
                <p className="text-[11px] text-theme-secondary leading-relaxed">
                  {tText(
                    "Nexus 是完全免费的开源项目。你的支持，让它保持免费并持续维护。",
                    "Nexus is free and open source. Your support keeps it maintained."
                  )}
                </p>
                <div className="text-[11px] text-theme-muted leading-relaxed flex flex-wrap items-center gap-1">
                  <span>
                    {tText(
                      "其他赞助方式（微信 / 支付宝 / USDT）请见",
                      "More ways to sponsor (WeChat / Alipay / USDT): see the"
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleOpenExternalUrl(
                        "https://github.com/ysunyang4/Nexus#supported-contribution-channels"
                      )
                    }
                    className="inline-flex items-center gap-0.5 text-theme-primary hover:text-theme-primary underline underline-offset-2 transition cursor-pointer font-medium"
                  >
                    <span>README</span>
                    <ExternalLink className="w-2.5 h-2.5 inline" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleOpenExternalUrl("https://afdian.com/a/ysunyang4")}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--btn-primary-bg)] hover:opacity-90 text-[var(--btn-primary-text)] rounded-xl text-xs font-bold   transition shrink-0 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5" />
                <span>{tText("前往爱发电赞助", "Sponsor on Afdian")}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Full Project Trust Confirmation Modal */}
      {showFullTrustModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--bg-modal-overlay)] backdrop-blur-md p-4">
          <div className="bg-theme-card border border-theme-subtle rounded-xl w-full max-w-lg  overflow-hidden flex flex-col">
            <div className="px-6 py-4 bg-[var(--btn-primary-bg)]/10 border-b border-theme-subtle flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-[var(--warning)] font-bold text-base">
                <AlertTriangle className="w-5 h-5 text-[var(--warning)]" />
                <span>{t.trust.fullTrustWarningTitle}</span>
              </div>
              <button
                onClick={() => setShowFullTrustModal(false)}
                className="text-[var(--warning)] hover:text-[var(--warning)] p-1 rounded-lg hover:bg-[var(--btn-primary-bg)]/10 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="text-xs text-theme-secondary whitespace-pre-line leading-relaxed">
                {t.trust.fullTrustWarningBody}
              </div>

              <div className="flex gap-2 pt-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowFullTrustModal(false)}
                  className="px-4 py-2 bg-theme-card-muted hover:bg-theme-card-hover text-theme-secondary rounded-lg text-xs font-medium transition"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="button"
                  onClick={confirmFullProjectTrust}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] rounded-lg text-xs font-semibold  transition"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t.trust.fullTrustConfirmBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
