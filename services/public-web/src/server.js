import { createHash } from "node:crypto";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { productPage } from "./product.js";
import { setupPage } from "./commercial.js";

const api = process.env.API_URL?.replace(/\/$/, "");
const slug = process.env.PUBLIC_SITE_SLUG;
const origin = process.env.PUBLIC_ORIGIN?.replace(/\/$/, "");
const bookingToken = process.env.PUBLIC_BOOKING_PROXY_TOKEN;
if (!api || !slug || !origin || !/^https?:\/\//.test(origin) || !bookingToken)
  throw new Error(
    "API_URL, PUBLIC_SITE_SLUG, PUBLIC_ORIGIN and PUBLIC_BOOKING_PROXY_TOKEN are required",
  );
const css = await readFile(new URL("../public/site.css", import.meta.url));
const script = await readFile(new URL("../public/site.js", import.meta.url));
const productCss = await readFile(
  new URL("../public/product.css", import.meta.url),
);
const productScript = await readFile(
  new URL("../public/product.js", import.meta.url),
);
const setupScript = await readFile(
  new URL("../public/setup.js", import.meta.url),
);
const staffUrl =
  process.env.STAFF_WEB_URL?.replace(/\/$/, "") ||
  "https://karibu-stay-production-5151.up.railway.app";
const productOrigin = process.env.PRODUCT_SITE_ORIGIN?.replace(/\/$/, "");
if (
  productOrigin &&
  (new URL(productOrigin).protocol !== "https:" ||
    new URL(productOrigin).origin !== productOrigin)
)
  throw new Error("PRODUCT_SITE_ORIGIN must be an HTTPS origin");
const assetVersion = createHash("sha256")
  .update(css)
  .update(script)
  .update(productCss)
  .update(productScript)
  .update(setupScript)
  .digest("hex")
  .slice(0, 12);
const safe = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );
const send = (
  res,
  status,
  body,
  type = "text/html; charset=utf-8",
  extra = {},
) => {
  res.writeHead(status, {
    "content-type": type,
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "content-security-policy":
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'",
    ...extra,
  });
  res.end(body);
};
const html = (site, locale) => {
  const sw = locale === "sw";
  const tagline = site[`tagline_${locale}`],
    description = site[`description_${locale}`];
  const canonical = `${origin}/${locale}`;
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Hotel",
    name: site.name,
    description,
    url: canonical,
    email: site.contact_email,
    address: {
      "@type": "PostalAddress",
      addressCountry: "TZ",
      addressRegion:
        site.jurisdiction === "zanzibar" ? "Zanzibar" : "Tanzania Mainland",
    },
  }).replaceAll("<", "\\u003c");
  const title = `${site.name} · ${sw ? "Hoteli Tanzania" : "Hotel Tanzania"}`;
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${safe(title)}</title><meta name="description" content="${safe(description.slice(0, 160))}">
  <link rel="canonical" href="${safe(canonical)}"><link rel="alternate" hreflang="en" href="${safe(origin)}/en"><link rel="alternate" hreflang="sw" href="${safe(origin)}/sw"><link rel="alternate" hreflang="x-default" href="${safe(origin)}/en">
  <meta property="og:type" content="website"><meta property="og:title" content="${safe(title)}"><meta property="og:description" content="${safe(description.slice(0, 160))}"><meta property="og:url" content="${safe(canonical)}">
  ${site.is_reference ? '<meta name="robots" content="noindex,nofollow">' : ""}<meta name="theme-color" content="#f5f3ed"><link rel="stylesheet" href="/site.css?v=${assetVersion}">${site.is_reference ? "" : `<script type="application/ld+json">${jsonLd}</script>`}<script defer src="/site.js?v=${assetVersion}"></script></head>
  <body data-locale="${locale}" data-reference="${!!site.is_reference}" data-booking="${site.booking_enabled ? "true" : "false"}">
    ${site.is_reference ? `<div class="reference-notice"><strong>${sw ? "Hoteli ya mfano" : "Reference hotel"}</strong> · ${sw ? "The Quiet Stay ni hoteli ya kubuni. Hakuna malazi halisi wala malipo. Tumia taarifa za mfano pekee." : "The Quiet Stay is fictional. No real accommodation or payments. Use sample details only."}</div>` : ""}
    <a class="skip" href="#main">${sw ? "Ruka hadi maudhui" : "Skip to content"}</a>
    <header class="top"><a class="wordmark" href="/${locale}">${safe(site.name)}<span>.</span></a>
      <nav aria-label="${sw ? "Urambazaji" : "Navigation"}"><a href="#stay">${sw ? "Ukaaji" : "The stay"}</a><a href="#rooms">${sw ? "Vyumba" : "Rooms"}</a><a href="#contact">${sw ? "Mawasiliano" : "Contact"}</a></nav>
      <div class="language" aria-label="Language"><a href="/en" lang="en" ${!sw ? 'aria-current="page"' : ""}>EN</a><a href="/sw" lang="sw" ${sw ? 'aria-current="page"' : ""}>SW</a></div></header>
    <main id="main"><section class="hero" id="stay"><div class="hero-copy"><span class="eyebrow">${site.jurisdiction === "zanzibar" ? "ZANZIBAR · TANZANIA" : "TANZANIA MAINLAND"}</span>
      <h1>${safe(tagline)}</h1><p>${safe(description)}</p><a class="primary" href="#rooms">${sw ? "Angalia vyumba" : "Explore rooms"}<span aria-hidden="true">↗</span></a></div>
      <div class="hero-art" aria-hidden="true"><div class="sun"></div><div class="arch arch-one"></div><div class="arch arch-two"></div><div class="horizon"></div><span class="art-label">${safe(site.name)}</span></div></section>
      <section class="intro"><span class="eyebrow">${sw ? "KARIBU" : "WELCOME"}</span><p>${sw ? "Kila safari inastahili sehemu ya kutulia." : "Every journey deserves room to pause."}</p><span class="line"></span></section>
      <section class="rooms" id="rooms"><div class="section-head"><div><span class="eyebrow">${sw ? "CHAGUA UKAAJI WAKO" : "CHOOSE YOUR STAY"}</span><h2>${sw ? "Vyumba vyetu" : "Rooms & rates"}</h2></div>
        <p>${sw ? "Bei za mwisho na upatikanaji huangaliwa kwa tarehe zako." : "Final rates and availability are checked for your dates."}</p></div>
        <div class="room-list">${site.room_types.length ? site.room_types.map((room, index) => `<article class="room-card"><span class="room-index">0${index + 1}</span><div><h3>${safe(room.room_type)}</h3><p>${sw ? "Kuanzia" : "From"} TZS ${Number(room.from_tzs).toLocaleString("en-TZ")} / ${sw ? "usiku" : "night"}</p></div><span class="room-arrow" aria-hidden="true">↗</span></article>`).join("") : `<p>${sw ? "Maelezo ya vyumba yatawekwa hivi karibuni." : "Room details are coming soon."}</p>`}</div></section>
      <section class="booking" id="booking"><div><span class="eyebrow">${sw ? "PANGA SAFARI" : "PLAN YOUR VISIT"}</span><h2>${sw ? "Tuandikie kuhusu ukaaji wako." : "Tell us about your stay."}</h2>
        <p>${sw ? "Ombi lako halizuii chumba. Hoteli itakuthibitishia upatikanaji kabla ya nafasi kuwa rasmi." : "Your request does not hold a room. The hotel will confirm availability before a reservation is made."}</p></div>
        <form id="booking-form" ${site.booking_enabled ? "" : "hidden"}>
          <div class="form-row"><label>${sw ? "Kuwasili" : "Arrival"}<input required type="date" name="arrival"></label><label>${sw ? "Kuondoka" : "Departure"}<input required type="date" name="departure"></label><label>${sw ? "Watu wazima" : "Adults"}<input required type="number" name="adults" min="1" max="20" value="2"></label></div>
          <button class="primary" type="button" id="availability-button">${sw ? "Angalia upatikanaji" : "Check availability"}<span aria-hidden="true">→</span></button>
          <div id="offers" aria-live="polite"></div><div id="guest-fields" hidden><label>${sw ? "Jina lako" : "Your name"}<input name="guest_name" minlength="2" maxlength="200" required ${site.is_reference ? 'value="Alex Example"' : ""}></label>
          <label>${sw ? "Barua pepe" : "Email"}<input name="guest_email" type="email" required ${site.is_reference ? 'value="alex@guest.example" pattern=".*\\.example"' : ""}></label><label class="honey" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
          <button class="primary" type="submit">${sw ? "Tuma ombi" : "Send request"}<span aria-hidden="true">→</span></button></div>
          <p class="form-status" id="form-status" role="status"></p></form>
        ${site.booking_enabled ? "" : `<p class="closed">${sw ? "Maombi ya nafasi kwa mtandao bado hayajafunguliwa." : "Online booking requests are not open yet."}</p>`}</section>
      <section class="contact" id="contact"><span class="eyebrow">${sw ? "TUWASILIANE" : "GET IN TOUCH"}</span><h2>${sw ? "Tunasubiri kukukaribisha." : "We look forward to welcoming you."}</h2>
        <a href="mailto:${safe(site.contact_email)}">${safe(site.contact_email)} <span aria-hidden="true">↗</span></a></section></main>
      <footer><span>${safe(site.name)} · ${site.jurisdiction === "zanzibar" ? "Zanzibar" : "Tanzania Mainland"}</span><a href="/karibu/${locale}">${sw ? "Inaendeshwa na" : "Powered by"} Karibu Stay</a><span>© ${new Date().getUTCFullYear()} ${safe(site.name)}</span></footer>
    </body></html>`;
};
const counters = new Map();
async function getSite() {
  const response = await fetch(
    `${api}/v1/public/sites/${encodeURIComponent(slug)}`,
    { signal: AbortSignal.timeout(5000) },
  );
  if (!response.ok) return null;
  return (await response.json()).site;
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (req.method === "GET" && url.pathname === "/health")
      return send(res, 200, "ok", "text/plain");
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(302, {
        location: productOrigin ? `${productOrigin}/karibu/en/` : "/karibu/en",
      });
      return res.end();
    }
    if (
      req.method === "GET" &&
      ["/karibu/en", "/karibu/sw"].includes(url.pathname)
    ) {
      if (productOrigin) {
        res.writeHead(301, { location: `${productOrigin}${url.pathname}/` });
        return res.end();
      }
      return send(
        res,
        200,
        productPage({
          locale: url.pathname.split("/")[2],
          origin,
          staffUrl,
          version: assetVersion,
        }),
        "text/html; charset=utf-8",
        { "cache-control": "public, max-age=60" },
      );
    }
    if (req.method === "GET" && url.pathname === "/product.css")
      return send(res, 200, productCss, "text/css; charset=utf-8", {
        "cache-control": "public, max-age=86400",
      });
    if (req.method === "GET" && url.pathname === "/product.js")
      return send(res, 200, productScript, "text/javascript; charset=utf-8", {
        "cache-control": "public, max-age=86400",
      });
    if (req.method === "GET" && url.pathname === "/site.css")
      return send(res, 200, css, "text/css; charset=utf-8", {
        "cache-control": "public, max-age=86400",
      });
    if (req.method === "GET" && url.pathname === "/site.js")
      return send(res, 200, script, "text/javascript; charset=utf-8", {
        "cache-control": "public, max-age=86400",
      });
    if (
      req.method === "GET" &&
      ["/start/en", "/start/sw"].includes(url.pathname)
    )
      return send(
        res,
        200,
        setupPage({
          locale: url.pathname.split("/")[2],
          origin,
          productOrigin,
          staffUrl,
          version: assetVersion,
          plan: url.searchParams.get("plan"),
        }),
        "text/html; charset=utf-8",
        { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" },
      );
    if (req.method === "GET" && url.pathname === "/setup.js")
      return send(res, 200, setupScript, "text/javascript; charset=utf-8", {
        "cache-control": "public, max-age=3600",
      });
    if (req.method === "POST" && url.pathname === "/api/setup-requests") {
      const reply = (status, body) =>
        send(
          res,
          status,
          JSON.stringify(body),
          "application/json; charset=utf-8",
          { "cache-control": "no-store" },
        );
      if (req.headers.origin !== origin)
        return reply(403, { error: "origin_forbidden" });
      if (!req.headers["content-type"]?.startsWith("application/json"))
        return reply(415, { error: "json_required" });
      const ip = "setup:" + (req.socket.remoteAddress || "unknown"),
        now = Date.now();
      const recent = (counters.get(ip) || []).filter(
        (at) => now - at < 3600000,
      );
      if (recent.length >= 60)
        return reply(429, { error: "too_many_requests" });
      counters.set(ip, [...recent, now]);
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 8000) return reply(413, { error: "body_too_large" });
        chunks.push(chunk);
      }
      const upstream = await fetch(`${api}/v1/public/setup-requests`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": req.headers["idempotency-key"] || "",
          "x-public-booking-token": bookingToken,
        },
        body: Buffer.concat(chunks),
        signal: AbortSignal.timeout(8000),
      });
      return send(
        res,
        upstream.status,
        await upstream.text(),
        "application/json; charset=utf-8",
        { "cache-control": "no-store" },
      );
    }
    const site = await getSite();
    if (req.method === "GET" && url.pathname === "/robots.txt")
      return send(
        res,
        200,
        `User-agent: *\nAllow: /karibu/\n${!site || site.is_reference ? "Disallow: /en\nDisallow: /sw\n" : "Allow: /\n"}Disallow: /api/\nSitemap: ${productOrigin || origin}/sitemap.xml\n`,
        "text/plain; charset=utf-8",
      );
    if (req.method === "GET" && url.pathname === "/sitemap.xml")
      return send(
        res,
        200,
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["/karibu/en", "/karibu/sw", ...(!site || site.is_reference ? [] : ["/en", "/sw"])].map((path) => `<url><loc>${safe(path.startsWith("/karibu/") ? productOrigin || origin : origin)}${path}</loc></url>`).join("")}</urlset>`,
        "application/xml; charset=utf-8",
      );
    if (!site)
      return send(res, 404, "Site not published", "text/plain; charset=utf-8", {
        "x-robots-tag": "noindex",
      });
    if (site.is_reference) res.setHeader("x-robots-tag", "noindex, nofollow");
    if (req.method === "GET" && ["/en", "/sw"].includes(url.pathname))
      return send(
        res,
        200,
        html(site, url.pathname.slice(1)),
        "text/html; charset=utf-8",
        { "cache-control": "public, max-age=60" },
      );
    if (
      url.pathname === "/api/availability" &&
      req.method === "GET" &&
      site.booking_enabled
    ) {
      const upstream = await fetch(
        `${api}/v1/public/sites/${encodeURIComponent(slug)}/availability${url.search}`,
        { signal: AbortSignal.timeout(8000) },
      );
      return send(
        res,
        upstream.status,
        await upstream.text(),
        "application/json; charset=utf-8",
        { "cache-control": "no-store" },
      );
    }
    if (
      url.pathname === "/api/inquiries" &&
      req.method === "POST" &&
      site.booking_enabled
    ) {
      const ip = req.socket.remoteAddress ?? "unknown";
      const now = Date.now(),
        previous = counters.get(ip) ?? [];
      const recent = previous.filter((value) => now - value < 3600000);
      if (recent.length >= 10)
        return send(
          res,
          429,
          JSON.stringify({ error: "too_many_requests" }),
          "application/json",
        );
      counters.set(ip, [...recent, now]);
      let data = "";
      for await (const chunk of req) {
        data += chunk;
        if (data.length > 16000)
          return send(
            res,
            413,
            JSON.stringify({ error: "body_too_large" }),
            "application/json",
          );
      }
      const upstream = await fetch(
        `${api}/v1/public/sites/${encodeURIComponent(slug)}/inquiries`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": req.headers["idempotency-key"] ?? "",
            "x-public-booking-token": bookingToken,
          },
          body: data,
          signal: AbortSignal.timeout(8000),
        },
      );
      return send(
        res,
        upstream.status,
        await upstream.text(),
        "application/json; charset=utf-8",
        { "cache-control": "no-store" },
      );
    }
    return send(res, 404, "Not found", "text/plain; charset=utf-8");
  } catch (error) {
    console.error("public_site_error", error?.name ?? "unknown");
    return send(
      res,
      503,
      "Service temporarily unavailable",
      "text/plain; charset=utf-8",
      { "x-robots-tag": "noindex" },
    );
  }
});
server.listen(Number(process.env.PORT || 3000), "0.0.0.0");
