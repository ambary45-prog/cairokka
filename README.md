# Cairokka – coffee shop stock, consumption and purchasing

Arabic (right-to-left) web app. The website is in `docs/`; the optional shared database is a Google Apps Script in `src/`.

## Three users

| User | Can do |
|---|---|
| المدير (manager) | everything |
| المسؤول الإداري (admin) | add recipes, purchase invoices and raw material prices; import those from Excel; see selling-price suggestions. No sales or profit reports |
| موظف الجرد (staff) | enter the stocktake for today or yesterday; sees material names and units only |

Each has its own password. If you set up before the admin login existed, the manager adds its password in الإعدادات (shared mode: the ☕ كايروكا menu). Passwords need 8 characters or more. Ten wrong attempts block that login for 15 minutes.

## Fixed passwords for the website

Without this, each browser asks you to create its own passwords. Run `python set_passwords.py` and type the three passwords: it writes salted hashes to `docs/config.js` and publishes them. Every browser then asks only to sign in, and nobody can change the passwords from the app. Run it again to change them, or name one user to set only that one, for example `python set_passwords.py cashier`.

The hashes are public in the repository, so use long passwords that you use nowhere else: a short one can be guessed offline. In "this browser only" mode this remains a screen lock, not protection against someone skilled with the browser's developer tools.

## Cashier and tables

The **cashier** sees a numbered table map: open a table, add items from the price list, print the cheque, split it by items or equally, move or merge tables, and take cash or card. The **manager** alone closes the shift and the cash drawer (expected against counted cash, the amount handed to the safe, a printed report). The **manager** and **admin** add, rename and remove tables (names are handy for regular customers). Printing is laid out for 80 mm paper: a barista ticket (new items only, no prices) and the customer receipt.

Paid cheques are added to sales automatically, so do not also import the till report for the same days: the import replaces those dates. Items removed from an order are logged for the manager. Cheque details are kept for 60 days; their totals stay in sales.

In "this browser only" mode, tables, orders and cheques live on the cashier's device alone. Connect the shared Google Sheet to see them from other devices.

## Two ways to run it

| | This browser only | Shared |
|---|---|---|
| Google account | none | owner only; staff need none |
| Where data lives | in one browser on one device | in the owner's Google Sheet |
| Staff on their own phones | no | yes |
| Passwords | a screen lock only: someone with access to the device can read or erase the data | checked on Google's server |
| Daily email report | no | yes |

## Publish the website on GitHub Pages

1. Push this folder to a GitHub repository (public, unless your plan allows Pages for private ones).
2. In the repository: **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/docs`.
3. After a minute the site is at `https://<user>.github.io/<repository>/`.

With `docs/config.js` left empty it runs in "this browser only" mode. The first visit asks you to create the three passwords. Download a backup from الإعدادات regularly: clearing the browser's data erases everything, including when a password is forgotten.

## Set up shared mode

1. Create a Google Sheet, then **Extensions → Apps Script**.
2. In **Project Settings**, show the `appsscript.json` manifest.
3. Create script files `Auth`, `Code`, `Demo`, `Logic`, `Pos` with the contents of `src/`, and replace `appsscript.json`.
4. Select `setup`, press **Run**, approve the permissions.
5. Reload the Sheet. From the **☕ كايروكا** menu, set the manager, admin and staff passwords.
6. **Deploy → New deployment → Web app**. Execute as: *Me*. Who has access: *Anyone*.
7. Put the web app URL (ends with `/exec`) in `docs/config.js`, then commit and push.

"Anyone" means the address is reachable without a Google account; every data request still needs a password. The address is visible in a public repository, so use long passwords. Each shop needs its own copy of the repository and its own Sheet.

After changing script code: **Deploy → Manage deployments → Edit → New version**.

## Selling-price suggestions

For each item with a recipe, the app compares today's material cost with the selling price. If cost is more than the target share of the price (default 30%, plus 2 points tolerance), it suggests `cost ÷ target`, rounded up to the next 5. The manager changes both numbers in الإعدادات. Suggestions appear inside the app; no price changes by itself and no rent or salaries are counted.

## First data entry, in this order

| Step | Screen (import type) | Columns |
|---|---|---|
| 1 | الخامات | name, usage unit, purchase unit, conversion factor, price per purchase unit, lead days, safety days, allowed waste %, supplier |
| 2 | الوصفات | item, material, quantity in usage unit |
| 3 | الأصناف | item, category, selling price |
| 4 | الجرد | date, material, quantity in usage unit |
| 5 | المبيعات | date, item, quantity, amount |
| 6 | المشتريات | date, material, quantity in purchase units, total, supplier |

Each import screen has a template download and matches your own column names.

The till's **Product Sales** report (.xls) is also recognised on the sales import screen, with its categories and average prices. It holds one total per item for the whole period: export one day at a time for accurate daily figures. A longer period can be imported, spread evenly over its days. Lines with no product name are skipped.

The manager and admin add items and selling prices on the **price list** screen (قائمة الأسعار).

The website starts every browser with the price list in `web/price_list.js`. It only adds missing items and never overwrites a price you entered. A change made on screen stays in that browser; to change what new browsers start with, edit that file and run `python build.py`.

## How the figures are calculated

- **Theoretical consumption** = quantity sold × recipe.
- **Stock now** = last stocktake + purchases after it − theoretical consumption after it. A stocktake counts as end of day.
- **Actual consumption** = previous stocktake + purchases − next stocktake.
- **Waste %** = (actual − theoretical) ÷ theoretical. Needs two stocktakes.
- **Gross profit** = sales − material cost. Rent and salaries are not included.
- **Reorder alert** when stock ≤ expected daily use × (lead days + safety days).
- **Item classes** = menu engineering: popularity against profit per unit.
- **Price changes** apply from their date.

The sample data's waste percentages are starting assumptions, not an industry standard.

## Developing

After editing `src/` or `web/`, run `python build.py` to rebuild `docs/index.html`. Never commit real shop data to a public repository.
