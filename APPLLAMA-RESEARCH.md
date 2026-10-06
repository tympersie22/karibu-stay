# Karibu Stay — Appllama design research

**Research date:** 30 September 2026  
**Connection:** Appllama MCP over OAuth  
**Allowance after research:** 1,488 of 1,500 monthly credits remaining

This was a targeted study for Karibu Stay, a bilingual hotel-operations product for Mainland Tanzania and Zanzibar. Appllama media carries a provenance watermark; it was ignored and is not reproduced in Karibu artwork.

## Reference set

| Reference | Evidence inspected | Why it matters |
|---|---:|---|
| Airbnb | Full 8-screen Accommodation Booking flow | Progressive hotel detail disclosure, room choice, amenities, map, reviews, policies and a persistent booking action |
| Roame | Full 7-screen Hotel Search flow | Hotel home, list/map results, property detail, dates, rate comparison and map preview |
| Wanderlog | 3 Home & Discovery screens, 2 Paywall screens, profile and pricing metadata | Calm dashboard hierarchy, contextual upsell, explicit annual-plan/trial disclosure and dismissible monetization |
| Language patterns | 10 language-selection/settings screens across Kinedu, Slack, Discord and others | First-run choice, settings access, native language names and reassurance that the choice can change later |
| Monetization patterns | 10 subscription/paywall screens across calendar, travel, learning and planning apps | Plan comparison, visible billing period, trial terms, renewal disclosure, restore/legal links and a single primary action |

Airbnb's catalogue profile also lists Swahili among its supported languages. That supports treating Kiswahili as a first-class product language rather than a partial translation layer.

## Patterns to adopt

1. **Separate staff operations from guest commerce.** Airbnb and Roame keep discovery, property detail, date/rate selection and booking confirmation as a clear sequence. Karibu's public booking site should follow that sequence while the staff app stays focused on inventory and service work.
2. **Use progressive disclosure for property content.** Lead with the hotel image, identity, location, availability and one primary action. Put rooms, amenities, policies, map and reviews in clear sections instead of one dense page.
3. **Keep a stable action near the decision.** Hotel references use a sticky price/action footer. Karibu's booking page should keep dates, total price and “Book directly” visible after the guest begins choosing a stay.
4. **Make prices comparable.** Roame presents rate alternatives as separate cards with the unit and total context. Karibu should show refundable/non-refundable terms, taxes/fees and total stay price before payment.
5. **Give language its own first-run decision.** The inspected Kinedu screen names each language in a large row and says it can be changed later. Karibu's production onboarding should present “English” and “Kiswahili” as equal options, then keep the switch in More.
6. **Keep the operations dashboard calm.** The strongest dashboard references emphasize one current job, a few meaningful metrics and a persistent navigation model. Karibu's Today screen already follows this approach; avoid filling it with marketing cards or global analytics.
7. **Monetize after value is visible.** Wanderlog places Pro prompts around active travel planning and clearly states the annual total and trial. Karibu should let a hotel complete setup and see its real room workflow before presenting a trial or plan choice.
8. **Disclose commercial terms completely.** Any trial screen needs the trial length, renewal price and cadence, cancellation route, taxes/fees, legal links and a dismiss/continue-later path. For hotel operators, invoices and account ownership also need to be explicit.

## Karibu-specific decisions

- Keep the Stoic-inspired quiet palette and generous spacing; use stronger color only for status, risk and the primary action.
- Preserve Today, Stays, Rooms, Growth and More as the stable staff navigation. Growth remains secondary to daily hotel work.
- Change production onboarding from a small language toggle to a deliberate two-option language step, followed by property region, time zone, currency and fiscal configuration.
- Build the public hotel page as a separate web product with progressive property sections, sticky booking context, canonical English/Kiswahili URLs and transactional inventory revalidation.
- Keep subscriptions per property or room band first. Treat transaction and upsell commissions as optional, separately disclosed products.
- Do not imitate consumer paywall urgency. A hotel plan screen should show operational limits, support level, data export, billing ownership and the exact monthly/annual total.

## What this research does not prove

Appllama shows product patterns and current catalogue metadata; it does not validate Tanzania law, hotel workflow correctness, price willingness, App Store approval or accessibility. Those require operator interviews, native-user testing, legal/fiscal review and release evidence.

## 1 October 2026 — Stoic reference for the staff web workspace

The Appllama MCP connection was checked again (1,500 monthly credits available at the start of this session). I inspected Stoic's Home (3 screens), Trends (6), Check-In (3) and Profile (4) flows, including the Home Dashboard and Activity Trends images. The relevant pattern is a quiet neutral canvas, one large task-focused area, small status markers, distinct white information cards, and a stable navigation model. The Trends view keeps a time filter and metric explanation close to the data instead of turning the whole page into charts. The Home view places the next meaningful action above secondary content.

Karibu's web adaptation uses that hierarchy for hotel work: arrivals and room readiness are the first view; reservations, rooms and folios stay in persistent navigation; the reservation detail appears beside the list on wide screens. The palette remains Karibu's warm neutral family with a single olive action accent. Motion is limited to hover/press feedback and is removed when the browser requests reduced motion. Stoic's journaling copy, illustrations, upsells and screen geometry are not copied. Appllama is a mobile reference library, so the desktop grid and form behavior also need direct browser verification and hotel-staff acceptance.
# Channel workspace — 6 October 2026

Appllama semantic search for integration and connected-account flows returned ten references. Tiimo's Connected Calendars screen (`oth_t2q5z`) was visually inspected: one clear connection action, quiet spacing, and explicit disconnected state. Those principles inform the new Channels setup; the hotel calendar and mapping UI use Karibu Stay's existing design system. This was reference research for the hosted web workspace, not evidence of native motion testing or a full reproduction of Tiimo.

## Channel synchronization and guest inbox — 2026-10-06

Inspected 20 Appllama image references in the browser before writing the new interface. References retrieved in two MCP searches (2 credits). Some full-resolution images exceeded the viewport; those reviews cover the visible region only.

- Plaud: AI Note Taker — Integrations (`6450364080/oth_7leye`)
- Sorted³ - Calendar Notes Tasks — Integrations Settings (`1306893526/oth_g4v5d`)
- Todoist: To Do List & Calendar — Settings Overview (`572688855/oth_bpdfv`)
- CloserCoach - AI Sales Trainer — AI Hub Integrations (`6742204639/oth_oq4x0`)
- Tiimo: To-Do List Planner — Settings Overview (`1480220328/oth_50q34`)
- Cat On Chair: Pomodoro Timer — Settings System (`6746562271/oth_504fg`)
- Gravl: AI Personal Trainer — Settings Apps (`6450921637/oth_fna1o`)
- Superlist: To Do List & Team — Integrations Settings (`1547585270/oth_f2jej`)
- MindNode: Mind Map & Outline — Settings List (`6446116532/oth_u60d4`)
- Structured: Daily Planner Todo — Settings Integrations (`1499198946/oth_erxav`)
- Zillow Real Estate & Rentals — Inbox Empty (`310738695/oth_c6qsl`)
- V1 Golf: Golf Swing Analyzer — Messages (`349715369/oth_xgqpi`)
- Drafts — List Options (`1236254471/oth_flucu`)
- Ancestry: Family History & DNA — New Message (`349554263/oth_lttre`)
- Reddit — Chat Actions Sheet (`1064216828/oth_timhg`)
- Spark Mail: AI Email Assistant — Inbox Layout Picker (`997102246/oth_bslc5`)
- Duet Display — Manage Account Modal (`935754064/oth_pacax`)
- Hallow: Prayer & Meditation — Messages Empty (`1405323394/oth_czinu`)
- Retro — Photos with Friends — Messages (`6443709020/oth_1pv7g`)
- Tapas – Comics and Novels — Inbox Activity Empty (`578836126/oth_xykjq`)

Adopted: Todoist’s quiet last-sync timestamp; Sorted’s grouped service rows; Superlist’s per-service connection state; Plaud’s connection-specific primary action; Spark’s focused list; Retro/Hallow’s concise, actionable empty state. Avoided repeating brand icons and decorative gradients. Web implementation uses existing warm tokens, native details disclosure, restrained 130–160ms feedback, and reduced-motion overrides. Verification targets the hosted web app as requested; no native simulator performance claim.
