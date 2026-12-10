import assert from "node:assert/strict";
import config from "../next.config.mjs";

const previousMode = process.env.NODE_ENV;
try {
  for (const mode of ["development", "production"]) {
    process.env.NODE_ENV = mode;
    const rules = await config.headers();
    const assets = rules.find((rule) => rule.source === "/_next/static/:path*");
    const cache = assets?.headers.find((header) => header.key === "Cache-Control")?.value;
    assert.ok(cache, `${mode}: asset cache policy must be explicit`);
    if (mode === "development") {
      assert.match(cache, /no-store/, "Unversioned development chunks must not be cached");
      assert.doesNotMatch(cache, /immutable|max-age=31536000/);
      const recovery = rules.find((rule) => rule.source === "/")?.headers
        .find((header) => header.key === "Clear-Site-Data");
      assert.equal(recovery?.value, '"cache"', "Cache recovery must preserve cookies and storage");
    } else {
      assert.match(cache, /immutable/, "Production hashed assets should remain cacheable");
      assert.ok(!rules.some((rule) => rule.headers.some((header) => header.key === "Clear-Site-Data")),
        "Production must not evict browser caches");
    }
  }
  console.log("Asset cache checks passed for development and production.");
} finally {
  if (previousMode === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousMode;
}
