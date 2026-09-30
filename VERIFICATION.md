# Verification record

Checked against the requested goal on 29 September 2026. This records the scope of evidence, not a production certification.

| Requirement | Evidence | State |
|---|---|---|
| Swahili-inspired English-friendly name | Karibu Stay app configuration, wordmark and product plan | Implemented; name availability not researched |
| Calm Stoic-inspired design | Official reference research, Appllama hotel/travel/paywall/language catalogue pass, original artwork, inspected English and Kiswahili screens | Implemented; continue testing with operators |
| Hotel operations | Reservation/availability, readiness, check-in/out and folio browser journeys | Verified in browser |
| Safe room turnover | 12 domain tests plus same-day occupancy rejection in the browser | Verified for covered cases |
| Mainland and Zanzibar | Two property workspaces; switching changes rooms/guests; handover save on Zanzibar remains blank on Mainland and is retained when switching back | Verified locally; not server authorization |
| English/Kiswahili | Interface, room categories, booking channels, regions and display dates; 402px room-grid screenshot | Verified in browser; native-speaker copy review remains |
| Revenue | Computed sample insights, payment validation, extras affecting folio balances | Verified locally; no real payment processing |
| Marketing/SEO | Saved campaign draft, SEO edits, bilingual booking preview | Verified locally; no sending or publishing |
| Monetization | Monthly/annual pricing preview and local plan selection; alternative business models in product plan | Verified as concept, not billing |
| Motion and native behavior | Reanimated press response, native navigation/sheets, native date control, keyboard inset handling; Maestro Release smoke flow and 88-second recording | Native simulator flow passes; physical-device hitch/FPS measurement remains |
| Toolchain | TypeScript, ESLint, Expo Doctor 21/21, web and Android bundle exports | Pass |
| Production separation | EAS preview/production profiles; production-mode web export displays only the bilingual setup gate | Web-verified; no post-change native build or store submission |
| Native release build | `npx expo run:ios --configuration Release --device C68D1640-8A6B-421C-84D1-3E25AC2BBD5A --no-bundler --output ../../work/karibu-ios-build` plus `e2e/maestro/native-smoke.yaml` | Build succeeded: 0 errors, 1 warning; native 24-step smoke flow passed on iPhone 17 Pro / iOS 26.3 |

## Remaining external dependencies

- Appllama MCP is OAuth-connected. The targeted research pass used 12 credits and left 1,488 of 1,500 monthly credits on 30 September 2026. `APPLLAMA-RESEARCH.md` records the studied flows and design decisions.
- Device Hub's direct UI-control API still times out, but Maestro now controls the same iOS simulator through the native Accessibility layer. Keep the Maestro smoke flow in CI or pre-release checks and investigate Device Hub separately only if its own control surface is required.
- The Release simulator flow is recorded and passes. Apple's Animation Hitches template reports that hitches are unsupported on this simulator platform. Run that instrument or an equivalent frame-pacing capture on a supported physical iPhone before claiming a measured 60 fps result. Android native, small-iPhone, reduced-motion, large-text and offline/reconnect passes remain open.

## Useful reproduction cases

- Room 202 must remain blocked until repair and inspection are complete.
- Amina's dirty room must reject check-in until cleaned and inspected.
- Room 104 allows a back-to-back reservation on Daniel's checkout day, but rejects check-in while Daniel is still in-house. Checkout makes it dirty, so preparation remains required.
- Invalid date ranges advertise no available rooms.
- An amount above the guest balance is rejected; a valid recorded payment reduces the balance.
- A saved campaign remains a draft and sends nothing.
- Handover notes stay with their property.

Sample data is fictional. Native and browser persistence are separate. The browser used for verification contains sample records created by the checks.
