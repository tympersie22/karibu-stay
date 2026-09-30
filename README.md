# Karibu Stay

A calmer way to run a hotel. A working Expo / React Native prototype for independent hotels, lodges and small hotel groups in Mainland Tanzania and Zanzibar.

**Status:** interactive local prototype, with fictional guest records and a fixed business date of 29 September 2026. It is not a production PMS. No real payments, messages, website publishing or external bookings occur.

The `preview` EAS profile keeps the fictional demo for internal review. The `production` profile shows a bilingual setup screen instead of hotel workflows until server-backed identity, inventory and folios exist. This is a release gate, not a working live service. See [production preparation](../karibu-production-readiness.md).

The selected infrastructure is Railway for API hosting, PostgreSQL and private object storage, Clerk for staff identity, and Expo EAS for mobile builds. The Railway project and its development, staging and production environments exist. A production Railway web service serves only the [bilingual setup gate](https://karibu-stay-production-5151.up.railway.app/); PostgreSQL, API, storage and Clerk have not been provisioned. The server foundation, migration runner, Railway IaC plan and CI/deployment workflow are described in [infrastructure](INFRASTRUCTURE.md).

## Run

```sh
npm install
npx expo start --port 8088
```

Open the web preview at http://localhost:8088. In Expo's terminal, use `i` for the iOS simulator or scan the QR code with a compatible Expo Go version. A development build will be needed when adding native modules that Expo Go does not include. The current project uses Expo SDK 57, React Native 0.86 and Expo Router.

```sh
npm run typecheck
npm test
npm run lint
npx expo export --platform web
```

The web export is written to `dist/`. Railway serves a production-mode export that displays the setup gate on every route. Do not publish the demo build as a real hotel management portal: there is no authentication or server-side authorization.

## Explore

1. **Today:** morning brief, arrivals, departures, occupancy, readiness and balances.
2. **Stays:** searchable reservations, room availability, check-in, folios, sample payment records and checkout.
3. **Rooms:** separate occupancy, cleaning, inspection and maintenance states. A maintenance block is released only after repair and inspection.
4. **Growth:** direct-booking preview, bilingual SEO editor, marketing drafts, guest extras and revenue/channel views.
5. **More:** property switcher, English/Kiswahili, light/dark appearance, property-specific handover notes and illustrative subscription plans.

Try room 202's repair → inspection → release sequence. Try checking Amina into room 103 before cleaning it; the app should reject that action. Then clean, inspect and check in. A same-day arrival cannot check in while the previous guest is still in-house. Overlapping reservations are rejected; same-day checkout/check-in intervals are allowed. Payment amounts cannot exceed the balance. Checkout with a balance is rejected; successful checkout marks the room dirty.

On mobile, the app uses native tab bars, SF Symbols, navigation transitions and date controls. Primary buttons have a short Reanimated press response and native haptics. Unsaved forms have a discard guard. The browser uses corresponding responsive layouts and an in-app confirmation dialog.

## Scope and limitations

- Demo data persists locally through Zustand + AsyncStorage. No cross-device synchronization, server, database, login or staff permissions exist yet.
- Property switching separates the sample room, stay, campaign, SEO and handover data. This is UI scoping, **not a security boundary**.
- Reservation creation currently assumes two guests and fixed example nightly rates. There is no full rate calendar, editing/cancellation workflow, group allocation, tax calculation, invoice engine or night audit.
- Folios record sample money and total extras; they are not an accounting ledger, fiscal receipt or payment integration. Payment-method details are retained in local state. Extra-service fulfilment and stock are not modelled.
- Campaigns are saved drafts; sending, consent history, unsubscribe handling and delivery reporting are future integrations.
- The guest-booking page is a private preview. The SEO editor changes local content previews; it does not publish metadata or index a site. The future public website must be separately rendered and secured from the staff app.
- Interface copy supports English/Kiswahili. Sample room categories, booking channels and display dates are localized; hotel names and partner brands retain their spelling. Native-speaker review, complete plural rules and hotel-content translation remain launch requirements.
- Prices, hotel names, guest records and packages are fictional examples. Subscription options are pricing hypotheses, not offers. Mainland/Zanzibar fiscal and other compliance rules are not implemented.

## Verification

TypeScript, ESLint and 12 domain tests pass. The dependency audit reports 15 moderate advisories (including transitive Expo/tooling and routing dependencies); there are no reported high or critical advisories. Proposed automatic fixes include incompatible SDK downgrades, so these were not applied. Resolve and re-audit before production. Web export succeeds. Browser interaction checks covered room-release gating; dirty-room check-in rejection; cleaning → inspection → check-in; overpayment rejection; recorded settlement → checkout → dirty room; reservation validation and successful creation; unsaved-edit confirmation; extras affecting balances; campaign save; SEO save → booking preview; language/theme/property switches; and annual-plan selection. Saved checkout data survived a browser reload. The same-day occupancy guard and property-specific handover isolation were also verified in the browser. Expo Doctor passes all 21 compatibility checks.

The current-source standalone iOS Release build succeeded with 0 errors and 1 warning, was installed in the iPhone 17 Pro simulator, and launched as `com.karibustay.prototype`. Maestro 2.11.0 then completed a native accessibility-driven smoke flow: clean launch, English/Kiswahili welcome switching, onboarding, Today, Growth, bilingual SEO, modal dismissal and More. The repeatable flow is in `e2e/maestro/native-smoke.yaml`; the 88-second H.264 simulator recording is in `native-motion/karibu-native-smoke.mp4`. Device Hub's direct control API still times out, but it is no longer a blocker for simulator automation. Apple's Animation Hitches instrument is unsupported on this simulator runtime, so numeric frame-rate/hitch sign-off still requires a supported physical iPhone. The Android bundle export succeeds; an Android binary/device run, small-iPhone pass and complete accessibility audit remain open. See the [verification record](VERIFICATION.md) and [design and launch plan](../karibu-product-design.md).

## Research and artwork

The installed Appllama usage and app-design skills were read and applied. Appllama MCP OAuth is connected and a targeted catalogue pass covered Airbnb's eight-screen accommodation-booking flow, Roame's seven-screen hotel-search flow, Wanderlog's home/discovery and paywall patterns, ten language-selection references and ten subscription-plan references. The concrete observations and Karibu decisions are recorded in `APPLLAMA-RESEARCH.md`. The visual direction keeps quiet typography, monochrome illustration, generous spacing and small daily rituals; assets and hotel copy are original.

Original doorway artwork: `assets/brand/doorway.png`, generated with `image_gen.imagegen` using a transparent background. Prompt direction: “a single original hand-drawn charcoal/ink coastal Swahili arched doorway, tiny palm, sun/horizon; restrained sparse black, transparent, no text, UI or logo.” No Stoic artwork was copied.

Reference links and business assumptions are recorded in [the product plan](../karibu-product-design.md). Browser screenshots are in `screenshots/`.
