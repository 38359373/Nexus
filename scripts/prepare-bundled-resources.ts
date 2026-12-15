import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import child_process from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const nodeMetadata = JSON.parse(
  fs.readFileSync(path.resolve(rootDir, "scripts/bundled-node.json"), "utf-8")
) as { version: string; platform: string; arch: string; sha256: string };
const EXPECTED_NODE_VERSION = `v${nodeMetadata.version}`;
const EXPECTED_NODE_SHA256 = nodeMetadata.sha256;

const resourcesDir = path.resolve(rootDir, "apps/desktop/src-tauri/resources");
const runtimeDir = path.join(resourcesDir, "runtime");
const serverDir = path.join(resourcesDir, "server");
const runnerDir = path.join(resourcesDir, "runner");
const tunnelDir = path.join(resourcesDir, "tunnel");
const bridgeDir = path.join(resourcesDir, "bridge");
const cloudAgentDir = path.join(resourcesDir, "cloud-agent");
const lspDir = path.join(resourcesDir, "lsp");
const skillsDir = path.join(resourcesDir, "skills");
const rootSkillsDir = path.resolve(rootDir, "resources/skills");

function findPnpmPackage(packageName: string, preferredVersion?: string): string {
  const pnpmDir = path.resolve(rootDir, "node_modules/.pnpm");
  if (!fs.existsSync(pnpmDir)) {
    throw new Error(`pnpm virtual store not found at ${pnpmDir}`);
  }
  const entries = fs.readdirSync(pnpmDir);
  const matches = entries.filter(
    (e) =>
      e.startsWith(packageName.replace("/", "+") + "@") ||
      e.startsWith(packageName + "@")
  );
  if (preferredVersion) {
    const pref = matches.find((m) => m.includes(`@${preferredVersion}`));
    if (pref) return path.join(pnpmDir, pref, "node_modules", packageName);
  }
  matches.sort().reverse();
  const match = matches[0];
  if (!match) {
    throw new Error(`Package ${packageName} not found in ${pnpmDir}`);
  }
  const pkgPath = path.join(pnpmDir, match, "node_modules", packageName);
  if (!fs.existsSync(pkgPath)) {
    throw new Error(`Expected package path does not exist: ${pkgPath}`);
  }
  return pkgPath;
}

function getEsbuildRunner(): string {
  try {
    const esbuildPkg = findPnpmPackage("esbuild");
    const esbuildBin = path.join(esbuildPkg, "bin/esbuild");
    if (fs.existsSync(esbuildBin)) {
      const header = fs.readFileSync(esbuildBin).slice(0, 32).toString("utf-8");
      if (header.startsWith("#!") || header.includes("use strict")) {
        return `node "${esbuildBin}"`;
      } else {
        try {
          fs.chmodSync(esbuildBin, 0o755);
        } catch {}
        return `"${esbuildBin}"`;
      }
    }
  } catch {}
  return "pnpm exec esbuild";
}

async function main() {
  console.log("=== LocalBridge Bundled Runtime Preparation ===");

  // 1. Clean only the controlled build outputs. This makes preparation
  // deterministic and prevents stale runtime or database files being shipped.
  for (const controlledDir of [
    runtimeDir,
    serverDir,
    runnerDir,
    bridgeDir,
    cloudAgentDir,
    lspDir,
    skillsDir,
  ]) {
    const relative = path.relative(resourcesDir, controlledDir);
    if (
      !relative ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      throw new Error(
        `Refusing to clean uncontrolled resource path: ${controlledDir}`
      );
    }
    fs.rmSync(controlledDir, { recursive: true, force: true });
  }

  // Prepare target directories
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.mkdirSync(serverDir, { recursive: true });
  fs.mkdirSync(runnerDir, { recursive: true });
  fs.mkdirSync(bridgeDir, { recursive: true });
  fs.mkdirSync(cloudAgentDir, { recursive: true });
  fs.mkdirSync(lspDir, { recursive: true });

  // Ensure workspace packages are freshly built from source before bundling server/runner.
  // Rebuilding packages is fast (<2s) and eliminates stale package bundle drift.
  console.log(
    "Building workspace packages to ensure latest code is bundled..."
  );
  child_process.execSync("pnpm -r --filter=./packages/* run build", {
    cwd: rootDir,
    stdio: "inherit",
  });

  // 2. Locate and verify Node.js binary
  const nodeSrc = process.execPath;
  console.log(`Checking Node.js source at: ${nodeSrc}`);

  const versionOutput = child_process
    .execFileSync(nodeSrc, ["-v"])
    .toString()
    .trim();
  console.log(`Node version: ${versionOutput}`);

  const isWin = process.platform === "win32";
  if (isWin) {
    if (versionOutput !== EXPECTED_NODE_VERSION) {
      throw new Error(
        `Expected Node version ${EXPECTED_NODE_VERSION}, got ${versionOutput}`
      );
    }
    const nodeBuffer = fs.readFileSync(nodeSrc);
    const nodeHash = crypto
      .createHash("sha256")
      .update(nodeBuffer)
      .digest("hex")
      .toLowerCase();
    console.log(`Node SHA-256: ${nodeHash}`);
    if (nodeHash !== EXPECTED_NODE_SHA256) {
      throw new Error(
        `Node SHA-256 mismatch! Expected ${EXPECTED_NODE_SHA256}, got ${nodeHash}`
      );
    }
  } else {
    if (!versionOutput.startsWith("v24.")) {
      console.warn(`Non-Windows Node version: ${versionOutput}`);
    }
  }

  const nodeExeName = isWin ? "node.exe" : "node";
  const destNodeExe = path.join(runtimeDir, nodeExeName);
  fs.copyFileSync(nodeSrc, destNodeExe);
  if (!isWin) {
    fs.chmodSync(destNodeExe, 0o755);
  }
  console.log(`-> Copied verified ${nodeExeName} to ${destNodeExe}`);

  // 2.1 Locate and copy uv binary for zero-pollution Python MCP & script execution
  const uvExeName = isWin ? "uv.exe" : "uv";

  const resolveScoopShimTarget = (shimPath: string): string | null => {
    const dir = path.dirname(shimPath);
    const base = path.basename(shimPath, path.extname(shimPath));
    const shimCandidates = [
      path.join(dir, `${base}.shim`),
      path.join(dir, `${path.basename(shimPath)}.shim`),
    ];

    for (const shimFile of shimCandidates) {
      if (!fs.existsSync(shimFile)) continue;

      try {
        const content = fs.readFileSync(shimFile, "utf-8");
        const match = content.match(/^\s*path\s*=\s*(.+)$/mi);
        if (!match) continue;

        let target = match[1].trim();
        target = target.replace(/^["']|["']$/g, "");

        if (target && fs.existsSync(target)) {
          return target;
        }
      } catch {}
    }

    // Fallback for the standard Scoop layout:
    // <scoop-root>\shims\uv.exe -> <scoop-root>\apps\uv\current\uv.exe
    if (/^shims$/i.test(path.basename(dir))) {
      const scoopRoot = path.resolve(dir, "..");
      const candidate = path.join(
        scoopRoot,
        "apps",
        "uv",
        "current",
        uvExeName
      );
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    return null;
  };

  const findUvViaScoop = (): string | null => {
    if (!isWin) return null;

    try {
      const prefix = child_process
        .execSync("scoop prefix uv", {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        })
        .trim()
        .split(/\r?\n/)[0]
        .trim()
        .replace(/^["']|["']$/g, "");

      if (prefix) {
        const candidate = path.join(prefix, uvExeName);
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    } catch {}

    return null;
  };

  const candidateUvPaths = [
    path.join(process.env.USERPROFILE || "", ".local/bin", uvExeName),
    process.env.UV_BIN || "",
    isWin && process.env.SCOOP
      ? path.join(process.env.SCOOP, "apps", "uv", "current", uvExeName)
      : "",
  ].filter((p): p is string => Boolean(p));

  let foundUvPath: string | null = null;

  for (const p of candidateUvPaths) {
    if (fs.existsSync(p)) {
      foundUvPath = p;
      break;
    }
  }

  if (!foundUvPath) {
    try {
      const whereLines = child_process
        .execSync(isWin ? "where.exe uv" : "which uv", {
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        })
        .trim()
        .split(/\r?\n/);

      for (const line of whereLines) {
        const candidate = line.trim();
        if (!candidate) continue;

        // Scoop 的 shims 目录下是启动器 shim，不是真实二进制。
        // 先尝试解析同名 .shim 文件，或按 Scoop 目录结构推导真实路径。
        if (isWin && /\\shims\\/i.test(candidate)) {
          const resolved = resolveScoopShimTarget(candidate);
          if (resolved) {
            foundUvPath = resolved;
            break;
          }
          continue;
        }

        if (fs.existsSync(candidate)) {
          foundUvPath = candidate;
          break;
        }
      }
    } catch {}
  }

  if (!foundUvPath) {
    foundUvPath = findUvViaScoop();
  }

  if (foundUvPath) {
    const destUvExe = path.join(runtimeDir, uvExeName);
    fs.copyFileSync(foundUvPath, destUvExe);
    if (!isWin) fs.chmodSync(destUvExe, 0o755);
    console.log(
      `-> Copied bundled Python engine ${uvExeName} from ${foundUvPath} to ${destUvExe}`
    );

    const uvxName = isWin ? "uvx.exe" : "uvx";
    const uvxSource = path.join(path.dirname(foundUvPath), uvxName);
    const destUvxExe = path.join(runtimeDir, uvxName);

    if (fs.existsSync(uvxSource)) {
      fs.copyFileSync(uvxSource, destUvxExe);
      if (!isWin) fs.chmodSync(destUvxExe, 0o755);
      console.log(
        `-> Copied bundled Python tool runner ${uvxName} from ${uvxSource} to ${destUvxExe}`
      );
    } else {
      // 某些安装方式下没有独立 uvx，回退复制 uv 本身。
      fs.copyFileSync(foundUvPath, destUvxExe);
      if (!isWin) fs.chmodSync(destUvxExe, 0o755);
      console.log(`-> Fallback copied ${uvExeName} to ${destUvxExe}`);
    }
  } else {
    console.warn(
      "-> Warning: uv binary not located, skipping bundled uv runtime."
    );
  }

  // 3. Bundle Server
  console.log("\nBundling @localbridge/server...");
  const serverEntry = path.resolve(rootDir, "apps/server/src/index.ts");
  const serverOut = path.join(serverDir, "index.js");
  const esbuildCmd = getEsbuildRunner();

  child_process.execSync(
    `${esbuildCmd} "${serverEntry}" --bundle --platform=node --format=esm --target=node24 --external:better-sqlite3 --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" --outfile="${serverOut}"`,
    { cwd: rootDir, stdio: "inherit" }
  );

  // Copy migrations
  const migrationsSrc = path.resolve(rootDir, "apps/server/src/db/migrations");
  const migrationsDest = path.join(serverDir, "migrations");
  if (fs.existsSync(migrationsSrc)) {
    fs.cpSync(migrationsSrc, migrationsDest, { recursive: true });
    console.log(`-> Copied migrations to ${migrationsDest}`);
  }

  // Copy better-sqlite3 native addon and package
  console.log(
    "Locating better-sqlite3 production native addon and dependencies..."
  );
  const betterSqlite3Root = findPnpmPackage("better-sqlite3", "13.0.3");

  const serverNodeModules = path.join(serverDir, "node_modules");
  fs.mkdirSync(serverNodeModules, { recursive: true });

  // 3a. Copy better-sqlite3
  const destBetterSqlite = path.join(serverNodeModules, "better-sqlite3");
  fs.mkdirSync(destBetterSqlite, { recursive: true });
  fs.copyFileSync(
    path.join(betterSqlite3Root, "package.json"),
    path.join(destBetterSqlite, "package.json")
  );
  fs.cpSync(
    path.join(betterSqlite3Root, "lib"),
    path.join(destBetterSqlite, "lib"),
    { recursive: true }
  );

  const prebuildsSrc = path.join(betterSqlite3Root, "prebuilds");
  const destRelease = path.join(destBetterSqlite, "build/Release");
  fs.mkdirSync(destRelease, { recursive: true });

  const targetPrebuild = path.join(
    betterSqlite3Root,
    "prebuilds",
    `${process.platform}-${process.arch}.node`
  );
  const buildReleaseNode = path.join(
    betterSqlite3Root,
    "build/Release/better_sqlite3.node"
  );
  const win32Node = path.join(
    betterSqlite3Root,
    "prebuilds/win32-x64.node"
  );

  if (fs.existsSync(targetPrebuild)) {
    fs.copyFileSync(
      targetPrebuild,
      path.join(destRelease, "better_sqlite3.node")
    );
    console.log(
      `-> Copied prebuilt better_sqlite3.node for ${process.platform}-${process.arch}`
    );
  } else if (fs.existsSync(buildReleaseNode)) {
    fs.copyFileSync(
      buildReleaseNode,
      path.join(destRelease, "better_sqlite3.node")
    );
    console.log(`-> Copied build/Release better_sqlite3.node`);
  } else if (isWin && fs.existsSync(win32Node)) {
    fs.copyFileSync(
      win32Node,
      path.join(destRelease, "better_sqlite3.node")
    );
    console.log(`-> Copied fallback win32-x64 better_sqlite3.node`);
  } else {
    const prebuildFiles = fs.existsSync(prebuildsSrc)
      ? fs.readdirSync(prebuildsSrc).filter((f) => f.endsWith(".node"))
      : [];
    if (prebuildFiles.length > 0) {
      fs.copyFileSync(
        path.join(prebuildsSrc, prebuildFiles[0]!),
        path.join(destRelease, "better_sqlite3.node")
      );
      console.log(`-> Copied fallback prebuild ${prebuildFiles[0]}`);
    }
  }

  // Also include bindings / file-uri-to-path if present
  try {
    const bindingsRoot = findPnpmPackage("bindings");
    const destBindings = path.join(serverNodeModules, "bindings");
    fs.mkdirSync(destBindings, { recursive: true });
    fs.copyFileSync(
      path.join(bindingsRoot, "package.json"),
      path.join(destBindings, "package.json")
    );
    fs.copyFileSync(
      path.join(bindingsRoot, "bindings.js"),
      path.join(destBindings, "bindings.js")
    );

    const fileUriRoot = findPnpmPackage("file-uri-to-path");
    const destFileUri = path.join(serverNodeModules, "file-uri-to-path");
    fs.mkdirSync(destFileUri, { recursive: true });
    fs.copyFileSync(
      path.join(fileUriRoot, "package.json"),
      path.join(destFileUri, "package.json")
    );
    fs.copyFileSync(
      path.join(fileUriRoot, "index.js"),
      path.join(destFileUri, "index.js")
    );
  } catch {
    // Optional for better-sqlite3 13+
  }

  console.log(`-> Packaged better-sqlite3 into ${serverNodeModules}`);

  // Server package.json
  fs.writeFileSync(
    path.join(serverDir, "package.json"),
    JSON.stringify(
      {
        name: "@localbridge/server-runtime",
        type: "module",
        license: "AGPL-3.0-only",
      },
      null,
      2
    ),
    "utf-8"
  );

  // 4. Bundle Runner
  console.log("\nBundling @localbridge/runner...");
  const runnerEntry = path.resolve(rootDir, "apps/runner/src/index.ts");
  const runnerOut = path.join(runnerDir, "index.js");

  child_process.execSync(
    `${esbuildCmd} "${runnerEntry}" --bundle --platform=node --format=esm --target=node24 --external:koffi --external:@koromix/* --external:node-pty --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" --outfile="${runnerOut}"`,
    { cwd: rootDir, stdio: "inherit" }
  );

  const runnerNodeModules = path.join(runnerDir, "node_modules");
  fs.mkdirSync(runnerNodeModules, { recursive: true });

  try {
    const koffiRoot = findPnpmPackage("koffi");
    fs.cpSync(koffiRoot, path.join(runnerNodeModules, "koffi"), {
      recursive: true,
    });
    console.log(`-> Packaged koffi into ${runnerNodeModules}`);
  } catch (err) {
    console.warn("Could not copy koffi:", err);
  }

  try {
    const pnpmDir = path.resolve(rootDir, "node_modules/.pnpm");
    const koromixDir = path.join(runnerNodeModules, "@koromix");
    fs.mkdirSync(koromixDir, { recursive: true });
    if (fs.existsSync(pnpmDir)) {
      const entries = fs.readdirSync(pnpmDir);
      for (const entry of entries) {
        if (entry.startsWith("@koromix+koffi-")) {
          const match = entry.match(/@koromix\+([a-zA-Z0-9_-]+)@/);
          if (match && match[1]) {
            const subName = match[1];
            const src = path.join(
              pnpmDir,
              entry,
              "node_modules/@koromix",
              subName
            );
            if (fs.existsSync(src)) {
              fs.cpSync(src, path.join(koromixDir, subName), {
                recursive: true,
              });
              // Remove musl subdirectories to prevent linuxdeploy architecture mismatch on glibc Linux
              const muslX64 = path.join(koromixDir, subName, "musl_x64");
              if (fs.existsSync(muslX64))
                fs.rmSync(muslX64, { recursive: true, force: true });
              const muslArm = path.join(koromixDir, subName, "musl_arm64");
              if (fs.existsSync(muslArm))
                fs.rmSync(muslArm, { recursive: true, force: true });
              console.log(
                `-> Packaged @koromix/${subName} into ${runnerNodeModules}`
              );
            }
          }
        }
      }
    }
  } catch (err) {
    console.warn("Could not copy @koromix packages:", err);
  }

  try {
    const nodePtyRoot = findPnpmPackage("node-pty");
    fs.cpSync(nodePtyRoot, path.join(runnerNodeModules, "node-pty"), {
      recursive: true,
    });
    console.log(`-> Packaged node-pty into ${runnerNodeModules}`);
  } catch (err) {
    console.warn("Could not copy node-pty:", err);
  }

  fs.writeFileSync(
    path.join(runnerDir, "package.json"),
    JSON.stringify(
      {
        name: "@localbridge/runner-runtime",
        type: "module",
        license: "AGPL-3.0-only",
      },
      null,
      2
    ),
    "utf-8"
  );
  console.log(`-> Bundled runner to ${runnerOut}`);

  // 4b. Prepare Tunnel Runtime (Cross-platform Windows / macOS / Linux)
  const tunnelBinNames = isWin
    ? ["tunnel-client-runtime-cloudflared.exe", "cloudflared.exe"]
    : [
        "tunnel-client-runtime-cloudflared",
        "cloudflared",
        "tunnel-client-runtime-cloudflared.exe",
        "cloudflared.exe",
      ];

  const hasTunnelBin = tunnelBinNames.some((name) =>
    fs.existsSync(path.join(tunnelDir, name))
  );
  const externalTunnelSource = path.resolve(
    rootDir,
    "../tunnel-client-runtime-cloudflared-v0.0.14-windows-amd64"
  );

  if (!hasTunnelBin) {
    if (fs.existsSync(externalTunnelSource)) {
      console.log(
        `Copying tunnel runtime from ${externalTunnelSource} to ${tunnelDir}...`
      );
      fs.cpSync(externalTunnelSource, tunnelDir, { recursive: true });
    } else {
      // Try to detect system cloudflared on Unix / PATH
      try {
        const whichCmd = isWin ? "where.exe cloudflared" : "which cloudflared";
        const found = child_process
          .execSync(whichCmd, {
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
          })
          .trim()
          .split(/\r?\n/)[0];
        if (found && fs.existsSync(found)) {
          const targetName = isWin ? "cloudflared.exe" : "cloudflared";
          const dest = path.join(tunnelDir, targetName);
          fs.copyFileSync(found, dest);
          if (!isWin) fs.chmodSync(dest, 0o755);
          console.log(`-> Copied system cloudflared (${found}) to ${dest}`);
        }
      } catch {}
    }
  }

  // Ensure any binaries inside tunnelDir have executable permissions on Unix
  if (!isWin && fs.existsSync(tunnelDir)) {
    for (const fName of fs.readdirSync(tunnelDir)) {
      const full = path.join(tunnelDir, fName);
      if (
        fs.statSync(full).isFile() &&
        !fName.endsWith(".json") &&
        !fName.endsWith(".txt") &&
        !fName.endsWith(".md") &&
        fName !== "LICENSE" &&
        fName !== "NOTICE"
      ) {
        try {
          fs.chmodSync(full, 0o755);
        } catch {}
      }
    }
  }

  // 4c. Prepare Bundled Language Server (typescript-language-server + typescript)
  console.log("\nBundling production Language Server dependencies...");
  const lspNodeModules = path.join(lspDir, "node_modules");
  fs.mkdirSync(lspNodeModules, { recursive: true });

  const tsLspRoot = findPnpmPackage("typescript-language-server");
  const destTsLsp = path.join(lspNodeModules, "typescript-language-server");
  fs.mkdirSync(destTsLsp, { recursive: true });
  fs.copyFileSync(
    path.join(tsLspRoot, "package.json"),
    path.join(destTsLsp, "package.json")
  );
  fs.cpSync(
    path.join(tsLspRoot, "lib"),
    path.join(destTsLsp, "lib"),
    { recursive: true }
  );
  console.log(`-> Copied typescript-language-server to ${destTsLsp}`);

  const tsRoot = findPnpmPackage("typescript");
  const destTs = path.join(lspNodeModules, "typescript");
  fs.mkdirSync(destTs, { recursive: true });
  fs.copyFileSync(
    path.join(tsRoot, "package.json"),
    path.join(destTs, "package.json")
  );
  fs.cpSync(path.join(tsRoot, "lib"), path.join(destTs, "lib"), {
    recursive: true,
  });
  if (fs.existsSync(path.join(tsRoot, "bin"))) {
    fs.cpSync(path.join(tsRoot, "bin"), path.join(destTs, "bin"), {
      recursive: true,
    });
  }
  if (fs.existsSync(path.join(tsRoot, "LICENSE.txt"))) {
    fs.copyFileSync(
      path.join(tsRoot, "LICENSE.txt"),
      path.join(destTs, "LICENSE.txt")
    );
  }
  console.log(`-> Copied typescript to ${destTs}`);

  fs.writeFileSync(
    path.join(lspDir, "package.json"),
    JSON.stringify(
      {
        name: "@localbridge/lsp-runtime",
        type: "module",
        license: "AGPL-3.0-only",
        private: true,
      },
      null,
      2
    ),
    "utf-8"
  );

  // 4d. Prepare Bundled Built-in Skills
  console.log("\nBundling production Built-in Skills...");
  if (fs.existsSync(rootSkillsDir)) {
    fs.cpSync(rootSkillsDir, skillsDir, { recursive: true });
    console.log(`-> Copied built-in skills to ${skillsDir}`);
  }

  // 4e. Prepare Bundled MCP Bridge
  console.log("\nBundling @localbridge/bridge (Nexus MCP Bridge)...");
  fs.mkdirSync(bridgeDir, { recursive: true });
  const bridgeEntry = path.resolve(rootDir, "apps/bridge/src/index.ts");
  const bridgeOut = path.join(bridgeDir, "index.js");

  child_process.execSync(
    `${esbuildCmd} "${bridgeEntry}" --bundle --platform=node --format=esm --target=node24 --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" --outfile="${bridgeOut}"`,
    { cwd: rootDir, stdio: "inherit" }
  );

  fs.writeFileSync(
    path.join(bridgeDir, "package.json"),
    JSON.stringify(
      {
        name: "@localbridge/bridge-runtime",
        type: "module",
        license: "AGPL-3.0-only",
        private: true,
      },
      null,
      2
    ),
    "utf-8"
  );

  // Do not ship local environment variables, bearer tokens or API keys in public installers.
  const bridgeInvSrc = path.resolve(
    rootDir,
    "apps/bridge/GAMEDEV_MCP_TOOLS_INVENTORY.json"
  );
  if (fs.existsSync(bridgeInvSrc)) {
    fs.copyFileSync(
      bridgeInvSrc,
      path.join(bridgeDir, "GAMEDEV_MCP_TOOLS_INVENTORY.json")
    );
    console.log(`-> Copied GAMEDEV_MCP_TOOLS_INVENTORY.json to ${bridgeDir}`);
  }
  const bridgeServersSrc = path.resolve(
    rootDir,
    "apps/bridge/src/generic-mcp/servers"
  );
  if (fs.existsSync(bridgeServersSrc)) {
    fs.cpSync(
      bridgeServersSrc,
      path.join(bridgeDir, "servers"),
      { recursive: true }
    );
    console.log(
      `-> Copied generic-mcp servers to ${path.join(bridgeDir, "servers")}`
    );
  }
  console.log(`-> Bundled MCP bridge to ${bridgeOut}`);

  // Optional local Cloud Agent: bundle only code, no credentials or user data.
  console.log("Bundling Nexus open-source Cloud Agent...");
  const agentSource = path.resolve(
    rootDir,
    "apps/nexus-open-cloud/local/agent.mjs"
  );
  const agentOutput = path.join(cloudAgentDir, "agent.mjs");
  child_process.execSync(
    `${esbuildCmd} "${agentSource}" --bundle --platform=node --format=esm --target=node24 --outfile="${agentOutput}"`,
    { cwd: rootDir, stdio: "inherit" }
  );
  fs.writeFileSync(
    path.join(cloudAgentDir, "README.txt"),
    [
      "Nexus Open Cloud Agent (open-source, opt-in)",
      "Run with bundled runtime/node.exe after configuring your environment.",
      "The Cloudflare root secret NEVER ships with Nexus and is never read by the local Agent.",
      "Enroll an independent device using the administrator's secure provisioning process.",
      "Device credentials are sealed to the Windows user by CurrentUser DPAPI.",
      "NEXUS_LOCAL_MCP_TOKEN is needed only for explicitly allowlisted local tools.",
      "NEXUS_REMOTE_ALLOWED_TOOLS is empty by default. Never auto-expose local tools.",
      "Never put any credentials into the installer or repository.",
    ].join("\r\n"),
    "utf8"
  );
  console.log(`-> Bundled opt-in Cloud Agent to ${agentOutput}`);

  // Compile standalone nexus-mcp-bridge launcher
  const launcherSrc = path.resolve(rootDir, "scripts/bridge-launcher.rs");
  const launcherExeName = isWin ? "nexus-mcp-bridge.exe" : "nexus-mcp-bridge";
  const launcherOut = path.join(bridgeDir, launcherExeName);
  if (fs.existsSync(launcherSrc)) {
    console.log(`Compiling standalone ${launcherExeName} launcher...`);
    child_process.execSync(
      `rustc -O "${launcherSrc}" -o "${launcherOut}"`,
      { cwd: rootDir, stdio: "inherit" }
    );
    if (!isWin) {
      fs.chmodSync(launcherOut, 0o755);
    }
    const pdb = path.join(bridgeDir, "nexus-mcp-bridge.pdb");
    if (fs.existsSync(pdb)) fs.rmSync(pdb, { force: true });
    console.log(`-> Compiled standalone launcher to ${launcherOut}`);
  }

  // 5. Verification Test
  console.log("\nVerifying bundled runtime integrity using bundled node.exe...");
  const verifyResult = child_process
    .execFileSync(
      destNodeExe,
      [
        "-e",
        "const Database = require('./node_modules/better-sqlite3'); const db = new Database(':memory:'); const res = db.prepare('SELECT 100 as result').get(); console.log('BETTER_SQLITE_VERIFIED:', res.result);",
      ],
      { cwd: serverDir }
    )
    .toString()
    .trim();

  console.log(`Addon verification output: ${verifyResult}`);
  if (!verifyResult.includes("BETTER_SQLITE_VERIFIED: 100")) {
    throw new Error(`Native addon verification failed: ${verifyResult}`);
  }

  // 6. Test starting server import with bundled node.exe
  const tmpBase = process.env.TEMP || process.env.TMPDIR || "/tmp";
  const selfTestDir = fs.mkdtempSync(
    path.join(
      fs.realpathSync.native(path.resolve(tmpBase)),
      "localbridge-resource-selftest-"
    )
  );
  let serverImportTest: string;
  try {
    serverImportTest = child_process
      .execFileSync(
        destNodeExe,
        [
          "-e",
          "import('./index.js'); setTimeout(() => { console.log('SERVER_IMPORT_OK'); process.exit(0); }, 500);",
        ],
        {
          cwd: serverDir,
          env: {
            ...process.env,
            LOCALBRIDGE_SERVER_PORT: "0",
            LOCALBRIDGE_SERVER_DB_PATH: path.join(selfTestDir, "selftest.db"),
            LOCALBRIDGE_LOG_LEVEL: "silent",
          },
        }
      )
      .toString()
      .trim();
  } finally {
    fs.rmSync(selfTestDir, { recursive: true, force: true });
  }

  console.log(`Server import verification: ${serverImportTest}`);

  // 7. Test starting runner import with bundled node.exe
  const runnerImportTest = child_process
    .execFileSync(
      destNodeExe,
      [
        "-e",
        "import('./index.js'); setTimeout(() => { console.log('RUNNER_IMPORT_OK'); process.exit(0); }, 500);",
      ],
      {
        cwd: runnerDir,
        env: {
          ...process.env,
          LOCALBRIDGE_RUNNER_TOKEN: "lbr_test_test_test_test_test_test_123",
          LOCALBRIDGE_SERVER_URL: "ws://127.0.0.1:1/ignore",
          LOCALBRIDGE_LOG_LEVEL: "silent",
        },
      }
    )
    .toString()
    .trim();

  console.log(`Runner import verification: ${runnerImportTest}`);

  // 7b. Test starting bridge import with bundled node.exe
  const bridgeImportTest = child_process
    .execFileSync(
      destNodeExe,
      [
        "-e",
        "import('./index.js'); setTimeout(() => { console.log('BRIDGE_IMPORT_OK'); process.exit(0); }, 500);",
      ],
      {
        cwd: bridgeDir,
        env: {
          ...process.env,
          PORT: "0",
          NEXUS_BRIDGE_PORT: "0",
          PUBLIC_BASE_URL:
            process.env.PUBLIC_BASE_URL || "http://127.0.0.1:8787",
          NEXUS_CORE_URL: "http://127.0.0.1:18080",
        },
      }
    )
    .toString()
    .trim();
  console.log(`Bridge import verification: ${bridgeImportTest}`);

  // 8. Test bundled Language Server with bundled node.exe and sanitized/empty PATH
  const lspCliPath = path.join(destTsLsp, "lib/cli.mjs");
  const tsserverPath = path.join(destTs, "lib/tsserver.js");
  if (!fs.existsSync(lspCliPath) || !fs.existsSync(tsserverPath)) {
    throw new Error("Bundled LSP files missing after packaging!");
  }
  const lspVersion = child_process
    .execFileSync(destNodeExe, [lspCliPath, "--version"], {
      env: isWin
        ? { PATH: "", SystemRoot: process.env.SystemRoot || "C:\\Windows" }
        : { PATH: process.env.PATH || "" },
    })
    .toString()
    .trim();
  console.log(`Language server verification (--version): ${lspVersion}`);
  if (!lspVersion.startsWith("6.")) {
    throw new Error(
      `Unexpected bundled typescript-language-server version: ${lspVersion}`
    );
  }

  const forbidden = fs
    .readdirSync(resourcesDir, { recursive: true, withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() && /(?:\.db|\.db-wal|\.db-shm|\.bak)$/i.test(entry.name)
    );
  if (forbidden.length > 0) {
    throw new Error(
      `Forbidden database artifact found in packaged resources: ${forbidden[0]!.name}`
    );
  }

  console.log(
    "\n=== Self-Contained Runtime Resources Successfully Prepared! ==="
  );
}

main().catch((err) => {
  console.error("Preparation failed:", err);
  process.exit(1);
});