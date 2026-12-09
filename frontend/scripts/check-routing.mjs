import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import config from "../next.config.mjs";

const frontendRoot = fileURLToPath(new URL("..", import.meta.url));
const srcRoot = join(frontendRoot, "src");

const redirects = await config.redirects();

const expectedAliases = [
  ["/login", "/g2p"],
  ["/signup", "/g2p"],
  ["/dashboard", "/g2p"],
  ["/g2p/dashboard", "/g2p"],
  ["/printshop", "/g2p/nearby"],
  ["/send", "/p2p?mode=send"],
];

for (const [source, destination] of expectedAliases) {
  const rule = redirects.find((entry) => entry.source === source);
  assert.ok(rule, `Missing redirect for ${source}`);
  assert.equal(rule.destination, destination, `Wrong destination for ${source}`);
  assert.equal(rule.permanent, false, `${source} must use a temporary (307) redirect`);
}

const priceRule = redirects.find((entry) => entry.source === "/price");
assert.ok(priceRule, "Existing /price redirect must be preserved");
assert.equal(priceRule.destination, "/pricing");
assert.equal(priceRule.permanent, true);

function collectSourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

const sourceFiles = collectSourceFiles(srcRoot);
for (const file of sourceFiles) {
  const contents = readFileSync(file, "utf8");
  assert.ok(
    !contents.includes("https://www.share2me.in"),
    `Stale www canonical URL found in ${file}`,
  );
}

const readSrc = (relativePath) =>
  readFileSync(join(srcRoot, relativePath), "utf8");

const auth = readSrc("auth.ts");
assert.ok(
  auth.includes('url.startsWith("/") && !url.startsWith("//")'),
  "Auth redirect must not treat protocol-relative URLs as relative paths",
);
assert.ok(
  auth.includes("return `${origin}${url}`;"),
  "Relative auth callbacks must stay on the visitor's current origin",
);

const g2pPage = readSrc("app/g2p/page.tsx");
assert.ok(
  g2pPage.includes('signIn("google", { callbackUrl: "/g2p" })'),
  "G2P login must explicitly return to /g2p",
);

const p2pPage = readSrc("app/p2p/page.tsx");
assert.ok(
  p2pPage.includes('params.set("mode", nextMode)'),
  "P2P mode toggle must write the mode to the URL",
);
assert.ok(
  p2pPage.includes("router.replace(`/p2p?${params.toString()}`, { scroll: false })"),
  "P2P mode toggle must update the URL without scrolling",
);

const sendPage = readSrc("app/send/page.tsx");
assert.ok(
  sendPage.includes('redirect("/p2p?mode=send")'),
  "/send must redirect to the P2P workspace",
);

const toolDiscovery = readSrc("components/ToolDiscovery.tsx");
assert.ok(
  toolDiscovery.includes('tool.phase === "ready"') &&
    toolDiscovery.includes('tool.category !== "ai"'),
  "Tool discovery must only promote ready, non-AI tools",
);
assert.ok(
  toolDiscovery.includes("data-tool-discovery"),
  "Tool discovery needs a stable browser-test hook",
);
assert.ok(
  toolDiscovery.includes("setTool(pickTool(DEFAULT_TOOL.slug))"),
  "Tool discovery must randomise after hydration",
);

const homePage = readSrc("app/page.tsx");
assert.ok(
  homePage.includes("<ToolDiscovery"),
  "The homepage must surface a rotating tool",
);

const sideRail = readSrc("components/SideRail.tsx");
assert.ok(
  sideRail.includes('<ToolDiscovery variant="folder"'),
  "The global More Apps sheet must surface a rotating tool",
);

const caddyfilePath = join(frontendRoot, "..", "caddy", "Caddyfile.prod");
assert.ok(
  existsSync(caddyfilePath),
  "Production Caddyfile must exist at caddy/Caddyfile.prod",
);
const caddyfile = readFileSync(caddyfilePath, "utf8");
const legacyRedirectMatch = caddyfile.match(
  /share2\.me,\s*www\.share2\.me(?:,\s*www\.share2me\.in)?\s*\{([\s\S]*?)\r?\n\}/,
);
assert.ok(
  legacyRedirectMatch,
  "Caddyfile.prod must declare a dedicated redirect block for share2.me and www.share2.me",
);
assert.ok(
  legacyRedirectMatch[1].includes("redir https://share2me.in{uri} 301"),
  "share2.me redirect block must preserve path/query and return HTTP 301 to https://share2me.in{uri}",
);
assert.ok(
  !legacyRedirectMatch[1].includes("import app_routes"),
  "share2.me redirect block must not serve duplicate app_routes directly",
);
assert.ok(
  /share2me\.in\s*\{\s*import app_routes/.test(caddyfile),
  "share2me.in block must serve app_routes directly",
);
assert.ok(
  /api\.share2\.me,\s*api\.share2me\.in\s*\{\s*reverse_proxy 10\.0\.1\.218:8000/.test(caddyfile),
  "api.share2.me must stay reverse-proxied to backend 10.0.1.218:8000 for backward compatibility",
);

const backendUrlHelper = readSrc("lib/backendUrl.ts");
assert.ok(
  backendUrlHelper.includes("export function getAgentServerUrl"),
  "backendUrl.ts must export getAgentServerUrl for out-of-browser print agent auth",
);
for (const panelFile of [
  "components/printshop/AgentSetupModal.tsx",
  "components/printshop/PrintShopPanel.tsx",
  "components/printshop/VendorOnboardingWizard.tsx",
]) {
  const contents = readSrc(panelFile);
  assert.ok(
    contents.includes("getAgentServerUrl()"),
    `${panelFile} must use getAgentServerUrl() when configuring the print agent`,
  );
  assert.ok(
    !/serverUrl:\s*(?:getBackendUrl\(|EXPRESS_BACKEND_URL)/.test(contents),
    `${panelFile} must never send same-origin getBackendUrl() as desktop agent serverUrl`,
  );
}

console.log(
  `Routing and tool-discovery checks passed (${redirects.length} redirects, ${sourceFiles.length} source files).`,
);
