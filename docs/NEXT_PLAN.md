# Next: personal nutrition tracker and the Sampurna shop

Status: **the first version of the tracker is built** (section 2). The shop is still a proposal. The pilot comes first; both parts can be tested inside it.

## 1. The idea

Today the app plans a week for a household and then stops. Two additions make people come back and give Sampurna an income:

1. **Track:** each person logs what they ate and sees what they got and what is missing, for more than protein.
2. **Buy:** Sampurna itself sells the foods that fill the gap, as a pack made from that person's own plan.

The loop: *plan → buy the pack → cook → log → see the gap → next week's plan and pack.*

## 2. Personal nutrition tracker

### What a person sees

- **My profile:** age, sex, height, weight, activity, pregnant or breastfeeding, allergies. Everything except age group is optional; fewer answers give a rougher estimate, and the app says so.
- **My needs:** daily energy, protein, carbohydrate, fat, fibre, iron and zinc, then calcium, vitamin A, folate and vitamin C.
- **Log a meal in two taps:** the dish from today's plan, or a common dish, measured in plates, bowls, cups and pieces. No weighing.
- **Today and this week:** one bar per nutrient, and one plain sentence such as "Iron is low this week. A bowl of lal shak or dal helps."
- **Family:** one phone can hold several people.

### Built so far

*My nutrition* (`frontend/src/components/track/`): up to 8 people on one phone, 51 foods and 23 dishes in household measures, a day view, a 7-day view and food suggestions. It covers energy, protein, carbohydrate, fat, fibre, iron, zinc, calcium, vitamin A, folate and vitamin C. Everything runs and stays on the phone. It should work offline too, but that has not been tested on a real phone.

- **Needs:** FAO/WHO (2001) vitamins and minerals, zinc at moderate and iron at 10% bioavailability; FAO/WHO/UNU (2004) energy; WHO (2023) fibre; protein as in the Protein Advisor.
- **Our own choices, for the nutritionist to check:** iron for girls rises at age 12; the activity factors are the middle of each published range; breastfeeding uses the first-six-months figures; serving sizes and home recipes; vitamin A in foods is counted as RAE against needs in RE, which slightly underestimates plant foods.
- **Safety:** no targets or suggestions with kidney disease; no iron target in pregnancy (tablets are advised instead); no weight-loss goals; starts at age 2.
- **Not built yet:** reminders, backup to another phone, suggestions ranked by price (we have no shop prices for most vegetables), logging straight from the weekly menu, small fish such as mola, and local values from the Bangladesh food table.

### What has to be built

| Step | Work | Why |
|---|---|---|
| T1 | Needs calculator per person, from published FAO/WHO reference values | Today there are only five age groups and four extra nutrients, using rounded values |
| T2 | More foods: 14 plant and 4 animal foods today, about 60–80 needed (vegetables, fruit, milk, oil, small fish, snacks) | People cannot log real meals with 18 foods |
| T3 | Add calcium, vitamin A, folate and vitamin C to every food | The data has none of these yet |
| T4 | About 40 common dishes with household measures | Makes logging quick |
| T5 | Log, daily and weekly view, reminders | The habit |
| T6 | Suggest the cheapest food that closes the biggest gap | Uses the optimiser that already exists |

- **Food data:** the *Food Composition Table for Bangladesh* (INFS, University of Dhaka, 2013) is the natural source. Reuse terms were not found, so ask INFS for permission before copying it in. USDA data can cover the gap until then.
- **Privacy:** the log stays on the phone by default. Backing it up is a choice, opened with a private key like the nutritionist client lists.
- **Limits:** it estimates, it does not diagnose. No calorie-restriction goals, no weight-loss targets for under-18s or pregnant women, and health conditions point to a professional. A nutritionist reviews the needs table before launch.

## 3. The Sampurna shop

Sampurna is the seller: people order from us, pay us, and we pack and hand over.

### What to sell, in order

| # | Product | Why | Watch out for |
|---|---|---|---|
| 1 | **Weekly protein pack:** the exact dal, soya and chola for this week's plan, with a recipe card | Comes straight from the shopping list; dry, keeps well, no cold chain | Low price per pack, so delivery must be shared |
| 2 | **Khichuri mix:** rice, dal and soya already in the right ratio | One simple product, easy to explain and repeat | Needs packaging, a label and shelf-life testing |
| 3 | **Family month pack** | Larger order, fewer deliveries | Needs more cash for stock |
| 4 | **Canteen supply** with menus | Few customers, large orders | Longer sales cycle, credit terms |
| Later | Paid plan for nutritionists; own soya keema mix from the formulation lab | Uses the professional tools | Only after people are using them |

Avoid at first: fresh food, supplements and anything sold as a treatment.

**The money problem to solve first.** For two adults and two children, the protein foods for a week cost only about ৳200 of a ৳720 basket. A home delivery fee would eat the margin. So start where many buyers are in one place: student halls, messes and garment-worker housing, with one drop a week at a pickup point.

### First version, deliberately small

1. An "Order this pack" button on the shopping list, with quantity, pickup point and phone number.
2. The team confirms by phone. Payment is cash or bKash at pickup, so nothing is charged in the app.
3. A private order page for the team: new, confirmed, packed, collected; a packing list; stock in and out.
4. Buy stock after the weekly order deadline, so little money is tied up.

Online payment, home delivery and subscriptions come only once people order again.

### Rules that protect trust

- The advice is calculated before the shop is considered. A product never changes a recommendation.
- Every pack shows the market price of the same foods, and "buy it yourself" stays as easy as before.
- Allergens and packing date are on every pack.

### Check before the first sale

- **Business:** trade licence and DBID registration for online sellers. Confirm what applies to a student-run pilot.
- **Food safety:** Bangladesh Food Safety Authority registration and label rules for repacked food. The 2017 labelling rules were due to be replaced by a 2026 draft, so ask BFSA which applies.
- **Advance payment:** commerce rules limit advances and set refund deadlines. Paying at pickup avoids this at the start.
- **Payment fees:** published figures were about 1–1.5%, from an indirect source. Ask bKash or SSLCommerz for a quote.

## 4. Other features worth adding

| Feature | Value | Effort |
|---|---|---|
| Weekly reminder with the new menu and list | Brings people back | Small |
| "What I have at home" gives dishes from the pantry | Useful daily, saves money | Small |
| Child growth check using WHO charts, with referral advice | Strong social impact | Medium; needs nutritionist sign-off |
| Hall or mess group plan with shared cost | Fits students and pack orders | Medium |
| WhatsApp or SMS ordering | Reaches people without the app | Medium |
| Photo meal logging | Attractive | Large; portion estimates are unreliable, so leave for later |

## 5. Order of work

| Phase | Build | Move on when |
|---|---|---|
| 0 | Deploy the current fixes and set up pilot storage | Health check shows both pilot flags true |
| 1 | T1–T3 and T5 with about 40 foods | 20 pilot users log on 3 or more days in a week |
| 2 | Order button, team order page, one pickup point | 30 packs sold and at least 40% of buyers order again |
| 3 | T4, T6, more pickup points, khichuri mix | Each pack makes money after packing and transport |
| 4 | Online payment, canteens, nutritionist plan | — |

The numbers in the last column are proposals for the team to agree on.

## 6. Decisions for the team

1. Who buys first: students in halls (recommended) or families?
2. Who holds stock and handles food safety and cash?
3. Track on the phone only (recommended to start) or with accounts?
