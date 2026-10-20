import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

let site,
  upstream,
  base,
  published = true,
  reference = false,
  seenToken = null;
before(async () => {
  upstream = http.createServer(async (req, res) => {
    if (req.url === "/v1/public/setup-requests") {
      seenToken = req.headers["x-public-booking-token"];
      res.writeHead(201, { "content-type": "application/json" });
      res.end(
        JSON.stringify({ request: { id: "setup-test", status: "received" } }),
      );
      return;
    }
    if (!published) {
      res.writeHead(404);
      res.end("{}");
      return;
    }
    res.setHeader("content-type", "application/json");
    if (req.url.startsWith("/v1/public/sites/test-hotel/availability")) {
      res.end(
        JSON.stringify({
          offers: [{ room_id: "test", room_type: "Suite", total_tzs: 300000 }],
        }),
      );
      return;
    }
    if (req.url.endsWith("/inquiries")) {
      seenToken = req.headers["x-public-booking-token"];
      res.writeHead(201);
      res.end(JSON.stringify({ inquiry: { id: "test" } }));
      return;
    }
    res.end(
      JSON.stringify({
        site: {
          name: "Test <Hotel>",
          is_reference: reference,
          jurisdiction: "zanzibar",
          tagline_en: "Rest by the <sea>",
          tagline_sw: "Pumzika karibu na bahari",
          description_en:
            "A synthetic hotel for testing search pages and safe markup.",
          description_sw:
            "Hoteli ya majaribio kwa kurasa za utafutaji na usalama.",
          contact_email: "test@example.test",
          booking_enabled: true,
          room_types: [{ room_type: "Suite", from_tzs: "300000" }],
        },
      }),
    );
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const upstreamPort = upstream.address().port;
  const port = 41000 + Math.floor(Math.random() * 10000);
  base = `http://127.0.0.1:${port}`;
  site = spawn(process.execPath, ["src/server.js"], {
    cwd: new URL("../", import.meta.url),
    env: {
      ...process.env,
      PORT: String(port),
      API_URL: `http://127.0.0.1:${upstreamPort}`,
      PUBLIC_ORIGIN: base,
      PUBLIC_SITE_SLUG: "test-hotel",
      PUBLIC_BOOKING_PROXY_TOKEN: "private-test-token",
    },
    stdio: "pipe",
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(base + "/health")).ok) return;
    } catch {}
    if (site.exitCode !== null) throw new Error("Public server exited");
    await delay(100);
  }
  throw new Error("Public server did not start");
});
after(async () => {
  if (site?.exitCode === null) {
    site.kill("SIGTERM");
    await new Promise((resolve) => site.once("exit", resolve));
  }
  if (upstream) await new Promise((resolve) => upstream.close(resolve));
});
test("renders bilingual crawlable pages with escaped hotel copy", async () => {
  const en = await fetch(base + "/en"),
    markup = await en.text();
  assert.equal(en.status, 200);
  assert.match(markup, /<html lang="en">/);
  assert.match(markup, /Test &lt;Hotel&gt;/);
  assert.doesNotMatch(markup, /Rest by the <sea>/);
  assert.match(markup, /rel="canonical"/);
  assert.match(markup, /hreflang="sw"/);
  assert.match(markup, /application\/ld\+json/);
  assert.match(markup, /does not hold a room/);
  const sw = await (await fetch(base + "/sw")).text();
  assert.match(sw, /<html lang="sw">/);
  assert.match(sw, /Ombi lako halizuii chumba/);
});
test("serves sitemap and proxies booking with a server-only credential", async () => {
  const robots = await (await fetch(base + "/robots.txt")).text();
  assert.match(robots, /Sitemap:/);
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  assert.match(sitemap, /\/en/);
  assert.match(sitemap, /\/sw/);
  const availability = await fetch(
    base + "/api/availability?arrival=2026-12-01&departure=2026-12-03",
  );
  assert.equal(availability.status, 200);
  const inquiry = await fetch(base + "/api/inquiries", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": "key" },
    body: "{}",
  });
  assert.equal(inquiry.status, 201);
  assert.equal(seenToken, "private-test-token");
  assert.doesNotMatch(
    await (await fetch(base + "/en")).text(),
    /private-test-token/,
  );
});
test("reference property supports exploration without search indexing or real guest contacts", async () => {
  reference = true;
  const response = await fetch(base + "/en"),
    markup = await response.text();
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.match(markup, /The Quiet Stay is fictional/);
  assert.match(markup, /alex@guest.example/);
  assert.doesNotMatch(markup, /application\/ld\+json/);
  assert.match(
    await (await fetch(base + "/robots.txt")).text(),
    /Disallow: \//,
  );
  const sitemap = await (await fetch(base + "/sitemap.xml")).text();
  assert.match(sitemap, /\/karibu\/en/);
  assert.doesNotMatch(sitemap, new RegExp(`<loc>${base}/en</loc>`));
});
test("returns noindex when the property is unpublished", async () => {
  published = false;
  const response = await fetch(base + "/en");
  assert.equal(response.status, 404);
  assert.equal(response.headers.get("x-robots-tag"), "noindex");
  assert.equal((await fetch(base + "/sitemap.xml")).status, 200);
  assert.equal((await fetch(base + "/karibu/en")).status, 200);
});
test("official site stays crawlable independently of the reference hotel", async () => {
  const root = await fetch(base + "/", { redirect: "manual" });
  assert.equal(root.headers.get("location"), "/karibu/en");
  const en = await fetch(base + "/karibu/en");
  const markup = await en.text();
  assert.equal(en.status, 200);
  assert.equal(en.headers.get("x-robots-tag"), null);
  assert.match(markup, /Less admin/);
  assert.match(markup, /role="tablist"/);
  assert.match(
    markup,
    /href="https:\/\/karibu-stay-production-5151.up.railway.app"/,
  );
  assert.match(markup, /hreflang="sw"/);
  assert.match(markup, /current finance release uses a TZS base ledger/);
  const sw = await (await fetch(base + "/karibu/sw")).text();
  assert.match(sw, /<html lang="sw">/);
  assert.match(sw, /Ukarimu zaidi/);
  assert.doesNotMatch(markup, /private-test-token/);
  assert.equal(
    (await fetch(base + "/product.css")).headers.get("content-type"),
    "text/css; charset=utf-8",
  );
});

test("setup request flow works independently of hotel publishing and rejects cross-site submissions", async () => {
  for (const locale of ["en", "sw"]) {
    const response = await fetch(base + "/start/" + locale + "?plan=growth");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("x-robots-tag"), /noindex/);
    const html = await response.text();
    assert.match(html, /id="setup-form"/);
    assert.match(html, /data-plan="growth"/);
    assert.match(html, /name="contact_consent"/);
    assert.doesNotMatch(html, /private-test-token/);
  }
  const rejected = await fetch(base + "/api/setup-requests", {
    method: "POST",
    headers: {
      origin: "https://attacker.example",
      "content-type": "application/json",
    },
    body: "{}",
  });
  assert.equal(rejected.status, 403);
  const invalidType = await fetch(base + "/api/setup-requests", {
    method: "POST",
    headers: { origin: base, "content-type": "text/plain" },
    body: "{}",
  });
  assert.equal(invalidType.status, 415);
  const oversized = await fetch(base + "/api/setup-requests", {
    method: "POST",
    headers: { origin: base, "content-type": "application/json" },
    body: "x".repeat(8001),
  });
  assert.equal(oversized.status, 413);
  const response = await fetch(base + "/api/setup-requests", {
    method: "POST",
    headers: {
      origin: base,
      "content-type": "application/json",
      "idempotency-key": "setup-key",
    },
    body: "{}",
  });
  assert.equal(response.status, 201);
  assert.equal(seenToken, "private-test-token");
  assert.match(
    await (await fetch(base + "/setup.js")).text(),
    /idempotency-key/,
  );
});
