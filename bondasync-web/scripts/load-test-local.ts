/**
 * Safe Local-Only Load Benchmark (500 -> 2,000 -> 5,000 virtual user requests).
 * HARD SAFETY LOCK: Refuses any target other than localhost / 127.0.0.1 so live
 * hulutera.com visitors are NEVER impacted!
 *
 * Usage: bun run scripts/load-test-local.ts [http://127.0.0.1:3099]
 */

const TARGET = (process.argv[2] ?? "http://127.0.0.1:3099").replace(/\/+$/, "");

function assertLocalTarget(urlStr: string): void {
  const parsed = new URL(urlStr);
  const host = parsed.hostname.toLowerCase();
  if (host !== "localhost" && host !== "127.0.0.1") {
    throw new Error(
      `SAFETY BLOCK: Refusing to run load test against non-local host "${host}". Only localhost / 127.0.0.1 allowed.`
    );
  }
}

const ROUTES = [
  "/",
  "/shops",
  "/categories",
  "/trending",
  "/map",
  "/api/search?q=iphone&limit=12",
];

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return Math.round(sorted[idx]!);
}

async function runWave(totalRequests: number, concurrency: number) {
  const latencies: number[] = [];
  const byRoute = new Map<string, number[]>();
  for (const r of ROUTES) byRoute.set(r, []);

  let errors = 0;
  let dispatched = 0;
  const startedAt = Date.now();

  async function worker(workerId: number) {
    while (true) {
      const idx = dispatched;
      if (idx >= totalRequests) break;
      dispatched += 1;
      const route = ROUTES[(idx + workerId) % ROUTES.length]!;
      const t0 = Date.now();
      try {
        const res = await fetch(`${TARGET}${route}`, {
          signal: AbortSignal.timeout(15_000),
        });
        await res.arrayBuffer();
        const ms = Date.now() - t0;
        if (res.status >= 400) errors += 1;
        latencies.push(ms);
        byRoute.get(route)?.push(ms);
      } catch {
        errors += 1;
        latencies.push(Date.now() - t0);
      }
    }
  }

  await Promise.all(
    Array.from({ length: concurrency }, (_, i) => worker(i))
  );

  const wallMs = Math.max(1, Date.now() - startedAt);
  latencies.sort((a, b) => a - b);
  const errPct = Math.round((errors / totalRequests) * 10000) / 100;
  const rps = Math.round((totalRequests / wallMs) * 1000);

  console.log(
    `Wave ${totalRequests} reqs (concurrency=${concurrency}, wall=${(wallMs / 1000).toFixed(1)}s) -> ${rps} req/s | p50=${percentile(latencies, 0.5)}ms | p95=${percentile(latencies, 0.95)}ms | p99=${percentile(latencies, 0.99)}ms | errors=${errors} (${errPct}%)`
  );

  for (const route of ROUTES) {
    const arr = (byRoute.get(route) ?? []).sort((a, b) => a - b);
    console.log(
      `   ${route.padEnd(32)} p50=${percentile(arr, 0.5)}ms  p95=${percentile(arr, 0.95)}ms  (n=${arr.length})`
    );
  }
}

async function main() {
  assertLocalTarget(TARGET);
  console.log(`[load-test-local] Warming ${TARGET}...`);
  for (const r of ROUTES) {
    const t0 = Date.now();
    const res = await fetch(`${TARGET}${r}`, {
      signal: AbortSignal.timeout(15_000),
    });
    await res.arrayBuffer();
    console.log(`   warm ${r} -> ${res.status} (${Date.now() - t0}ms)`);
  }

  await runWave(500, 25);
  await runWave(2000, 35);
  await runWave(5000, 50);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

export {};
