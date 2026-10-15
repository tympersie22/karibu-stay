import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { buildPages } from "../src/build-pages.js";

test("Pages build has independent bilingual SEO, working staff links and no booking proxy", async () => {
  const temp = await mkdtemp(`${tmpdir()}/karibu-pages-`);
  try {
    await buildPages({
      directory: pathToFileURL(temp + "/"),
      origin: "https://karibu-stay.pages.dev",
      staffUrl: "https://staff.example.com",
    });
    for (const locale of ["en", "sw"]) {
      const html = await readFile(
        `${temp}/karibu/${locale}/index.html`,
        "utf8",
      );
      assert.match(html, new RegExp(`<html lang="${locale}">`));
      assert.match(
        html,
        new RegExp(
          `rel="canonical" href="https://karibu-stay.pages.dev/karibu/${locale}/"`,
        ),
      );
      assert.match(html, /href="https:\/\/staff.example.com"/);
      assert.doesNotMatch(html, /class="product-back"|data-back/);
      assert.match(html, /hreflang="sw"/);
      assert.match(html, /id="pricing"/);
      assert.match(html, /99,000/);
      assert.match(html, /249,000/);
      assert.match(html, new RegExp(`/start/${locale}\\?plan=growth`));
      assert.doesNotMatch(html, /549,000|Campaigns, upsells/);
      assert.match(html, /amka-labs.mbwanaally1088.workers.dev/);
      assert.doesNotMatch(html, /PUBLIC_BOOKING_PROXY_TOKEN|CLERK_SECRET_KEY/);
    }
    assert.match(
      await readFile(`${temp}/_headers`, "utf8"),
      /frame-ancestors 'none'/,
    );
    assert.equal(
      await readFile(`${temp}/_redirects`, "utf8"),
      "/ /karibu/en/ 302\n/en /karibu/en/ 301\n/sw /karibu/sw/ 301\n",
    );
    assert.deepEqual((await readdir(temp)).sort(), [
      "404.html",
      "_headers",
      "_redirects",
      "karibu",
      "product.css",
      "product.js",
      "robots.txt",
      "sitemap.xml",
    ]);
    const sitemap = await readFile(`${temp}/sitemap.xml`, "utf8");
    assert.match(sitemap, /karibu-stay.pages.dev\/karibu\/sw/);
    assert.doesNotMatch(sitemap, /railway|quiet-stay/);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
test("Pages rejects credentials and insecure URLs in public configuration", async () => {
  for (const origin of [
    "http://example.com",
    "https://secret@example.com",
    "https://example.com/?token=secret",
  ]) {
    await assert.rejects(buildPages({ origin }), /Public URLs/);
  }
});
