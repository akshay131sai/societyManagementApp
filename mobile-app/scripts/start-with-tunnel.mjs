#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const envPath = path.join(appRoot, ".env");

const LOCAL_API_ORIGIN = process.env.LOCAL_API_ORIGIN || "http://127.0.0.1:8000";
const EXPO_PORT = process.env.EXPO_PORT || "8081";
const extraArgs = process.argv.slice(2);

function findCloudflared() {
  if (process.platform === "win32") {
    const candidates = [
      "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
      "C:\\Program Files\\cloudflared\\cloudflared.exe",
    ];
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
  }
  return "cloudflared";
}

function writeEnvUrl(apiUrl) {
  let content = "";
  if (fs.existsSync(envPath)) {
    content = fs.readFileSync(envPath, "utf8");
  }
  const line = `EXPO_PUBLIC_API_URL=${apiUrl}`;
  if (/^EXPO_PUBLIC_API_URL=.*$/m.test(content)) {
    content = content.replace(/^EXPO_PUBLIC_API_URL=.*$/m, line);
  } else {
    content = content.trimEnd() ? `${content.trimEnd()}\n${line}\n` : `${line}\n`;
  }
  fs.writeFileSync(envPath, content, "utf8");
}

function startTunnel(label, targetUrl) {
  return new Promise((resolve, reject) => {
    const bin = findCloudflared();
    console.log(`[tunnel:${label}] Starting Cloudflare tunnel -> ${targetUrl}`);

    const cf = spawn(bin, ["tunnel", "--url", targetUrl, "--no-autoupdate"], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error(`Timed out waiting for ${label} Cloudflare tunnel URL (30s).`));
      }
    }, 30000);

    const onChunk = (chunk) => {
      const text = chunk.toString();
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match && !settled) {
        settled = true;
        clearTimeout(timeout);
        resolve({ cf, tunnelOrigin: match[0] });
      }
    };

    cf.stdout.on("data", onChunk);
    cf.stderr.on("data", onChunk);

    cf.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(
          new Error(
            `Could not start cloudflared for ${label} (${err.message}). Ensure cloudflared is installed.`,
          ),
        );
      }
    });

    cf.on("exit", (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error(`cloudflared (${label}) exited unexpectedly with code ${code}.`));
      }
    });
  });
}

async function main() {
  const [apiTunnel, expoTunnel] = await Promise.all([
    startTunnel("api", LOCAL_API_ORIGIN),
    startTunnel("expo", `http://127.0.0.1:${EXPO_PORT}`),
  ]);

  const apiUrl = `${apiTunnel.tunnelOrigin}/api/v1`;
  const expoHost = expoTunnel.tunnelOrigin.replace(/^https?:\/\//i, "");
  const shareableExpUrl = `exp://${expoHost}`;

  writeEnvUrl(apiUrl);
  console.log("\n==============================================================");
  console.log(` Backend API URL : ${apiUrl}`);
  console.log(` Expo Web/HTTPS  : ${expoTunnel.tunnelOrigin}`);
  console.log(` Share Expo Go   : ${shareableExpUrl}`);
  console.log(` Saved .env      : ${envPath}`);
  console.log("==============================================================\n");
  console.log("[expo] Starting Expo dev server...\n");

  const expoCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  const expo = spawn(expoCmd, ["expo", "start", "--port", EXPO_PORT, ...extraArgs], {
    cwd: appRoot,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      EXPO_PUBLIC_API_URL: apiUrl,
      EXPO_PACKAGER_PROXY_URL: expoTunnel.tunnelOrigin,
    },
  });

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const proc of [apiTunnel.cf, expoTunnel.cf]) {
      try {
        if (!proc.killed) proc.kill();
      } catch {
        // ignore
      }
    }
  };

  process.on("SIGINT", () => {
    cleanup();
    try {
      expo.kill("SIGINT");
    } catch {
      // ignore
    }
  });
  process.on("SIGTERM", () => {
    cleanup();
    try {
      expo.kill("SIGTERM");
    } catch {
      // ignore
    }
  });

  expo.on("exit", (code) => {
    cleanup();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(`[tunnel] Error: ${err.message}`);
  process.exit(1);
});
