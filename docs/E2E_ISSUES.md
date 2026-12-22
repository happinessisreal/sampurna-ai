# End-to-end test: issues found and fixed

Test run on 22 December 2026 against a local copy of the app (no AI key, throwaway database), at phone and
desktop size. **Checked** says how the fix was confirmed: *test* = automated test, *app* = seen working in the
running app, *code* = changed and compiled only.

## Critical

| # | Issue | Fix | Checked |
|---|---|---|---|
| C1 | The whole server froze. SciPy's solver (HiGHS) ties a worker pool to the thread that calls it, and web threads come and go. The old code froze or crashed within seconds under load. | All solving runs on one permanent thread (`backend/core/optimizer.py`). | test; 2 stress runs of 2,084 calls |
| C2 | Kidney-disease plans used 97% of the daily protein limit and then invited more protein. The first card also showed the normal need (56 g) instead of the limit (42 g). | Rice, vegetables, eggs and fish count towards the limit, the plan aims for about 90%, the text says "limit", and a warning shows if it is passed. **A nutritionist should review this.** | app (39 of 42 g) |

## Major

| # | Issue | Fix | Checked |
|---|---|---|---|
| M1 | A 30-day budget was shown as "a week" | The real period is shown; editing answers converts to one week | app |
| M2 | Own price could not be cleared and retyped | New number box; an empty box returns to the listed price | app |
| M3 | Phone Back button left the app | One history entry per page | app |
| M4 | Chat (without AI) misread "পাঁচ জন" and could not compare prices or answer about a child | Number words, price comparison and child-age answers added | test |
| M5 | Phone shopping list hid price, cost and total | Price sits under the food, cost under the quantity | app |
| M6 | Pilot sign-up accepted unusable contacts | Needs a real mobile number or email, in the form and on the server | test, app |
| M7 | Body weight accepted 7, 5000 or -60 kg | Only 10-200 kg is used; other values turn red | app |
| M8 | "Plan covers 60%" was not always true | The real percentage is shown; smallest portion is now 5 g of protein, not 10 g | app |
| M9 | Food-maker AI ignored the budget but said "PASSED", and named ingredients not in the recipe | Drops suggested ingredients before the budget, flags a missed budget, and writes steps from the real recipe | test |

## Minor

| # | Issue | Fix | Checked |
|---|---|---|---|
| 1 | Reload lost Advisor answers | Kept for the browser tab | app |
| 2 | A child carried over into "Just me" | Resets to an adult | code |
| 3 | "1 people", "1 meals" | Correct singular | code |
| 4 | "0300" in money boxes | Leading zeros removed | app |
| 5 | Day cards mixed family cost with one person's protein | Labelled "for all" and "each" | app |
| 6 | "Except the ruti" in dishes without ruti | Only shown for ruti dishes | code |
| 7 | List rows differed from the total by ৳1 | Rows are rounded to add up | app |
| 8 | "Plan N days" ignored food at home | Food at home is left out of the cost | code |
| 9 | "With rice and vegetables" left out eggs and fish | Lists what is included | app |
| 10 | A shared link replaced your own plan | Your plan is kept, with a button to go back | app |
| 11 | Skipped foods were invisible in the Advisor | Shown, and can be brought back | app |
| 12 | Chat used technical food names | Everyday names | test run |
| 14 | "On the left" wording on phones | Removed | code |

## Still open

- **13. English names and digits on some Bangla professional pages.** Fixed for the food names on the taste page; the AI
  assistant and the impact report still need it.

## Not tested

Live AI answers, offline use, printing, read-aloud, photo upload, QR scanning, developer tools, dish feedback,
price reporting and canteen head-counts.
