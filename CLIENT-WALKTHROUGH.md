# Karibu Stay — Saturday client walkthrough

Meeting: Saturday, **17 October 2026**. This is the presenter’s guide, not a claim of completed hotel onboarding.

## Open these before the meeting

- [Official website](https://karibu-stay.pages.dev/karibu/en/) — English and Swahili product tour.
- [Alternate website](https://karibu-stay-public.mbwanaally1088.workers.dev/karibu/en/) — same product site if the Pages hostname has local connectivity trouble.
- [Owner workspace](https://karibu-stay-production-5151.up.railway.app/workspace) — sign in beforehand; enter codes only in Clerk.
- [The Quiet Stay booking page](https://production-public-web-production.up.railway.app/en) — explicitly fictional, no real accommodation or payment.

Use The Quiet Stay throughout. Do not grant the client access, invite an address, enter their guest data or connect their OTA account during a sales demonstration without agreeing the actual onboarding scope.

## Ten-minute story

1. **The problem (one minute).** “Karibu Stay brings the front desk, rooms, tasks and financial records together, so the team can see what needs attention.” Show the website, then switch to the signed-in workspace.
2. **Owner visibility (one minute).** Show the dashboard, date range and room status. Explain that the reference records are fictional and some historical. Do not present sample revenue as a customer result.
3. **A guest request (two minutes).** Open Booking requests and find **Saturday Walkthrough**, arrival 17 October, departure 19 October, Standard Double, TZS 500,000 total. The request was submitted through the public page on 15 October. Before confirmation, review the current price and availability. A request does not reserve inventory; confirmation does. If already confirmed during rehearsal, open that reservation rather than confirming another request.
4. **Front desk and finance (two minutes).** Open the stay and folio. Explain room charges, external payment records and commercial documents. Show currency controls: display conversion is distinct from recording a USD/GBP payment with its exchange rate. Never enter a fake payment against a real hotel. Statements/pro-formas are not fiscal receipts, and no card is charged in this reference environment.
5. **Team handover (two minutes).** Open Team & access and My tasks. Show assignee, checklist, due date and work-order status. Invited staff use the same staff URL with their own verified account. The open workspace refreshes task counts; assignment emails/push notifications are not enabled. Do not send invitations as part of the pitch.
6. **Distribution (one minute).** Open Channels → Sync & inbox. Show delivery receipts, incoming booking history and the cancelled Integration Reference Guest. Say: “The integration is running against Channex’s test property. Booking.com and Airbnb activation requires certification and the hotel’s authorized channel setup.”
7. **Close (one minute).** Ask which workflow causes the most daily friction. Agree a bounded pilot and the information needed to configure it, rather than promising that every integration is already active.

## What is working versus what needs activation

| Area | Honest description |
| --- | --- |
| Hosted app | Railway-hosted reference workspace; no local demo required. |
| Public inquiry | Live hosted request flow; staff confirmation required, no instant payment or inventory hold. |
| Hotel operations | Rooms, reservations, check-in/out, housekeeping, work orders, team access and reports are implemented. Owner-session rehearsal must be completed after sign-in. |
| Money | TZS ledger; USD/GBP display and external settlement records with exchange rates. Real merchant charges/refunds are not enabled. |
| Fiscal documents | Commercial statements/pro-formas; official country-specific fiscal integration remains separate. |
| Channels | Automated Channex staging inventory/rates, webhooks, intake and retry engine verified. No certified real Booking.com/Airbnb connections yet. |
| Messaging | Inbox/reply implementation and retry tests exist; actual channel conversation testing is pending. |
| Sign-in | Clerk development instance is still used. A controlled domain and separate Clerk production configuration are required for real operations. |
| Backups | Daily logical backup uploads observed through 15 October. A clean isolated restore drill remains an onboarding gate. |

## Before a real hotel pilot

- Confirm an authorized hotel owner/manager, property details, room inventory and staff roles.
- Confirm a controlled domain, production Clerk setup and secure migration of owner/staff identity assignments.
- Agree data location, retention and applicable privacy/fiscal arrangements with the operator.
- Finish a restore drill and deployment/rollback checks for the agreed scope.
- Select the approved merchant provider; test charge, refund and reconciliation without assuming recorded payments equal transferred money.
- Complete Channex certification, authorized OTA mapping and channel-specific messaging tests. Non-TZS OTA booking accounting, tax/extra combinations and financially active booking revisions still require review.
- Agree pricing and support based on the actual scope and provider costs. No subscription price, launch date or certification deadline is promised by this guide.

## Rehearsal record — 15 October

API readiness and staff HTTP response passed. Public product and hotel pages opened in the browser. The fictional Saturday request was accepted by the public form. Channex feed polling remains active, with zero queued jobs or pending booking reviews at the check. Backup logs show daily uploads 9–15 October. Owner sign-in was pending during the initial check; do not describe that owner walkthrough as completed until it has been exercised.

The booking hardening release fixes closed-rate searches and invalidates quotes when dates/party size change. Release validation and final deployment results are recorded in the accompanying readiness report.
