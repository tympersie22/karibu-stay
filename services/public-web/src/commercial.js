import { brand } from "./brand.js";
export const setupOrigin =
  "https://production-public-web-production.up.railway.app";
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function pricingSection(locale, startOrigin = setupOrigin) {
  const t = (en, sw) => (locale === "sw" ? sw : en);
  const plans = [
    [
      "essential",
      "Essential",
      "99,000",
      t("One property · 1–15 rooms", "Hoteli moja · vyumba 1–15"),
      t("A clear start for a smaller stay.", "Mwanzo mzuri kwa hoteli ndogo."),
    ],
    [
      "growth",
      "Growth",
      "249,000",
      t("One property · 16–50 rooms", "Hoteli moja · vyumba 16–50"),
      t(
        "More rooms. The same calm workflow.",
        "Vyumba zaidi. Usimamizi uleule tulivu.",
      ),
    ],
    [
      "collection",
      "Collection",
      null,
      t("51+ rooms or multiple properties", "Vyumba 51+ au hoteli nyingi"),
      t(
        "A rollout shaped around your portfolio.",
        "Mpango unaolingana na kundi lako la hoteli.",
      ),
    ],
  ];
  return `<section id="pricing" class="pricing-section reveal"><div class="section-heading"><span class="eyebrow">${t("ROOM TO GROW", "NAFASI YA KUKUA")}</span><h2>${t("Simple plans.<br>A considered start.", "Mipango rahisi.<br>Mwanzo makini.")}</h2><p>${t("Monthly pricing by property size. Core operations included in every plan. No Karibu Stay booking commission.", "Bei za kila mwezi kulingana na ukubwa wa hoteli. Kila mpango una huduma kuu. Hakuna kamisheni ya nafasi ya Karibu Stay.")}</p></div>
  <div class="pricing-grid">${plans.map(([key, name, price, size, description]) => `<article class="price-card"><span class="eyebrow">${size}</span><h3>${name}</h3><p>${description}</p><div class="plan-price">${price ? `<small>TZS</small><strong>${price}</strong><span>/ ${t("month", "mwezi")}</span>` : `<strong>${t("Let’s talk", "Tuongee")}</strong><span>${t("A tailored quote", "Bei kulingana na mahitaji")}</span>`}</div><a class="action ${key === "growth" ? "" : "action-outline"}" href="${escape(startOrigin)}/start/${locale}?plan=${key}">${t("Request setup", "Omba usanidi")} <span aria-hidden="true">↗</span></a><small>${price ? t("Per property. Billed monthly after activation.", "Kwa hoteli. Malipo ya mwezi baada ya kuanza.") : t("Scope, rollout and support agreed first.", "Huduma, uzinduzi na msaada hukubaliwa kwanza.")}</small></article>`).join("")}</div>
  <div class="plan-inclusions"><h3>${t("The essentials are always included.", "Huduma kuu zimo kwenye kila mpango.")}</h3><ul>${[
    t(
      "Reservations, room rates & check-in/out",
      "Nafasi, bei za vyumba na kuingia/kutoka",
    ),
    t(
      "Housekeeping, maintenance & team tasks",
      "Usafi, matengenezo na kazi za timu",
    ),
    t(
      "Payment records, folios & operational reports",
      "Rekodi za malipo, hesabu za wageni na ripoti",
    ),
    t(
      "English & Swahili · staff roles",
      "Kiingereza na Kiswahili · ruhusa za timu",
    ),
    t(
      "A booking-request page after property verification",
      "Ukurasa wa maombi ya nafasi baada ya uhakiki",
    ),
    t(
      "Guided setup and a team walkthrough",
      "Usanidi unaoongozwa na maelekezo kwa timu",
    ),
  ]
    .map((x) => `<li>${x}</li>`)
    .join("")}</ul></div>
  <div class="pricing-notes"><p>${t("No card required to request setup. We review your hotel, confirm the scope and issue a written quote before activation. Requesting setup does not create an account or start a subscription.", "Hakuna kadi inayohitajika kuomba usanidi. Tunapitia hoteli, kuthibitisha huduma na kutoa bei kwa maandishi kabla ya kuanza. Ombi halifungui akaunti wala kuanzisha usajili.")}</p><p>${t("Prices exclude applicable taxes. Domains, complex data imports, custom websites, messaging, channel-provider and payment-processing charges are quoted separately. USD or GBP billing can be discussed in your quote. No automatic renewal or annual prepayment at launch.", "Bei hazijumuishi kodi zinazotumika. Vikoa, uhamishaji changamani wa data, tovuti maalumu, ujumbe na gharama za watoa huduma za chaneli na malipo hutolewa bei tofauti. Malipo ya USD au GBP yanaweza kujadiliwa kwenye bei yako. Hakuna kujiongeza kiotomatiki au malipo ya mwaka wakati wa uzinduzi.")}</p><p>${t("Live OTA sync and online charges/refunds require provider approval and are not included as active services. Current accounting uses a TZS base ledger; other countries need a configuration review.", "Usawazishaji wa OTA na kutoza/kurejesha malipo mtandaoni huhitaji idhini ya watoa huduma na bado si huduma zinazofanya kazi. Hesabu za sasa hutumia TZS; nchi nyingine zinahitaji mapitio ya usanidi.")}</p></div></section>`;
}
export function setupPage({
  locale,
  origin,
  productOrigin,
  staffUrl,
  version,
  plan,
}) {
  const sw = locale === "sw",
    t = (en, ki) => (sw ? ki : en);
  const initial = ["essential", "growth", "collection"].includes(plan)
    ? plan
    : "";
  const input = (name, label, type = "text", attrs = "") =>
    `<label>${label}<input name="${name}" type="${type}" required ${attrs}></label>`;
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${t("Set up your hotel", "Sanidi hoteli yako")} · Karibu Stay</title><link rel="stylesheet" href="/product.css?v=${version}"><script defer src="/setup.js?v=${version}"></script></head><body class="product setup-page" data-locale="${locale}"><header class="product-nav"><a class="brand" href="${escape(productOrigin || origin)}/karibu/${locale}/">${brand}</a><div class="nav-actions"><div class="languages"><a href="/start/en${initial ? "?plan=" + initial : ""}" ${!sw ? 'aria-current="page"' : ""}>EN</a><a href="/start/sw${initial ? "?plan=" + initial : ""}" ${sw ? 'aria-current="page"' : ""}>SW</a></div><a class="nav-login" href="${escape(staffUrl)}">${t("Sign in", "Ingia")}</a></div></header>
  <main class="setup-layout"><aside><span class="eyebrow">${t("A THOUGHTFUL BEGINNING", "MWANZO WENYE MAANA")}</span><h1>${t("Make room<br>for your hotel.", "Ipe hoteli yako<br>nafasi mpya.")}</h1><p>${t("Tell us a little about your property. We’ll review the fit before creating your private workspace.", "Tuambie kidogo kuhusu hoteli yako. Tutapitia mahitaji kabla ya kuunda mfumo wako binafsi.")}</p><ol class="setup-journey"><li>${t("Your hotel and the right plan", "Hoteli yako na mpango unaofaa")}</li><li>${t("Your contact details", "Mawasiliano yako")}</li><li>${t("Review, then request setup", "Hakiki, kisha omba usanidi")}</li></ol><p class="setup-fine">${t("No payment. No automatic subscription. No guest records needed.", "Hakuna malipo. Hakuna usajili wa moja kwa moja. Hatuhitaji taarifa za wageni.")}</p></aside>
  <section class="setup-panel" aria-label="${t("Hotel setup request", "Ombi la usanidi wa hoteli")}"><p id="step-label" class="eyebrow" aria-live="polite">${t("STEP 1 OF 3", "HATUA 1 KATI YA 3")}</p><form id="setup-form" novalidate data-plan="${initial}">
  <fieldset data-step="0"><legend>${t("First, your property.", "Kwanza, hoteli yako.")}</legend>${input("hotel_name", t("Hotel or group name", "Jina la hoteli au kundi"), "text", 'minlength="2" maxlength="160" autocomplete="organization"')}${input("location", t("Town / area and country", "Mji / eneo na nchi"), "text", 'minlength="2" maxlength="160" placeholder="e.g. Paje, Zanzibar, Tanzania"')}<div class="setup-row">${input("room_count", t("Total rooms", "Jumla ya vyumba"), "number", 'min="1" max="10000" step="1"')}${input("property_count", t("Properties", "Idadi ya hoteli"), "number", 'min="1" max="1000" step="1" value="1"')}</div><label>${t("Plan", "Mpango")}<select name="plan" required><option value="">${t("Choose a plan", "Chagua mpango")}</option><option value="essential">Essential · TZS 99,000 / ${t("month", "mwezi")}</option><option value="growth">Growth · TZS 249,000 / ${t("month", "mwezi")}</option><option value="collection">Collection · ${t("Custom quote", "Bei maalumu")}</option></select></label><p class="setup-fine">${t("Essential: 1–15 rooms. Growth: up to 50 rooms. Multiple properties or more rooms: Collection.", "Essential: vyumba 1–15. Growth: hadi vyumba 50. Hoteli nyingi au vyumba zaidi: Collection.")}</p></fieldset>
  <fieldset data-step="1" hidden><legend>${t("How can we reach you?", "Tukufikie vipi?")}</legend>${input("contact_name", t("Your name", "Jina lako"), "text", 'minlength="2" maxlength="100" autocomplete="name"')}${input("email", t("Work email", "Barua pepe ya kazi"), "email", 'maxlength="254" autocomplete="email"')}<div class="form-trap" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div><p class="setup-fine">${t("Use the email of the person coordinating setup. Account ownership is verified separately.", "Tumia barua pepe ya mtu anayesimamia usanidi. Umiliki wa akaunti utahakikiwa tofauti.")}</p></fieldset>
  <fieldset data-step="2" hidden><legend>${t("A quick review.", "Hakiki kwa ufupi.")}</legend><dl id="setup-review"></dl><p class="setup-fine">${t("We use these details to assess your setup and contact you, not to subscribe you to marketing. The request is stored securely on our hosted service for up to 90 days; expired requests are removed within 24 hours. Please do not send guest, passport or card details. You can request deletion through the Amka Labs contact linked below.", "Tunatumia taarifa hizi kutathmini usanidi na kuwasiliana nawe, si kukusajili kwa matangazo. Ombi huhifadhiwa kwa usalama kwenye huduma yetu ya mtandaoni hadi siku 90; maombi yaliyoisha muda huondolewa ndani ya saa 24. Usitume taarifa za wageni, pasipoti au kadi. Unaweza kuomba kufutwa kupitia mawasiliano ya Amka Labs hapo chini.")}</p><label class="consent-row"><input name="contact_consent" type="checkbox" required><span>${t("I agree to be contacted about this setup request.", "Nakubali kuwasiliana kuhusu ombi hili la usanidi.")}</span></label></fieldset>
  <div class="setup-actions"><button type="button" class="text-link" id="setup-back" hidden>${t("Previous", "Iliyotangulia")}</button><button type="button" class="action" id="setup-next">${t("Continue", "Endelea")} →</button><button type="submit" class="action" id="setup-submit" hidden>${t("Request setup", "Omba usanidi")} ↗</button></div><p id="setup-status" role="status" aria-live="polite"></p></form>
  <section id="setup-success" hidden tabindex="-1"><span class="setup-check" aria-hidden="true">✓</span><h2>${t("Your next chapter<br>starts here.", "Hatua yako mpya<br>inaanza hapa.")}</h2><p>${t("Your request is saved for review. Keep the reference below. Your hotel account is not active yet, and no payment or email has been sent automatically.", "Ombi lako limehifadhiwa kwa mapitio. Hifadhi namba hapa chini. Akaunti ya hoteli haijaanza, na hakuna malipo au barua pepe iliyotumwa kiotomatiki.")}</p><p id="setup-reference"></p><a class="text-link" href="${escape(productOrigin || origin)}/karibu/${locale}/#pricing">${t("Explore the plans", "Angalia mipango")} ↗</a></section>
  </section></main><footer class="setup-footer"><a href="https://amka-labs.mbwanaally1088.workers.dev/">${t("Built and supported by Amka Labs", "Imejengwa na kusaidiwa na Amka Labs")} ↗</a><span>Karibu Stay.</span></footer></body></html>`;
}
