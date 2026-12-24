<p align="center">
  <img src="assets/logo.svg" alt="Sampurna AI (সম্পূর্ণা AI) Logo" width="660" />
</p>

<h1 align="center">Sampurna AI (সম্পূর্ণা AI)</h1>
<p align="center">
  <strong>Making complete, affordable nutrition accessible through science and AI.</strong><br />
  <em>বিজ্ঞান ও AI দিয়ে সবার জন্য কম খরচে সম্পূর্ণ পুষ্টি।</em><br /><br />
  <a href="https://sampurna-ai.redrock-6730a1fa.japaneast.azurecontainerapps.io"><strong>Live app</strong></a> ·
  <a href="docs/PRODUCT_OVERVIEW.md"><strong>Product overview</strong></a> ·
  <a href="docs/PILOT_PLAN.md"><strong>Pilot plan</strong></a> ·
  <a href="docs/DEMO_WALKTHROUGH.md"><strong>Demo walkthrough</strong></a>
</p>

---

## 1. What Sampurna is

Sampurna is a **Protein Advisor for families and students in Bangladesh**. In four short questions it tells a household how much protein everyone needs, which cheap local foods give it, what a week of meals will cost, and what to buy. All of it is in Bangla first, in plain words.

It starts with three things, in this order:

| # | Priority | Where in the app |
|---|---|---|
| 1 | **A working Protein Advisor.** Who eats, the weekly budget and what to avoid, asked one question per screen. The answer shows each person's daily protein need, the cheapest complete-protein dish and whether the money is enough. | **প্রোটিন পরামর্শ** (`?section=advisor`) |
| 2 | **Affordable local food combinations with clear nutrition.** Familiar dishes (khichuri, dal-ruti, cholar dal-bhat …) with cost per serving, a full nutrition label, protein quality alone vs. together, the smallest add-on that makes each one complete, and the source of every number. | **সাশ্রয়ী জোড়া** (`?section=combos`) |
| 3 | **A simple weekly meal plan and shopping list.** A dish for every meal, with fish, egg and chicken as often as the budget allows or as often as you ask. The shopping list is that same menu added up. A money check, what each person gets, and a shopping list you can print, read aloud, share by QR code or adjust to your own shop's prices. | **সাপ্তাহিক মেনু**, **বাজারের তালিকা** |

### From a photo to the market

On **প্রশ্ন করুন** (`?section=ask`) you can paste a picture with Ctrl+V, drop it in or choose a file:

1. **Photo:** a vision model names the foods in the pantry, on the plate or on a menu. It only picks names from our food list; you correct them.
2. **Report:** the app adds up the nutrients and compares them with your own daily needs from **আমার পুষ্টি**. The model gives no figures.
3. **Market:** local foods that fill the biggest gaps go on your shopping list, foods you already have come off it, and dishes on a menu are ranked for you.

Medical reports are refused, and an unreadable photo gives an error, never a guess. Prices are checked Dhaka prices with a date, not a live feed.

Next comes testing with a small group of families, students and nutritionists. The app has the [pilot](docs/PILOT_PLAN.md) built in: sign-up, a weekly check-in and a one-tap "how easy was this?" score.

## 2. One engine, three doors

Sampurna has two capabilities: a consumer **Protein Advisor** and an **AI formulation platform** for food makers. They are not two separate products. They share one deterministic nutrition engine: protein needs, FAO DIAAS protein-quality scoring, local prices, and a linear-programming optimiser that finds the cheapest complete-protein mix. Families are the main door. Professionals reach the same engine through their own, more detailed tools.

```mermaid
flowchart LR
    subgraph Doors["Who it serves"]
        B2C["Families & students (B2C)<br/>Protein Advisor · food combos · weekly menu · shopping list"]
        B2B2C["Nutritionists & health workers (B2B2C)<br/>check, change and approve a client's chart"]
        B2B["Canteens & food makers (B2B)<br/>canteen menus & purchase orders · product formulation lab"]
    end
    ENGINE["One nutrition engine (no AI in any number)<br/>WHO/FAO protein needs · FAO 2013 DIAAS · USDA FDC nutrients<br/>Dhaka & TCB prices · SciPy HiGHS linear programming"]
    AI["AI layer<br/>explains in Bangla/English · answers questions · must call the engine's tools"]
    B2C --> ENGINE
    B2B2C --> ENGINE
    B2B --> ENGINE
    AI --> ENGINE
    B2C -.-> AI
```

* **Why families first:** this is where the problem is. Protein deficiency and the "rice trap" hit low-income households hardest, and it is where the impact is easiest to show (cost per complete-protein meal, budget fit).
* **How professionals connect:** a family sends its menu to a nutritionist with the nutritionist's code. The nutritionist sees which food fills which need, changes it, checks each recipe's protein quality and approves it. Only then does the client get the chart with its recipes. Canteens use the same planner for hundreds of people. Food makers use the same optimiser and scorer to design affordable plant-protein products, and those products can come back to families as cheaper combinations.

## 3. Designed for people, not for scientists

Nobody needs to know what DIAAS, amino acids or linear programming are to benefit. The interface borrows what already works for millions of Bangladeshis in apps like **bKash** and in the **NBR e-Return** wizard:

* **Home is a grid of big, labelled services** (bKash pattern): one tap for each task, with a summary card on top showing the family's protein need and weekly budget.
* **One question per screen, with progress** (e-Return pattern): "ধাপ ২ / ৪", large tap targets, sensible defaults, Back and Next.
* **Plain questions instead of jargon:** "Do you buy from TCB (truck or family card)?" instead of "price tier", and "100% = complete protein" instead of "DIAAS 1.00".
* **A receipt-style answer**, like a bKash confirmation: the key numbers, a clear "your budget is enough" or "a little short", and the next step.
* **A bottom navigation bar on phones**, Bangla digits and taka formatting throughout, read-aloud shopping list, offline support and add-to-home-screen.
* **Science on request:** every figure has a "How is this worked out?" link. The details sit behind a tap instead of on the first screen.

## 4. Science you can check

Trust comes from being open about each number. The **কীভাবে হিসাব করি / How we calculate** page shows:

1. **Protein needs:** WHO/FAO/UNU (2007) safe intakes, by group or by body weight.
2. **Food composition:** USDA FoodData Central and published food tables. Each food lists its exact source and is marked *verified* or *estimate*.
3. **Protein quality:** the FAO (2013) DIAAS method, graded the way FAO grades it: **≥ 100% excellent (complete)**, **75–99% good**.
4. **Prices:** Dhaka retail and the TCB daily list, with the date last checked. Users can enter their own shop's price and share it.
5. **The cheapest mix:** linear programming over every food the family can eat.
6. **What AI does and does not do:** AI explains and answers questions, but it has to call the same calculator. It never makes up prices, grams or scores, and the calculator still answers when AI is down.

A worked example from the live combinations page, for one serving with 20 g protein at Dhaka shop prices:

| Dish | Protein quality | Cost | Same protein from chicken |
|---|---|---|---|
| White rice alone | 62% (low) | — | — |
| Masoor dal alone | 61% (low) | — | — |
| **Khichuri** (rice 2 : dal 1) | **95% (good)** | **৳10.72** | ৳32.08 |
| Khichuri + 11 g soya chunks | **100% (complete)** | **৳9.63** | ৳32.08 |

## 5. Pilot and go-to-market

| Market | Opportunity | First step | In the app |
|---|---|---|---|
| **B2C** | Affordable nutrition for families (and students) | Pilot with **50–100 households** | Advisor, menu, shopping list, check-ins |
| **B2B** | Factory canteens and food manufacturers | Secure **1–2 institutional pilots** | Canteen planner, formulation lab, impact report |
| **B2B2C** | Nutritionists and healthcare partners | Engage **5–10 professional partners** | Nutritionist's desk; review of the science |

See [docs/PILOT_PLAN.md](docs/PILOT_PLAN.md) for the protocol, measures, success criteria and how to read sign-ups.

## 6. The problem

Bangladesh ranks near the bottom globally in quality animal-protein intake (about 4.5–5 kg of meat per person per year). That is because animal protein costs **৳32–৳73 per 20 g** (yield-adjusted chicken ৳32.08, eggs ৳39.68, beef ৳73.17). Families fall into the **"rice trap"**: rice and dal are each incomplete on their own (DIAAS 0.62 and 0.61). This chronic quality-protein and micronutrient gap is linked to about **24% childhood stunting** and **over 40% anaemia** among women and garment workers. Yet the right *combinations* of cheap local foods can give complete protein at a fraction of the cost.

## 7. Architecture

```mermaid
flowchart TD
    UI["React 19 + TypeScript + Tailwind PWA<br/>বাংলা-first · Home grid · Advisor wizard · Combos · Menu · Shopping list · Trust · Pilot<br/>Separate areas: Nutritionist · Canteen · Food maker"]
    API["FastAPI single-origin server (Azure Container Apps)"]

    subgraph Core["Deterministic nutrition engine"]
        DATA["18 foods + FAO 2013 / WHO 2007 patterns + Dhaka/TCB prices"]
        SCORE["Protein scorer (DIAAS + PDCAAS + iron/zinc/fibre)"]
        OPT["SciPy HiGHS LP + Pareto sweep"]
        COMBO["Local food combinations (/api/combos)"]
        ECON["Canteen & factory economics + impact report"]
    end

    subgraph Agents["AI layer (tool-calling, numbers from the engine)"]
        ADV["Protein Advisor agent (/api/advisor, Pydantic AI)"]
        RND["4-agent R&D copilot for food makers"]
        RAG["Graph RAG over 10 open-access papers"]
    end

    PILOT["Pilot & community store (SQLite)<br/>sign-ups · check-ins · dish feedback · price reports · shared plans · clients"]
    MCP["MCP servers: formulation · nutrition · prices · clients · knowledge"]

    UI <--> API
    API --> Core
    API --> Agents
    API --> PILOT
    Agents --> Core
    MCP --> Core
```

## 8. Repository structure

```text
sampurna-ai/
├── backend/
│   ├── core/            # Deterministic engine: data, DIAAS/PDCAAS scoring, LP optimiser, chemistry, economics, report
│   ├── agent/           # Protein Advisor agent (/api/advisor), 4-agent R&D copilot, LLM client, Graph RAG
│   ├── combos.py        # Affordable local food combinations with transparent nutrition (/api/combos)
│   ├── dishes.py        # Everyday dishes for the weekly plan, and the cost of a week (/api/dishes)
│   ├── community.py     # Pilot sign-ups & check-ins, feedback, price reports, shared plans, clients, SMS replies
│   ├── main.py          # FastAPI server (/api/* + SPA hosting)
│   ├── warehouse.py     # Parquet snapshots + DuckDB analytics
│   └── mcp_*.py         # MCP servers (formulation, nutrition, prices, clients, knowledge)
├── data/                # Foods, reference patterns, molecules, price metadata, 10 papers
├── docs/                # Product overview, pilot plan, demo walkthrough, impact report
├── frontend/src/
│   ├── components/home/      # Home grid, Advisor wizard, Food combos, How we calculate, Pilot, Ask
│   ├── components/consumer/  # Weekly planner, shopping list, food guide, household maths, weekMenu.ts (menu = list = cost)
│   ├── components/nutritionist/ # Nutritionist's desk, the chart they approve, the client's side of it
│   └── components/*.tsx      # Professional tools: formulation lab, economics, taste lab, AI copilot, food database
└── tests/               # Pytest suite (scoring, optimiser, API, MCP, community, combos & pilot)
```

### Main API endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/combos?price_tier=&avoid=` | Local dishes per 20 g protein: nutrition label, quality alone vs. together, add-on to complete, sources |
| `POST /api/dishes` | Everyday complete-protein dishes for a serving, plant, egg, fish and chicken, used by the weekly menu |
| `POST /api/scan` | Name the foods in a photo (names only, from a fixed list) |
| `POST /api/clients/workspace` · `/api/clients` | Private client lists for nutritionists, opened by an `X-Workspace-Key` header |
| `POST /api/reviews` · `GET /api/reviews/{token}` | Send a menu to a nutritionist by code; read the answer with a private link |
| `POST /api/optimize` | Cheapest complete-protein mix under allergies, budget and taste limits |
| `POST /api/advisor` | Ask the Protein Advisor (AI with tools; Bangla/English; calculator fallback without a key); takes an optional picture |
| `POST /api/pilot/signup` · `POST /api/pilot/checkin` · `GET /api/pilot/summary` | Pilot sign-up, weekly check-in, public counts |
| `GET /api/pilot/signups` | Sign-ups with contacts, pilot team only (`X-Admin-Token` = `$PILOT_ADMIN_TOKEN`) |
| `POST /api/plans` · `POST /api/feedback` · `POST /api/price-reports` | Shared plans, dish feedback, crowd prices |

## 9. Data sources and responsible AI

- **Protein needs:** WHO/FAO/UNU (2007) TRS 935.
- **Nutrition and amino acids:** USDA FoodData Central, FAO (2013) FNP 92 (DIAAS), WHO (2007) (PDCAAS).
- **Prices:** Dhaka retail and the TCB daily list (date shown in the app), plus user price reports.
- **Climate:** Poore & Nemecek (2018), *Science* (`10.1126/science.aaq0216`).
- **Safeguards:** every number comes from the deterministic engine. The AI must call tools and cannot invent figures. Estimates are labelled wherever they appear. There are no medical claims: everything is "general guidance, not medical advice", and conditions such as kidney disease say to confirm with a doctor. Allergens are labelled.

## 10. Quick start

```bash
# Backend + tests
uv sync
uv run pytest -v

# Frontend
cd frontend && npm install && npm run build && cd ..

# Run the app (works with or without AI keys)
uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000

# MCP servers
uv run python -m backend.mcp_server      # formulation tools
uv run python -m backend.mcp_nutrition   # meal-plan tools
uv run python -m backend.mcp_prices      # price tools
uv run python -m backend.mcp_clients     # nutritionist client tools
uv run python -m backend.mcp_knowledge   # knowledge graph + analytics tools

# Refresh prices from TCB's daily list (headless Chromium + Tesseract Bangla OCR)
uv run python scripts/scrape_tcb_prices.py --tessdata /path/to/tessdata   # add --apply to write them

# Docker
docker build -t sampurna-ai .
docker run -p 8000:8000 --env-file .env sampurna-ai
```

Every push to `main` runs the tests and deploys to Azure Container Apps (`.github/workflows/deploy.yml`).
