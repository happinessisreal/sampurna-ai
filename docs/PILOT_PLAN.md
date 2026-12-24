# Sampurna AI — Pilot Plan

**Goal:** before growing, show that Sampurna really helps people eat complete protein on their budget, that it is easy to use, and that the science holds up when nutritionists check it.

## 1. Who takes part

| Market | Opportunity | First step | What they use |
|---|---|---|---|
| **B2C** | Affordable nutrition for families (and students) | **50–100 households**, plus students in halls, messes and hostels | Protein Advisor, food combos, weekly menu, shopping list |
| **B2B** | Factory canteens and food manufacturers | **1–2 institutional pilots** | Canteen & school planner (menus, purchase orders, impact figures); formulation lab for food makers |
| **B2B2C** | Nutritionists and healthcare partners | **5–10 professional partners** | Nutritionist's desk (check and approve a client's chart); review of the science |

Mix households across income levels and areas: at least one low-income urban area, one peri-urban area and families with young children or a pregnant woman. Students are a separate group because they shop and cook differently (small budgets, shared kitchens).

## 2. What we want to learn

| # | Question | Measure | Proposed target |
|---|---|---|---|
| H1 | Can people finish the Protein Advisor on their own? | Share of starters who reach the result; time taken (observed in onboarding) | ≥ 80% finish, median < 3 min |
| H2 | Is it easy? | One-tap ease score (1–5) after the result, plus the weekly check-in | Average ≥ 4.0 |
| H3 | Do people actually cook from it? | Weekly check-in: "Did you cook from the plan?" yes / partly / no | ≥ 60% yes or partly by week 3 |
| H4 | Does it fit the budget? | Weekly check-in: "Was it within your budget?"; user price reports vs. our prices | ≥ 70% yes; price gap ≤ 15% |
| H5 | Do people like the food? | Dish thumbs up/down and reasons (cost, taste, availability, time) | ≥ 70% thumbs-up per dish; fix any dish with > 30% "taste" |
| H6 | Is the science right? | Nutritionist review checklist (section 5) | No critical errors open at the end |
| H7 | Does it save canteens money? | Canteen planner cost per person per day vs. their current menu at equal protein | A saving the canteen confirms with its own invoices |

The targets are proposals for the team to agree on before the pilot starts.

## 3. Timeline (6 weeks)

| Week | Activity |
|---|---|
| 0 | Recruit and get consent. Participants sign up in the app (**পাইলটে যোগ দিন**) or are signed up by a field volunteer. |
| 1 | Onboarding: a 10-minute session where the person completes the Advisor on their own phone. Note where they hesitate. |
| 1–4 | Use the weekly menu and shopping list. Answer the weekly check-in (1 minute). Report shop prices and rate dishes. |
| 2–4 | Nutritionists review the science (section 5) and use client plans with 2–3 real clients each. Canteens run one week of menus. |
| 5 | 15-minute interviews with about 15 households, all nutritionists and the canteen managers. |
| 6 | Analyse, fix the top problems, decide what to build next. |

## 4. What the app already collects

| Data | Endpoint | Who can see it |
|---|---|---|
| Sign-ups (role, contact, area, household size, note, consent) | `POST /api/pilot/signup` | Contacts: pilot team only (`GET /api/pilot/signups` with the admin token). Public: counts per role. |
| Weekly check-in (ease 1–5, followed plan, within budget, comment) | `POST /api/pilot/checkin` | Averages and counts in `GET /api/pilot/summary` |
| One-tap ease score after the Advisor result | `POST /api/pilot/checkin` | Same as above |
| Dish feedback (thumbs up/down + reason) | `POST /api/feedback` | `GET /api/feedback/summary` |
| Shop prices people actually paid | `POST /api/price-reports` | Median per food in the app |
| Shared plans (QR / link) | `POST /api/plans` | Anyone with the link |

### Reading sign-ups

```bash
curl -H "X-Admin-Token: $PILOT_ADMIN_TOKEN" https://<app>/api/pilot/signups
```

The endpoint is switched off (404) unless `PILOT_ADMIN_TOKEN` is set on the server.

### Prepare the live server (once, before inviting anyone)

Pilot data lives in one SQLite file. **A container's own disk is replaced on every deploy**, so the live app keeps the file in Azure Blob Storage (`backend/remote_db.py`): it is read when it changes and stored after every write. The first command sets this up; the second creates the team's admin token:

```powershell
./scripts/setup_pilot_azure.ps1 -StorageAccount <unique-lowercase-name>
./scripts/setup_pilot_azure.ps1 -AdminToken   # prints the password that opens the sign-up list; save it
```

Then open `/api/health`: `pilot.data_survives_deploys` and `pilot.signups_readable` must both be `true`.

### Client lists are private

Each nutritionist starts a list in the app and gets a key. Only that key opens the list, on any device. The server stores a hash of the key, so a lost key cannot be recovered: ask nutritionists to write it down. The desk also shows a six-character code to give to clients. It only lets a family send in its menu, after agreeing to share it; it cannot open the list.

## 5. Nutritionist review checklist

Ask each partner to check these against their practice, and log any disagreement as an issue:

1. **Protein needs** (How we calculate → step 1): typical daily need and grams per kg for adults, teens, children, older adults and pregnancy, including the trimester increases.
2. **Condition rules** in the client planner: kidney disease (0.6 g/kg), anaemia (iron target × 1.5, vitamin C advice), diabetes (less white rice), pregnancy trimesters.
3. **Protein quality grading:** FAO (2013) DIAAS, with ≥ 100% complete and 75–99% good. Are the combinations on the **সাশ্রয়ী জোড়া** page sensible portions?
4. **Food data:** spot-check 5 foods against the Bangladesh food composition table (INFS). Flag any food that should change from *estimate* to *verified*, or the other way round.
5. **Wording:** is every health statement plain, correct and free of medical claims?

## 6. Consent and privacy

* Sign-up needs explicit consent: the person agrees the team may contact them about the pilot, and that their details are not shared or shown publicly.
* Collect only what is listed above, with no health records. The nutritionist's desk stores a name, notes, a condition chosen by the nutritionist, and the menu a family agreed to send. Partners should use initials, not full names.
* Delete contact details within 3 months of the pilot ending, unless the person agrees to stay in touch.

## 7. After the pilot

* **B2C:** keep the household app free. Decide whether to add an SMS/WhatsApp version (`POST /api/sms/plan` already formats a text reply) for families without smartphones.
* **B2B2C:** turn nutritionist feedback into a reviewed-by note on the How we calculate page, naming only partners who agree.
* **B2B:** turn a successful canteen pilot into a paid menu-and-procurement service. Use the formulation lab with 1–2 food makers to design a low-cost product that families can later buy as a "combo".
