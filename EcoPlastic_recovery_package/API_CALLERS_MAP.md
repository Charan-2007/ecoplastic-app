# EcoPlastic API Caller Registry & Contract Map

This document maps all 27 API endpoints to their caller locations in the frontend code, detailing HTTP methods, request bodies, expected response keys, and bound DOM elements.

---

| # | Route | Method | Caller File(s) & Line(s) | Request Payload | Expected Response Fields | Bound DOM Elements / Actions |
|---|---|:---:|---|---|---|---|
| 1 | `/api/auth/register` | `POST` | `signup.html:212` | `{ name, email, password, role, address?, phone?, centerId?, companyName?, website?, description? }` | `{ success: true, user: User }` | Redirects to role dashboard; stores user in `localStorage` |
| 2 | `/api/auth/login` | `POST` | `login.html:80` | `{ email, password }` | `{ success: true, user: User }` | Redirects to role dashboard; sets session cookie |
| 3 | `/api/auth/me` | `GET` | `main.js:58` | None | `{ success: true, user: User }` | Validates session across all pages, syncs points and user badge |
| 4 | `/api/auth/log-action` | `POST` | `main.js:107` | `{ action: string }` | `{ success: true }` | Background client action logging |
| 5 | `/api/auth/my-logs` | `GET` | `profile.html:353` | None | `{ success: true, logs: AuditLog[] }` | Populates `#user-logs-list` activity timeline |
| 6 | `/api/ai/analyze` | `POST` | `main.js:763` | `{ item: string }` | `{ success: true, analysis: { item, bin, composition, instructions, confidence, verifier, verifiedAt } }` | `#aiItemInput`, `#aiScanningPulse`, `#aiAnalysisResult` |
| 7 | `/api/centers` | `GET` | `centers.html:139`<br>`deposit.html:253`<br>`signup.html:228`<br>`partner.html:233` | None | `{ success: true, centers: Center[] }` | Populates `#centers-list`, Leaflet markers, `#centerSelect`, `#centerId` |
| 8 | `/api/centers` | `POST` | `admin.html:373` | `{ name, address, lat, lng, timings, contactNumber }` | `{ success: true, center: Center }` | Form `#center-form` submission |
| 9 | `/api/admin/stats` | `GET` | `admin.html:398`<br>`dashboard.html:310` | None | `{ success: true, stats: { impact: {...}, users: {...} }, topRecyclers?: User[] }` | Populates KPI cards and `#leaderboard-container` |
| 10 | `/api/admin/users` | `GET` | `admin.html:460` | None | `{ success: true, users: User[] }` | Populates `#users-list-body` and filter search `#user-search` |
| 11 | `/api/admin/logs` | `GET` | `admin.html:498` | None | `{ success: true, logs: AuditLog[] }` | Populates `#admin-logs-list` system security audit feed |
| 12 | `/api/deposits` | `POST` | `deposit.html:185` | `{ centerId, plasticType, weightKg }` | `{ success: true, deposit: { depositCode, plasticType, weightKg, pointsEarned } }` | Form `#deposit-form`; renders `#code-card`, reveals `#sim-btn` |
| 13 | `/api/deposits/history` | `GET` | `partner.html:242` | None | `{ success: true, deposits: Deposit[] }` | Populates `#logs-container` on partner console |
| 14 | `/api/deposits/my-deposits` | `GET` | `dashboard.html:279`<br>`profile.html:267` | None | `{ success: true, deposits: Deposit[] }` | Populates `#deposits-list` and `#deposits-log-list` |
| 15 | `/api/deposits/verify` | `POST` | `partner.html:189` | `{ depositCode, verifiedWeightKg, verifiedPlasticType }` | `{ success: true, deposit: Deposit }` | Form `#verify-form`; updates partner collection list |
| 16 | `/api/deposits/sim-verify` | `POST` | `deposit.html:238` | `{ depositCode }` | `{ success: true, message: string }` | Presentation simulator button `#sim-btn`; redirects to dashboard |
| 17 | `/api/events` | `GET` | `events.html:139` | None | `{ success: true, events: Event[] }` | Populates `#events-container` cards |
| 18 | `/api/events` | `POST` | `admin.html:349` | `{ title, description, date, time, location, pointsReward, maxParticipants }` | `{ success: true, event: Event }` | Form `#event-form` event publisher |
| 19 | `/api/events/my-events` | `GET` | `events.html:102` | None | `{ success: true, registrations: Registration[] }` | Populates `#joined-events-list` |
| 20 | `/api/events/register/:id` | `POST` | `events.html:191` | URL param `:id` | `{ success: true, registration: Registration }` | "Join Drive" button on event card |
| 21 | `/api/pickups` | `POST` | `pickup.html:168` | `{ weightKgEstimate, plasticType, pickupDate, address, contactNumber, notes }` | `{ success: true, pickup: Pickup }` | Form `#pickup-form`; appends to pickup request timeline |
| 22 | `/api/pickups/pending` | `GET` | `admin.html:410`<br>`partner.html:264` | None | `{ success: true, pickups: Pickup[] }` | Populates `#pickups-list-body` and `#pickups-container` |
| 23 | `/api/pickups/my-pickups` | `GET` | `pickup.html:188`<br>`profile.html:297` | None | `{ success: true, pickups: Pickup[] }` | Populates `#pickups-list` and `#pickups-log-list` |
| 24 | `/api/pickups/:id/status` | `PUT` | `admin.html:447`<br>`partner.html:212,318` | `{ status, verifiedWeightKg?, verifiedPlasticType? }` | `{ success: true, pickup: Pickup }` | Approve/Cancel buttons, Claim button, Complete Pickup modal |
| 25 | `/api/rewards` | `GET` | `rewards.html:209` | None | `{ success: true, rewards: Reward[] }` | Populates `#rewards-container` store grid |
| 26 | `/api/rewards` | `POST` | `business.html:231` | `{ title, description, costPoints, category, voucherCodePattern, stock, expiryDate }` | `{ success: true, reward: Reward }` | Form `#reward-form` on business console |
| 27 | `/api/rewards/my-redemptions` | `GET` | `rewards.html:294`<br>`profile.html:327` | None | `{ success: true, redemptions: Redemption[] }` | Populates `#vouchers-history-container` and `#vouchers-log-list` |
| 28 | `/api/rewards/partner-impact` | `GET` | `business.html:245` | None | `{ success: true, stats: {...}, rewards: Reward[], redemptions: Redemption[] }` | Populates sponsor stats, `#rewards-list-body`, `#redemptions-list-body` |
| 29 | `/api/rewards/redeem/:id` | `POST` | `rewards.html:272` | URL param `:id` | `{ success: true, voucherCode: string, pointsRemaining: number }` | Redeem button modal; opens `#success-modal` with coupon code |

---
**Verification Guarantee**: Every element ID, form field name, and API payload in this registry must be maintained verbatim across all redesigned templates.
