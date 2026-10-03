import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, copyFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { productPage } from "./product.js";

// Only public configuration enters this static build. The booking proxy stays on Railway.
export async function buildPages({
  origin = process.env.PRODUCT_SITE_ORIGIN || "https://karibu-stay.pages.dev",
  staffUrl = process.env.STAFF_WEB_URL ||
    "https://karibu-stay-production-5151.up.railway.app",
  directory = new URL("../dist/", import.meta.url),
} = {}) {
  const normalize = (value) => {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Error(
        "Public URLs must be HTTPS origins without credentials or paths",
      );
    return url.origin;
  };
  origin = normalize(origin);
  staffUrl = normalize(staffUrl);
  const css = await readFile(new URL("../public/product.css", import.meta.url));
  const js = await readFile(new URL("../public/product.js", import.meta.url));
  const version = createHash("sha256")
    .update(css)
    .update(js)
    .digest("hex")
    .slice(0, 12);
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  for (const locale of ["en", "sw"]) {
    const folder = new URL(`karibu/${locale}/`, directory);
    await mkdir(folder, { recursive: true });
    await writeFile(
      new URL("index.html", folder),
      productPage({ locale, origin, staffUrl, version, trailingSlash: true }),
    );
  }
  await copyFile(
    new URL("../public/product.css", import.meta.url),
    new URL("product.css", directory),
  );
  await copyFile(
    new URL("../public/product.js", import.meta.url),
    new URL("product.js", directory),
  );
  await writeFile(
    new URL("_redirects", directory),
    "/ /karibu/en/ 302\n/en /karibu/en/ 301\n/sw /karibu/sw/ 301\n",
  );
  await writeFile(
    new URL("_headers", directory),
    `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'
/product.css
  Cache-Control: public, max-age=3600
/product.js
  Cache-Control: public, max-age=3600
`,
  );
  await writeFile(
    new URL("robots.txt", directory),
    `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
  );
  await writeFile(
    new URL("sitemap.xml", directory),
    `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["en", "sw"].map((locale) => `<url><loc>${origin}/karibu/${locale}/</loc></url>`).join("")}</urlset>`,
  );
  await writeFile(
    new URL("404.html", directory),
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found · Karibu Stay</title><link rel="stylesheet" href="/product.css"><body class="product"><main class="manifesto"><span class="eyebrow">KARIBU STAY</span><h1>A little off course.</h1><p>This page could not be found.</p><a class="action" href="/karibu/en">Back to Karibu Stay ↗</a></main></body></html>',
  );
  return { origin, staffUrl, version };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = await buildPages();
  console.log(`Built bilingual public website for ${result.origin}`);
}
