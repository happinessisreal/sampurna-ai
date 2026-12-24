# Sampurna AI — Product Overview

## 1. Identity
- **Name:** Sampurna AI (*সম্পূর্ণা AI*, "complete").
- **Promise:** *Making complete, affordable nutrition accessible through science and AI.*
- **Primary product:** a Bangla-first **Protein Advisor** for families and students in Bangladesh. It answers: *How much protein does my family need? What is the cheapest way to get it from local food? What do I buy this week?*
- **Same engine, professional tools:** nutritionists (check and approve a client's chart), canteens and schools (menus for hundreds), and food makers (an AI formulation lab for affordable plant-protein products).

## 2. Problem
Quality protein is expensive: 20 g of protein costs ৳32 from chicken, ৳40 from eggs and ৳73 from beef. Families fill up on rice and dal, and each of those is incomplete on its own. The result is widespread stunting and anaemia. The fix is not only "eat more meat": the right *combinations* of cheap local foods (rice + dal, atta + chola, a handful of soya) give good-to-complete protein for about ৳7–15 per serving. People simply do not know which ones, in what amounts, or what it will cost.

## 3. Users and value

| User | Need | What Sampurna gives them |
|---|---|---|
| Family (main user) | Feed everyone well on a fixed budget | Protein need per person, the cheapest complete-protein dishes, a weekly menu, a money check and a shopping list |
| Student / living alone | Eat well on ৳300–700 a week, often in a mess | The same Advisor with a "just me" path and small-budget amounts |
| Nutritionist | Fast, accurate plans for clients, adjusted for weight and conditions | A desk where the client's chart arrives ready to check: which food fills which need, change it, approve it. Recipes reach the client after approval |
| Canteen / school | Cheaper menus at scale, proof of impact for donors | Head-count planner, purchase order, cost per person, impact vs. chicken |
| Food maker | Affordable, complete, tasty plant-protein products | Formulation lab: LP/Pareto recipe design, taste chemistry, scale-up economics, AI R&D copilot |

## 4. The three first features
1. **Protein Advisor.** Four questions, one per screen: who eats, budget and meals, TCB or shop prices, allergies and how often to eat fish, egg and chicken. The answer is receipt-style: daily need, the week the money buys, the cheapest complete-protein dish, then next steps.
2. **Affordable food combinations with transparent nutrition.** Eight familiar dishes per 20 g protein, each showing cost, FAO protein quality (alone vs. together), the smallest add-on to make it complete, a full nutrition label, the source of each number, and the chicken price for comparison.
3. **Weekly meal plan and shopping list.** A dish for every meal within budget, any of which can be changed, what each person gets, how to cook it, and a shopping list you can print, read aloud, share or adjust to local prices.

**Vision-to-Market loop.** Paste a photo of your pantry, plate or a menu on the Ask page. AI names the foods, the app's own food table turns them into a report against your needs, and the missing foods go on the shopping list.

## 5. Experience principles
The design follows apps that already work for millions of Bangladeshis: the bKash home grid and confirmation screens, and the NBR e-Return step-by-step wizard.
- Bangla first, plain words, no science on the first screen.
- One task per tile; one question per screen with progress; big tap targets.
- Receipt-style answers with a clear next step.
- Science on request: every figure links to *How we calculate*.
- Works on cheap phones and poor connections: PWA, offline answers, read-aloud lists.

## 6. Trust
- Every number comes from a deterministic engine: WHO/FAO needs, FAO 2013 DIAAS, USDA FDC nutrients, Dhaka/TCB prices and linear programming. The same inputs always give the same answer.
- AI only explains and answers questions, using the engine's tools. It cannot invent numbers, and the app still works without it.
- Each food is marked *verified* or *estimate*. Price dates are shown, and users can enter and share local prices.
- General guidance, not medical advice. Nutritionist review is part of the pilot.

## 7. Business model (to validate in the pilot)
- **B2C:** free for households. Reach grows through shareable plans, QR codes and SMS.
- **B2B2C:** nutritionists and health partners use client tools. A partner tier can come after the pilot.
- **B2B:** canteen menu and procurement planning as a service; formulation-lab subscriptions and product co-development with food makers.

## 8. Roadmap
1. **Now:** pilot with 50–100 households, 5–10 nutritionists and 1–2 canteens (see [PILOT_PLAN.md](PILOT_PLAN.md)).
2. **Next:** fix what the pilot finds. Move more foods to *verified* using the INFS Bangladesh food table. Add regional prices and SMS/WhatsApp.
3. **Later:** partner products from food makers appear as "combos" families can buy; canteen pilots become paid contracts.
