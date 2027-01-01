/**
 * Mission 47: Automated Production / Local Full-Stack Smoke Check.
 * Usage: bun run scripts/smoke-check.ts [baseUrl]
 * Default baseUrl: https://www.hulutera.com
 */

const BASE_URL = (process.argv[2] ?? "https://www.hulutera.com").replace(/\/+$/, "");

interface CheckSpec {
  path: string;
  expectStatus: number;
  expectContains?: string;
}

const CHECKS: CheckSpec[] = [
  { path: "/", expectStatus: 200, expectContains: "HuluTera" },
  { path: "/shops", expectStatus: 200, expectContains: "Telegram" },
  { path: "/categories", expectStatus: 200, expectContains: "Categories" },
  { path: "/trending", expectStatus: 200, expectContains: "HuluTera" },
  { path: "/map", expectStatus: 200, expectContains: "OpenStreetMap" },
  { path: "/sitemap.xml", expectStatus: 200, expectContains: "<urlset" },
  { path: "/feed.xml", expectStatus: 200, expectContains: "<rss" },
  { path: "/robots.txt", expectStatus: 200, expectContains: "Sitemap:" },
  { path: "/api/health/deep", expectStatus: 200, expectContains: "uptimeKuma" },
];

async function main() {
  console.log(`[smoke] Running ${CHECKS.length} checks against ${BASE_URL}...`);
  let failed = 0;

  for (const check of CHECKS) {
    const url = `${BASE_URL}${check.path}`;
    const t0 = Date.now();
    try {
      const res = await fetch(url, { redirect: "follow" });
      const elapsed = Date.now() - t0;
      const body = await res.text();
      const statusOk = res.status === check.expectStatus;
      const contentOk = !check.expectContains || body.includes(check.expectContains);

      if (statusOk && contentOk) {
        console.log(`  PASS ${check.path} (${res.status} · ${elapsed}ms)`);
      } else {
        failed += 1;
        console.error(
          `  FAIL ${check.path} (status=${res.status}, contentOk=${contentOk}, ${elapsed}ms)`
        );
      }
    } catch (err) {
      failed += 1;
      console.error(`  ERR  ${check.path}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (failed > 0) {
    console.error(`[smoke] ${failed} check(s) failed.`);
    process.exit(1);
  }
  console.log(`[smoke] All ${CHECKS.length} checks passed!`);
}

main();

export {};
