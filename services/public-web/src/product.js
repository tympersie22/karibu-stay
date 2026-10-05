const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const brandMark = `<svg class="brand-mark" viewBox="0 0 48 56" fill="none" aria-hidden="true"><path class="brand-arch" d="M7.5 49.5V24C7.5 12.4 14.9 4.5 24 4.5S40.5 12.4 40.5 24v25.5"/><path class="brand-threshold" d="M4.5 50.5h39"/><path class="brand-light" d="M14 26c0-7.8 4.5-13.5 10-13.5S34 18.2 34 26v23H14V26Z"/><path class="brand-door brand-door-left" d="m14 25 8-3.7V49h-8V25Z"/><path class="brand-door brand-door-right" d="m34 25-8-3.7V49h8V25Z"/><circle class="brand-handle" cx="19.2" cy="35.2" r="1"/><circle class="brand-handle" cx="28.8" cy="35.2" r="1"/></svg>`;
const brand = `${brandMark}<span class="brand-name">Karibu Stay<span>.</span></span>`;
export function productPage({
  locale,
  origin,
  staffUrl,
  version,
  trailingSlash = false,
}) {
  const sw = locale === "sw";
  const t = (en, swahili) => (sw ? swahili : en);
  const canonical = `${origin}/karibu/${locale}${trailingSlash ? "/" : ""}`;
  const suffix = trailingSlash ? "/" : "";
  const title = t(
    "Karibu Stay · A calmer way to run your hotel",
    "Karibu Stay · Njia tulivu ya kusimamia hoteli",
  );
  const description = t(
    "Bring reservations, rooms, payments and your team into one thoughtful hotel workspace. Available in English and Swahili.",
    "Unganisha nafasi, vyumba, malipo na timu yako katika mfumo mmoja wa hoteli. Unapatikana kwa Kiingereza na Kiswahili.",
  );
  const login = escape(staffUrl);
  const arrow = '<span aria-hidden="true">↗</span>';
  const cards = [
    [
      "01",
      t("A clear view of today.", "Muhtasari wa leo."),
      t(
        "Arrivals, departures, room readiness and the work that needs your attention. Start with the whole picture.",
        "Wanaowasili, wanaoondoka, utayari wa vyumba na kazi zinazohitaji umakini wako. Anza na picha kamili.",
      ),
      "overview",
    ],
    [
      "02",
      t("Every reservation in its place.", "Kila nafasi, mahali pake."),
      t(
        "Search and filter stays. Manage rates, booking requests and guest folios without losing the context.",
        "Tafuta na chuja nafasi. Simamia bei, maombi na hesabu za wageni bila kupoteza muktadha.",
      ),
      "reservations",
    ],
    [
      "03",
      t("Rooms ready for the next hello.", "Vyumba tayari kwa karibu ijayo."),
      t(
        "Connect housekeeping and maintenance. Follow repair checklists, cost requests and room handovers.",
        "Unganisha usafi na matengenezo. Fuata orodha za kazi, maombi ya gharama na makabidhiano ya vyumba.",
      ),
      "rooms",
    ],
    [
      "04",
      t("A team that knows what’s next.", "Timu inayojua hatua inayofuata."),
      t(
        "Invite staff securely. Give each person their own assigned work, deadline and place to update progress.",
        "Alika wafanyakazi kwa usalama. Mpe kila mtu kazi zake, muda wa mwisho na sehemu ya kuonyesha maendeleo.",
      ),
      "tasks",
    ],
  ];
  const faqs = [
    [
      t("Where does my team sign in?", "Timu yangu inaingia wapi?"),
      t(
        "Everyone uses the same staff workspace link. An owner or manager invites a teammate from Team & access. New users accept the email invitation; existing users sign in with their verified email. Assigned work appears in My tasks.",
        "Kila mtu hutumia kiungo kimoja cha wafanyakazi. Mmiliki au msimamizi humwalika mfanyakazi kupitia Timu na ufikiaji. Mtumiaji mpya hukubali mwaliko kwa barua pepe; mwenye akaunti huingia kwa barua pepe iliyothibitishwa. Kazi huonekana kwenye Kazi zangu.",
      ),
    ],
    [
      t(
        "Will a teammate know when I assign work?",
        "Mfanyakazi atajuaje nikimpa kazi?",
      ),
      t(
        "My tasks and its navigation count update every 30 seconds while the workspace is open. Staff can open the checklist, add notes and request extra costs. Invitation emails are supported; automatic assignment emails and push alerts are not enabled yet.",
        "Kazi zangu na idadi kwenye urambazaji husasishwa kila sekunde 30 wakati mfumo uko wazi. Mfanyakazi hufungua orodha, huongeza maelezo na huomba gharama za ziada. Barua za mwaliko zinatumwa; barua za kazi na arifa za simu bado hazijawashwa.",
      ),
    ],
    [
      t(
        "Can I use Karibu Stay outside Tanzania?",
        "Naweza kutumia Karibu Stay nje ya Tanzania?",
      ),
      t(
        "Karibu Stay is being built for hotel teams everywhere, with English and Swahili interfaces. The current finance release uses TZS and East Africa Time. Other currencies, time zones and country-specific fiscal integrations require configuration and validation before live use.",
        "Karibu Stay inaandaliwa kwa timu za hoteli kila mahali, kwa Kiingereza na Kiswahili. Toleo la sasa la fedha hutumia TZS na saa za Afrika Mashariki. Sarafu, saa na miunganisho ya kodi ya nchi nyingine vinahitaji kusanidiwa na kuhakikiwa kabla ya matumizi halisi.",
      ),
    ],
    [
      t(
        "Does it charge guests or connect directly to OTAs?",
        "Inatoza wageni au kuunganishwa moja kwa moja na OTA?",
      ),
      t(
        "The current release records payments and refunds processed outside the app, supports reconciliation and imports OTA reservations from CSV. It does not yet charge cards, send money or provide a live OTA channel connection.",
        "Toleo la sasa huandika malipo na marejesho yaliyofanywa nje ya programu, hulinganisha malipo na huingiza nafasi za OTA kutoka CSV. Bado halitozi kadi, halitumi fedha wala kuunganishwa moja kwa moja na OTA.",
      ),
    ],
    [
      t(
        "Can I explore the system before bringing in guests?",
        "Naweza kujaribu mfumo kabla ya kuleta wageni?",
      ),
      t(
        "Authorized accounts can explore The Quiet Stay, our fictional reference property on the hosted system. Its sample rooms and records are clearly marked. Real hotels need their own verified inventory, account access and operating configuration.",
        "Akaunti zilizoidhinishwa zinaweza kutumia The Quiet Stay, hoteli yetu ya kubuni kwenye mfumo wa mtandaoni. Vyumba na taarifa zake za mfano zimeainishwa. Hoteli halisi zinahitaji vyumba vilivyohakikiwa, akaunti na mipangilio yake.",
      ),
    ],
  ];
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}"><meta name="theme-color" content="#f5f4ef"><link rel="canonical" href="${escape(canonical)}"><link rel="alternate" hreflang="en" href="${escape(origin)}/karibu/en${suffix}"><link rel="alternate" hreflang="sw" href="${escape(origin)}/karibu/sw${suffix}"><link rel="alternate" hreflang="x-default" href="${escape(origin)}/karibu/en${suffix}"><meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${escape(canonical)}"><link rel="stylesheet" href="/product.css?v=${version}"><script defer src="/product.js?v=${version}"></script></head>
  <body class="product"><div class="site-loader" role="status" aria-label="${t("Opening Karibu Stay", "Tunafungua Karibu Stay")}"><div class="site-loader-mark">${brandMark}<i></i></div><strong>Karibu Stay<span>.</span></strong><small>${t("A warmer welcome is opening", "Karibu yenye ukarimu inafunguka")}</small></div><a class="skip" href="#main">${t("Skip to content", "Ruka hadi maudhui")}</a><header class="product-nav"><a class="brand" data-brand-home href="/karibu/${locale}${suffix}" aria-label="${t("Reload Karibu Stay home", "Pakia upya ukurasa wa Karibu Stay")}">${brand}</a><nav aria-label="${t("Navigation", "Urambazaji")}"><a href="#product">${t("The workspace", "Mfumo")}</a><a href="#team">${t("Your team", "Timu yako")}</a><a href="#questions">${t("Questions", "Maswali")}</a></nav><div class="nav-actions"><div class="languages"><a lang="en" href="/karibu/en${suffix}" ${!sw ? 'aria-current="page"' : ""}>EN</a><a lang="sw" href="/karibu/sw${suffix}" ${sw ? 'aria-current="page"' : ""}>SW</a></div><a class="nav-login" href="${login}">${t("Sign in", "Ingia")} ${arrow}</a></div></header>
  <main id="main"><section class="product-hero">
    <div class="hero-copy"><div class="hero-note"><span class="tiny-sun" aria-hidden="true">✳</span>${t("A LITTLE MORE ROOM FOR HOSPITALITY", "NAFASI ZAIDI KWA UKARIMU")}</div><h1>${t("Less admin.<br><em>More hospitality.</em>", "Kazi rahisi.<br><em>Ukarimu zaidi.</em>")}</h1><p>${t("A thoughtful workspace for the people behind every stay. Bring your rooms, reservations and team together. Make a little more room for your guests.", "Mfumo makini kwa watu nyuma ya kila ukaaji. Unganisha vyumba, nafasi na timu yako. Pata nafasi zaidi kwa wageni wako.")}</p><div class="hero-actions"><a class="action" href="${login}">${t("Open your workspace", "Fungua mfumo wako")} ${arrow}</a><a class="text-link" href="#product">${t("Take a look around", "Angalia mfumo")} <span aria-hidden="true">↓</span></a></div><div class="hero-caption">${t("One shared workspace. English & Swahili.", "Mfumo mmoja wa pamoja. Kiingereza na Kiswahili.")}</div></div>
    <div class="hero-moment"><div class="moment-header"><span class="eyebrow">${t("THE ART OF A SMOOTH DAY", "USTADI WA SIKU TULIVU")}</span><span class="moment-mark" aria-hidden="true">k.</span></div><div class="moment-arch" aria-hidden="true"><div class="moment-door"><i></i><b></b><span>204</span></div><div class="moment-circle"></div></div><div class="moment-handover"><span class="moment-check" aria-hidden="true">✓</span><div><strong>${t("A room ready. A guest welcomed.", "Chumba tayari. Mgeni amekaribishwa.")}</strong><small>${t("One thoughtful handover at a time.", "Makabidhiano makini, hatua kwa hatua.")}</small></div></div><div class="moment-foot"><span>${t("Clarity for your team.", "Uwazi kwa timu yako.")}</span><span>${t("Care for every stay.", "Umuhimu kwa kila ukaaji.")}</span></div></div>
  </section><div class="product-principles"><span>${t("Reservations in order", "Nafasi kwa mpangilio")}</span><i aria-hidden="true">·</i><span>${t("Rooms ready", "Vyumba tayari")}</span><i aria-hidden="true">·</i><span>${t("People connected", "Watu pamoja")}</span><i aria-hidden="true">·</i><span>${t("A clearer picture", "Muhtasari wazi")}</span></div>
  <section class="workspace-section" id="product"><div class="preview-meta"><span>${t("ONE WORKSPACE. A CLEARER DAY.", "MFUMO MMOJA. SIKU YENYE UWAZI.")}</span><span>${t("An illustrative product tour", "Muonekano wa mfumo kwa mfano")} ↙</span></div><div class="workspace-preview"><aside class="preview-sidebar"><span class="brand">${brand}</span><div class="preview-hotel"><span class="hotel-icon" aria-hidden="true">Q</span><span>The Quiet Stay<small>${t("Reference property", "Hoteli ya mfano")}</small></span></div><span class="preview-label">${t("WORKSPACE", "SEHEMU YA KAZI")}</span><div role="tablist" aria-label="${t("Explore the workspace", "Angalia sehemu za mfumo")}">${cards.map(([num, title, description, key], i) => `<button role="tab" id="tab-${key}" aria-controls="panel-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${key}"><span aria-hidden="true">${["⊞", "▦", "▤", "✓"][i]}</span>${[t("Dashboard", "Muhtasari"), t("Reservations", "Nafasi"), t("Rooms", "Vyumba"), t("My tasks", "Kazi zangu")][i]}${key === "tasks" ? "<b>2</b>" : ""}</button>`).join("")}</div><div class="preview-sidebar-foot"><span class="live-dot"></span> ${t("A calmer working day", "Siku tulivu ya kazi")}</div></aside><div class="preview-main"><div class="preview-top"><span>The Quiet Stay <span>/</span> Karibu Stay</span><span>${t("English · Swahili", "Kiingereza · Kiswahili")} <span class="preview-avatar">AM</span></span></div>
  <div class="preview-panel" role="tabpanel" id="panel-overview" aria-labelledby="tab-overview"><div class="preview-greeting"><div><small>${t("MONDAY, 12 OCTOBER", "JUMATATU, 12 OKTOBA")}</small><h2>${t("A good day begins<br>with a clear view.", "Siku nzuri huanza<br>kwa muhtasari wazi.")}</h2></div><span class="sun-drawing" aria-hidden="true">☼</span></div><div class="preview-stats"><div><small>${t("Occupancy", "Ukaaji")}</small><strong>75<span>%</span></strong><i>${t("12 of 16 rooms", "Vyumba 12 kati ya 16")}</i></div><div><small>${t("Arriving today", "Wanaowasili leo")}</small><strong>04</strong><i>${t("A warm welcome awaits", "Karibu yenye ukarimu")}</i></div><div><small>${t("Rooms ready", "Vyumba tayari")}</small><strong>06</strong><i>${t("Ready for a fresh chapter", "Tayari kwa ukaaji mpya")}</i></div></div><div class="preview-bottom"><div class="preview-card"><div class="card-title"><h3>${t("The week at a glance", "Wiki kwa muhtasari")}</h3><span>7 ${t("days", "siku")}</span></div><div class="chart" aria-label="${t("Illustrative occupancy trend", "Mfano wa mwenendo wa ukaaji")}">${[45, 60, 50, 80, 68, 85, 75].map((n, i) => `<div class="bar bar-${n}"><i></i><small>${["M", "T", "W", "T", "F", "S", "S"][i]}</small></div>`).join("")}</div></div><div class="preview-card day-card"><h3>${t("A little attention", "Yanahitaji umakini")}</h3><div><span class="small-room">204</span><span>${t("Air conditioning repair", "Matengenezo ya kiyoyozi")}<small>${t("Assigned · due at 14:00", "Imekabidhiwa · mwisho 14:00")}</small></span></div><div><span class="small-room">106</span><span>${t("Ready for inspection", "Tayari kwa ukaguzi")}<small>${t("Housekeeping handover", "Makabidhiano ya usafi")}</small></span></div></div></div></div>
  <div class="preview-panel" role="tabpanel" id="panel-reservations" aria-labelledby="tab-reservations" hidden><div class="preview-greeting"><div><small>${t("EVERY STAY, IN ONE PLACE", "KILA UKAAJI, SEHEMU MOJA")}</small><h2>${t("Make each arrival<br>feel effortless.", "Rahisisha mapokezi<br>ya kila mgeni.")}</h2></div></div><div class="preview-filter">${t("Search guest or room…", "Tafuta mgeni au chumba…")}<span>${t("All statuses ↓ · Arrival ↑", "Hali zote ↓ · Kuwasili ↑")}</span></div><div class="tour-list">${[
    ["Alex Example", "204", t("Reserved", "Imehifadhiwa")],
    ["Sam Example", "108", t("In house", "Yupo hotelini")],
    ["Jo Example", "302", t("Departed", "Ameondoka")],
  ]
    .map(
      ([name, room, status]) =>
        `<div><span class="preview-avatar">${name[0]}</span><span><strong>${name}</strong><small>${t("Sample guest · 12–14 Oct", "Mgeni wa mfano · 12–14 Okt")}</small></span><span>${t("Room", "Chumba")} ${room}</span><b>${status}</b></div>`,
    )
    .join("")}</div></div>
  <div class="preview-panel" role="tabpanel" id="panel-rooms" aria-labelledby="tab-rooms" hidden><div class="preview-greeting"><div><small>${t("READY FOR THE NEXT HELLO", "TAYARI KWA KARIBU IJAYO")}</small><h2>${t("Every room.<br>A thoughtful handover.", "Kila chumba.<br>Makabidhiano makini.")}</h2></div></div><div class="tour-rooms">${["101", "102", "103", "104", "105", "106", "107", "108"].map((n, i) => `<div class="${i === 5 ? "room-attention" : ""}"><span>${n}</span><strong>${i === 5 ? t("Inspect", "Kagua") : i === 2 ? t("Cleaning", "Usafi") : t("Ready", "Tayari")}</strong><small>${t("Garden room", "Chumba cha bustani")}</small></div>`).join("")}</div></div>
  <div class="preview-panel" role="tabpanel" id="panel-tasks" aria-labelledby="tab-tasks" hidden><div class="preview-greeting"><div><small>${t("YOUR DAY, CLEARLY", "SIKU YAKO KWA UWAZI")}</small><h2>${t("Know what’s next.<br>Keep things moving.", "Jua hatua inayofuata.<br>Endeleza kazi.")}</h2></div></div><div class="tour-task"><span class="small-room">204</span><div><h3>${t("Air conditioning repair", "Matengenezo ya kiyoyozi")}</h3><p>${t("Assigned to you · due at 14:00", "Umepewa kazi · mwisho 14:00")}</p><ul><li>✓ ${t("Inspect and diagnose", "Kagua na tambua tatizo")}</li><li>○ ${t("Complete repair", "Kamilisha matengenezo")}</li><li>○ ${t("Test and hand back", "Jaribu na kabidhi")}</li></ul></div><span class="task-pill">${t("In progress", "Inaendelea")}</span></div><div class="tour-task"><span class="small-room">106</span><div><h3>${t("Replace reading light", "Badili taa ya kusomea")}</h3><p>${t("Assigned to you · due tomorrow", "Umepewa kazi · mwisho kesho")}</p></div></div></div>
  <div class="preview-foot">${t("Illustrative sample data. Your live workspace uses your hotel’s records.", "Taarifa hizi ni za mfano. Mfumo wako hutumia taarifa za hoteli yako.")}</div></div></div></section>
  <section class="manifesto reveal"><span class="eyebrow">${t("A THOUGHTFUL WAY TO WORK", "NJIA MAKINI YA KUFANYA KAZI")}</span><h2>${t("Your hotel has a rhythm.<br>Your software should follow it.", "Hoteli yako ina mwendo wake.<br>Mfumo wako uendane nao.")}</h2><p>${t("From the first arrival to the final room check,<br>keep the details connected and the day in focus.", "Kuanzia mapokezi ya kwanza hadi ukaguzi wa mwisho,<br>unganisha taarifa na zingatia shughuli za leo.")}</p></section>
  <section class="feature-grid">${cards.map(([num, heading, copy, key]) => `<article class="feature reveal"><div class="feature-top"><span>${num}</span><span aria-hidden="true">${{ overview: "☼", reservations: "▦", rooms: "⌑", tasks: "✓" }[key]}</span></div><h3>${heading}</h3><p>${copy}</p><a href="#product" data-open-tab="${key}">${t("Explore the flow", "Angalia mtiririko")} ${arrow}</a></article>`).join("")}</section>
  <section class="team-section reveal" id="team"><div><span class="eyebrow">${t("GOOD HOSPITALITY IS A TEAM EFFORT", "UKARIMU MZURI NI JUHUDI ZA TIMU")}</span><h2>${t("Less chasing.<br><em>More together.</em>", "Ufuatiliaji rahisi.<br><em>Ushirikiano zaidi.</em>")}</h2><p>${t("A name on a list is just the beginning. Give your people access, ownership and a clear next step.", "Jina kwenye orodha ni mwanzo tu. Wape watu wako ufikiaji, wajibu na hatua inayofuata iliyo wazi.")}</p><a class="text-link" href="${login}/?view=tasks">${t("Staff sign in", "Wafanyakazi waingie")} ${arrow}</a></div><ol class="handoff"><li><span>01</span><div><h3>${t("Invite the right person", "Mwalike mtu sahihi")}</h3><p>${t("Verified email. A role for this hotel.", "Barua pepe iliyothibitishwa. Jukumu la hoteli hii.")}</p></div></li><li><span>02</span><div><h3>${t("Assign with clarity", "Kabidhi kwa uwazi")}</h3><p>${t("A room, a checklist, a budget and a deadline.", "Chumba, orodha ya kazi, bajeti na muda wa mwisho.")}</p></div></li><li><span>03</span><div><h3>${t("Follow the handover", "Fuata makabidhiano")}</h3><p>${t("Progress updates. Manager approvals. Room inspection.", "Taarifa za maendeleo. Idhini ya msimamizi. Ukaguzi wa chumba.")}</p></div></li></ol></section>
  <section class="language-section reveal"><div class="language-art" aria-hidden="true"><span>Hello.</span><span>Karibu.</span><i>en ↔ sw</i></div><div><span class="eyebrow">${t("FEEL AT HOME IN YOUR WORKSPACE", "JISIKIE NYUMBANI KWENYE MFUMO")}</span><h2>${t("Two languages.<br>One shared understanding.", "Lugha mbili.<br>Uelewano mmoja.")}</h2><p>${t("Switch between English and Swahili. The same rooms, the same records, the same team — in the language that feels natural.", "Badili kati ya Kiingereza na Kiswahili. Vyumba vilevile, taarifa zilezile, timu ileile — kwa lugha inayokufaa.")}</p><a class="text-link" href="/karibu/${sw ? "en" : "sw"}${suffix}">${sw ? "Explore in English" : "Angalia kwa Kiswahili"} ${arrow}</a></div></section>
  <section class="questions reveal" id="questions"><div><span class="eyebrow">${t("A FEW THINGS TO KNOW", "MAMBO MACHACHE YA KUJUA")}</span><h2>${t("Before you settle in.", "Kabla hujaanza.")}</h2></div><div>${faqs.map(([q, a]) => `<details><summary>${q}<span aria-hidden="true">+</span></summary><p>${a}</p></details>`).join("")}</div></section>
  <section class="closing reveal"><span class="eyebrow">${t("MAKE ROOM FOR A BETTER DAY", "PATA NAFASI KWA SIKU BORA")}</span><h2>${t("A warm welcome.<br>A well-run hotel.", "Karibu yenye ukarimu.<br>Hoteli inayosimamiwa vizuri.")}</h2><a class="action" href="${login}">${t("Open your workspace", "Fungua mfumo wako")} ${arrow}</a><p>${t("Have an invitation? Your hotel workspace is ready for you.", "Una mwaliko? Mfumo wa hoteli yako unakusubiri.")}</p></section></main><footer class="product-footer"><div class="footer-brand"><a class="brand" data-brand-home href="/karibu/${locale}${suffix}" aria-label="${t("Reload Karibu Stay home", "Pakia upya ukurasa wa Karibu Stay")}">${brand}</a><p>${t("Thoughtfully made for hospitality.", "Imeundwa kwa ukarimu na umakini.")}</p></div><nav aria-label="${t("Project links", "Viungo vya mradi")}"><a href="${login}">${t("Staff workspace", "Mfumo wa wafanyakazi")} ${arrow}</a><a href="https://amka-labs.mbwanaally1088.workers.dev/">Amka Labs ${arrow}</a><a href="https://mbwana-ally.mbwanaally1088.workers.dev/">${t("Built by Mbwana Ally", "Imejengwa na Mbwana Ally")} ${arrow}</a></nav><span>© ${new Date().getUTCFullYear()} Karibu Stay</span></footer></body></html>`;
}
