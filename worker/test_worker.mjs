import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const modPath = fs.existsSync(path.join(__dirname, "dist/index.mjs"))
  ? "./dist/index.mjs"
  : "./.cloudflare/output/v1/workers/default/bundle/index.js";
const {
  default: worker,
  classifySafeUrl,
  extractCoreEntity,
  matchConversationalIntent,
  relevanceScore,
  safeEvalMath,
  solveStem,
} = await import(modPath);

// 1. Safe recursive-descent math evaluator
assert.ok(Math.abs(safeEvalMath("sqrt(2)^2") - 2) < 1e-9);
assert.equal(safeEvalMath("2^3^2"), 512);
assert.ok(Math.abs(safeEvalMath("sin(pi/2)") - 1) < 1e-9);
assert.ok(Math.abs(safeEvalMath("log(1000)") - 3) < 1e-9);
assert.ok(Math.abs(safeEvalMath("ln(e)") - 1) < 1e-9);
assert.equal(safeEvalMath("-(3 + 4) * 2"), -14);
assert.throws(() => safeEvalMath("10 / 0"));
assert.throws(() => safeEvalMath("2^500"));
assert.throws(() => safeEvalMath("process.exit(1)"));
assert.throws(() => safeEvalMath("constructor()"));
assert.throws(() => safeEvalMath("sqrt(-1)"));
assert.throws(() => safeEvalMath("ln(0)"));

// 2. Chemistry molar mass (including nested parens) & quadratic solver
const h2so4 = solveStem("molar mass H2SO4");
assert.equal(h2so4?.kind, "chemistry_molar_mass");
assert.equal(h2so4?.exact, "98.0720 g/mol");

const caoh2 = solveStem("molar mass Ca(OH)2");
assert.equal(caoh2?.kind, "chemistry_molar_mass");
assert.equal(caoh2?.exact, "74.0920 g/mol");

const nh4so4 = solveStem("M((NH4)2SO4)");
assert.equal(nh4so4?.kind, "chemistry_molar_mass");
assert.ok(Math.abs(nh4so4?.numeric - 132.134) < 0.01);

const quad = solveStem("x^2 - 5x + 6 = 0");
assert.equal(quad?.kind, "equation");
assert.equal(quad?.exact, "2, 3");

const quadComplex = solveStem("x^2 + 1 = 0");
assert.equal(quadComplex?.kind, "equation_complex");
assert.equal(quadComplex?.exact, "0 - 1i, 0 + 1i");

// Regression tests for real live bugs caught in bug-hunt:
assert.equal(solveStem("solve 3*x^2 - 12 = 0")?.exact, "-2, 2");
assert.equal(solveStem("15% of 240")?.exact, "36");
assert.equal(solveStem("2x + 6 = 14")?.exact, "4");
assert.equal(solveStem("diff(sin(x), x)")?.exact, "cos(x)");
assert.equal(solveStem("diff(x^3, x)")?.exact, "3*x^2");
assert.equal(solveStem("diff(sin(x)*x^2, x)")?.exact, "x^2*cos(x) + 2*x*sin(x)");
assert.equal(extractCoreEntity("how does photosynthesis work").toLowerCase(), "photosynthesis");
assert.equal(extractCoreEntity("Who is narendra modi and what he doing in 2026?").toLowerCase(), "narendra modi");
assert.equal(extractCoreEntity("latest AI news 2026").toLowerCase(), "ai");
assert.ok(matchConversationalIntent("hello")?.includes("Shipment AI"));
assert.ok(matchConversationalIntent("who are you?")?.includes("NOT a logistics product"));
assert.ok(matchConversationalIntent("what can you do?")?.includes("molar mass Ca(OH)2"));
assert.equal(solveStem("5 miles to km")?.exact, "8.04672 km");
assert.equal(solveStem("100 F to C")?.exact, "37.77778 c");
assert.equal(solveStem("integrate x^2")?.exact, "0.333333*x^3 + C");
assert.equal(solveStem("integral of sin(x)")?.exact, "-cos(x) + C");
assert.equal(relevanceScore("best Elden Ring builds", "WhatsApp Web download", "https://web.whatsapp.com/"), 0);
assert.equal(relevanceScore("best Elden Ring builds", "Dex with Str build for Elden ring", "https://gaming.stackexchange.com/"), 1);
assert.equal(classifySafeUrl("https://www.ign.com/wikis/elden-ring").tier, "gaming");

// 3. URL safety / SSRF filter
for (const bad of [
  "http://example.com",
  "https://localhost/secret",
  "https://127.0.0.1/admin",
  "https://169.254.169.254/latest/meta-data/",
  "https://[::1]/",
  "https://user:pass@example.com/",
  "https://bit.ly/abc123",
  "https://xn--pple-43d.com/",
  "https://malware.zip/file",
  "https://internal.local/",
]) {
  assert.equal(classifySafeUrl(bad).ok, false, `Expected blocked: ${bad}`);
}
assert.equal(classifySafeUrl("https://arxiv.org/abs/1706.03762").tier, "official");
assert.equal(classifySafeUrl("https://en.wikipedia.org/wiki/Transformer").tier, "reference");
assert.equal(classifySafeUrl("https://example.org/docs").tier, "https_verified");

// 4. Worker fetch() handler contract + security headers + zero leaks
const mockEnv = {
  ASSETS: {
    fetch: async (req) => new Response(`static:${new URL(req.url).pathname}`, { status: 200 }),
  },
};

const hResp = await worker.fetch(new Request("https://shipment-ai.test/healthz"), mockEnv);
assert.equal(hResp.status, 200);
assert.equal(hResp.headers.get("X-Content-Type-Options"), "nosniff");
assert.equal(hResp.headers.get("X-Frame-Options"), "DENY");
assert.ok(hResp.headers.get("Strict-Transport-Security")?.includes("max-age="));
assert.ok(hResp.headers.get("Content-Security-Policy")?.includes("default-src 'self'"));
assert.ok(hResp.headers.get("Permissions-Policy")?.includes("camera=()"));
const hData = await hResp.json();
assert.equal(hData.status, "ok");
assert.equal(hData.lab_model_loaded, false);

const metaResp = await worker.fetch(new Request("https://shipment-ai.test/v1/meta"), mockEnv);
const metaText = await metaResp.text();
assert.ok(!/RTX|GeForce|C:\\Users\\|\/Users\/|\/home\//i.test(metaText), "Meta leaked host info!");

const solveResp = await worker.fetch(
  new Request("https://shipment-ai.test/v1/assistant/solve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ expression: "molar mass Ca(OH)2" }),
  }),
  mockEnv,
);
assert.equal(solveResp.status, 200);
assert.equal((await solveResp.json()).exact, "74.0920 g/mol");

const badModelResp = await worker.fetch(
  new Request("https://shipment-ai.test/v1/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Provider-Api-Key": "fake" },
    body: JSON.stringify({
      question: "hi",
      provider: "openrouter",
      model: "bad model; rm -rf /",
      use_web_search: false,
    }),
  }),
  mockEnv,
);
assert.equal(badModelResp.status, 400);

const labResp = await worker.fetch(new Request("https://shipment-ai.test/v1/chat/stream", { method: "POST" }), mockEnv);
assert.equal(labResp.status, 503);

const staticResp = await worker.fetch(new Request("https://shipment-ai.test/cli"), mockEnv);
assert.equal(staticResp.status, 200);
assert.equal(staticResp.headers.get("X-Frame-Options"), "DENY");
assert.equal(await staticResp.text(), "static:/cli");

const installResp = await worker.fetch(new Request("https://shipment-ai.test/install/install.ps1"), mockEnv);
assert.equal(installResp.status, 200);
assert.equal(installResp.headers.get("Content-Type"), "text/plain; charset=utf-8");
assert.equal(installResp.headers.get("Cache-Control"), "no-cache");

// 5. Workers AI binding path (mocked): grounded answer + follow-up parsing + stray citation stripping
const aiEnv = {
  ...mockEnv,
  AI: {
    run: async () => ({
      response:
        "3*x^2 - 12 = 0 has roots -2 and 2 [99].\n\n- Divide by 3: x^2 = 4\n- Take square roots: x = ±2\n<<<FOLLOW_UPS>>>\nSolve x^2 - 9 = 0\nFactor 3x^2 - 12\nPlot y = 3x^2 - 12",
    }),
  },
};
const aiResp = await worker.fetch(
  new Request("https://shipment-ai.test/v1/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "solve 3*x^2 - 12 = 0", use_web_search: false }),
  }),
  aiEnv,
);
assert.equal(aiResp.status, 200);
const aiData = await aiResp.json();
assert.equal(aiData.provider.mode, "workers_ai");
assert.equal(aiData.stem_result.exact, "-2, 2");
assert.ok(!aiData.answer.includes("[99]"), "Stray out-of-range citation was not stripped!");
assert.equal(aiData.follow_ups.length, 3);

// Graceful fallback when Workers AI throws (e.g. daily neuron cap)
const failAiEnv = {
  ...mockEnv,
  AI: {
    run: async () => {
      throw new Error("quota exceeded");
    },
  },
};
const fbResp = await worker.fetch(
  new Request("https://shipment-ai.test/v1/assistant/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "solve 3*x^2 - 12 = 0", use_web_search: false }),
  }),
  failAiEnv,
);
assert.equal(fbResp.status, 200);
const fbData = await fbResp.json();
assert.equal(fbData.provider.mode, "zero_key_local");
assert.equal(fbData.stem_result.exact, "-2, 2");

// 6. Tavily primary search path (mocked fetch) + zero secret leak in /healthz
const realFetch = globalThis.fetch;
let sawBearer = false;
globalThis.fetch = async (input, init) => {
  const u = typeof input === "string" ? input : input.url;
  if (u === "https://api.tavily.com/search") {
    sawBearer = init?.headers?.Authorization === "Bearer tvly-test-secret-do-not-leak";
    return new Response(
      JSON.stringify({
        answer: "Elden Ring Shadow of the Erdtree favors bleed and sorcery builds.",
        results: [
          {
            title: "Best Elden Ring Builds Guide",
            url: "https://www.ign.com/wikis/elden-ring/Best_Builds",
            content: "Top builds include Bleed Katana and Sorcery Astrologer.",
          },
          {
            title: "Blocked HTTP result",
            url: "http://insecure.example.com/bad",
            content: "Should be dropped by classifySafeUrl.",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }
  return realFetch(input, init);
};
try {
  const tvEnv = { ...mockEnv, TAVILY_API_KEY: "tvly-test-secret-do-not-leak" };
  const tvHealth = await worker.fetch(new Request("https://shipment-ai.test/healthz"), tvEnv);
  const tvHealthText = await tvHealth.text();
  assert.ok(!tvHealthText.includes("tvly-test-secret"), "Tavily key leaked in /healthz!");
  assert.equal(JSON.parse(tvHealthText).search_engine, "tavily");

  const tvChat = await worker.fetch(
    new Request("https://shipment-ai.test/v1/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: "best Elden Ring builds",
        use_web_search: true,
        focus_mode: "detailed",
        history: [{ role: "user", content: "I like katana builds" }],
      }),
    }),
    tvEnv,
  );
  assert.equal(tvChat.status, 200);
  assert.equal(sawBearer, true);
  const tvData = await tvChat.json();
  assert.equal(tvData.web_results.length, 1, "HTTP result must be filtered out!");
  assert.equal(tvData.web_results[0].safety_tier, "gaming");
  assert.equal(tvData.web_results[0].citation_index, 1);
} finally {
  globalThis.fetch = realFetch;
}

console.log("ALL WORKER TESTS PASSED (math, nested chemistry, quadratic, units, integrals, relevance, AI Mode, Tavily, SSRF, headers, zero leaks)");
