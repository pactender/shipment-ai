#!/usr/bin/env node
/**
 * Shipment AI — Zero-dependency Cloudflare Workers + Static Assets deployer (Node.js 22+).
 * Uploads the static Next.js export (web/out/) and bundled TypeScript Worker (worker/dist/index.mjs)
 * directly to the Cloudflare REST API with observability logs & traces enabled.
 *
 * Usage:
 *   node scripts/deploy_cloudflare.mjs --dry-run
 *   CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=... node scripts/deploy_cloudflare.mjs
 *
 * Never logs or persists API tokens.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SCRIPT_NAME = process.env.CLOUDFLARE_WORKER_NAME || "shipment-ai";
const COMPAT_DATE = "2026-12-26";
const ASSETS_DIR = path.resolve("web/out");
const WORKER_FILE = path.resolve("worker/dist/index.mjs");
const DRY_RUN = process.argv.includes("--dry-run");

const MIME = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "application/javascript; charset=utf-8"],
  [".mjs", "application/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".woff2", "font/woff2"],
  [".txt", "text/plain; charset=utf-8"],
  [".py", "text/x-python; charset=utf-8"],
  [".sh", "text/x-shellscript; charset=utf-8"],
  [".ps1", "text/plain; charset=utf-8"],
  [".ico", "image/x-icon"],
]);

function walkFiles(dir, root = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, root, out);
    } else if (entry.isFile()) {
      const rel = "/" + path.relative(root, full).split(path.sep).join("/");
      const bytes = fs.readFileSync(full);
      const ext = path.extname(full).toLowerCase();
      // Cloudflare Workers assets manifest requires 2..32 char even-length hex hash.
      const hash = crypto.createHash("sha256").update(bytes).update(ext).digest("hex").slice(0, 32);
      out.push({
        route: rel,
        full,
        bytes,
        size: bytes.byteLength,
        hash,
        contentType: MIME.get(ext) || "application/octet-stream",
      });
    }
  }
  return out;
}

async function cfRequest(url, options = {}) {
  const resp = await fetch(url, options);
  const text = await resp.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Cloudflare API non-JSON HTTP ${resp.status}: ${text.slice(0, 240)}`);
  }
  if (!resp.ok || json.success === false) {
    const errs = (json.errors || []).map((e) => `${e.code}: ${e.message}`).join("; ");
    throw new Error(`Cloudflare API HTTP ${resp.status} ${errs || text.slice(0, 240)}`);
  }
  return json.result;
}

function assertExists(p, hint) {
  if (!fs.existsSync(p)) {
    console.error(`Missing ${p}. ${hint}`);
    process.exit(1);
  }
}

assertExists(ASSETS_DIR, 'Run: $env:NEXT_EXPORT="1"; $env:NEXT_PUBLIC_API_URL=""; npm --prefix web run build');
assertExists(WORKER_FILE, "Run: web\\node_modules\\.bin\\tsc.cmd -p worker\\tsconfig.json --noEmit false --outDir worker\\dist");

const files = walkFiles(ASSETS_DIR);
const byHash = new Map();
const manifest = {};
let totalBytes = 0;
for (const f of files) {
  manifest[f.route] = { hash: f.hash, size: f.size };
  byHash.set(f.hash, f);
  totalBytes += f.size;
}
const workerCode = fs.readFileSync(WORKER_FILE);

console.log(
  JSON.stringify(
    {
      worker: SCRIPT_NAME,
      compatibility_date: COMPAT_DATE,
      worker_bytes: workerCode.byteLength,
      asset_files: files.length,
      asset_total_bytes: totalBytes,
      dry_run: DRY_RUN,
    },
    null,
    2,
  ),
);

if (DRY_RUN) {
  console.log("DRY RUN OK — manifest built cleanly, zero network calls made.");
  process.exit(0);
}

const token = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
const accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
if (!token || !accountId) {
  console.error("Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID in your environment. Never commit credentials.");
  process.exit(1);
}

const authHeader = { Authorization: `Bearer ${token}` };
const base = `https://api.cloudflare.com/client/v4/accounts/${accountId}`;

// 1. Start static assets upload session
console.log("1/4 Creating assets upload session...");
const session = await cfRequest(`${base}/workers/scripts/${SCRIPT_NAME}/assets-upload-session`, {
  method: "POST",
  headers: { ...authHeader, "Content-Type": "application/json" },
  body: JSON.stringify({ manifest }),
});

let completionJwt = session.jwt;
const buckets = session.buckets || [];

// 2. Upload only missing asset buckets (base64 multipart FormData)
console.log(`2/4 Uploading ${buckets.length} asset bucket(s)...`);
for (const bucket of buckets) {
  const form = new FormData();
  for (const hash of bucket) {
    const f = byHash.get(hash);
    if (!f) throw new Error(`Bucket referenced unknown hash ${hash}`);
    const b64 = f.bytes.toString("base64");
    form.append(hash, new Blob([b64], { type: f.contentType }), hash);
  }
  const res = await cfRequest(`${base}/workers/assets/upload?base64=true`, {
    method: "POST",
    headers: { Authorization: `Bearer ${completionJwt}` },
    body: form,
  });
  if (res && res.jwt) completionJwt = res.jwt;
}

// 3. Upload Worker ES module + assets completion JWT + observability config
console.log("3/4 Uploading Worker module & metadata...");
const metadata = {
  main_module: "index.mjs",
  compatibility_date: COMPAT_DATE,
  bindings: [{ type: "assets", name: "ASSETS" }],
  assets: {
    jwt: completionJwt,
    config: {
      html_handling: "auto-trailing-slash",
      not_found_handling: "404-page",
      run_worker_first: ["/healthz", "/v1/*"],
    },
  },
  observability: {
    enabled: true,
    logs: { enabled: true, invocation_logs: true },
    traces: { enabled: true },
  },
};

const workerForm = new FormData();
workerForm.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
workerForm.append("index.mjs", new Blob([workerCode], { type: "application/javascript+module" }), "index.mjs");

await cfRequest(`${base}/workers/scripts/${SCRIPT_NAME}`, {
  method: "PUT",
  headers: authHeader,
  body: workerForm,
});

// 4. Enable workers.dev subdomain route
console.log("4/4 Enabling workers.dev route...");
await cfRequest(`${base}/workers/scripts/${SCRIPT_NAME}/subdomain`, {
  method: "POST",
  headers: { ...authHeader, "Content-Type": "application/json" },
  body: JSON.stringify({ enabled: true }),
});

const sub = await cfRequest(`${base}/workers/subdomain`, { headers: authHeader });
const liveUrl = `https://${SCRIPT_NAME}.${sub.subdomain}.workers.dev`;
console.log(`DEPLOYED: ${liveUrl}`);
