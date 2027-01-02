# Code map

Where everything is, and how to change or add something. Written on 15 December 2026, when the page was split from one
3,582-line file into sections. Keep it up to date when a file is added or moved.

## The short version

- The app is **one web page**. Its sources are in `app/src/`, split by section: `js/timesheets/`, `js/money/`, `js/site/` and so on.
- `python3 build.py` joins the sections into the two pages that are used:
  `app/index.html` (the beta with sample data) and `pb_public/index.html` (what the server serves).
- The **server** is PocketBase with a few hook files in `pb_hooks/`. Every read and write goes through them, and they decide
  who may see and change what.
- Never edit `app/index.html` or `pb_public/index.html` by hand. Edit the sources, run the build, commit both.
  CI (`python3 build.py --check`) refuses a push where the saved pages are not what the sources build.

## Folders

| Folder | What it is |
|---|---|
| `app/src/page.html` | The frame of the page: head, fonts, and the places where styles, sample data and code are put. |
| `app/src/css/` | Styles, 32 files. They are joined in the order of their numbers. |
| `app/src/js/` | The code, 81 files in 16 folders. They are joined in the order of `app/src/load-order.txt`. |
| `app/src/load-order.txt` | The order of the code files. |
| `app/seed.js` | Sample data (fictional). The build copies it to `pb_hooks/seed.js` for "Load sample data" on the server. |
| `app/i18n/lt.json` | Lithuanian texts, one per line: English text on the left, Lithuanian on the right. |
| `app/index.html` | Built. The beta: the whole app in one file. The CI tests run on it. |
| `web/` | What only the server page needs: `shim.js` (connects the page to the server), `shim.css`, service worker, manifest, icons. |
| `pb_public/` | Built. What the server serves. The Docker image copies this folder. |
| `pb_hooks/` | Server code (see "The server" below). |
| `pb_migrations/` | Database set-up steps, run once each, in the order of their numbers. |
| `tests/` | `payroll.cjs`: payroll reference cases and a smoke test of the main pages (run by CI). |
| `tools/` | `same-program.cjs`: proves that a tidy-up changed nothing (see "Moving code without changing it"). |
| `deploy/`, `Caddyfile`, `Dockerfile`, `docker-compose.yml`, `install.sh`, `update.sh` | Running it on a server (see `README.md`). |

## How the page works

Five ideas carry the whole page. All five are in `app/src/js/core/` and `app/src/js/ui/`.

1. **Data.** Everything is kept in memory in `D` (`D.workers`, `D.hours`, `D.payslips` ...). The list of collections is `COLS`
   in `core/data-and-helpers.js`. `by('workers', id)` finds one record.
2. **Pages.** `PAGES` in `core/session-pages-permissions.js` lists every page: its key, its name, and which roles may open it.
   Each page is a function `P.key` that returns the page as HTML text, for example `P.hours` in `timesheets/page.js`.
   `render()` in `core/render.js` draws the open page again after every change.
3. **Actions.** A button says what it does with `data-a`: `<button data-a="approveWeek" data-id="...">`. One click listener
   (`core/action-clicks.js`) looks the name up in the action table `A` and runs it. `core/actions.js` holds the actions used
   everywhere; every section adds its own at the end of its own file, in a block that starts with `Object.assign(A, {`.
   To find what a button does, search for its `data-a` name followed by a colon, for example `approveWeek:`.
4. **Forms and saving.** `form(title, fields, values, save)` in `ui/modal-and-forms.js` opens a dialog with fields. Saving goes
   through `put(collection, record)` in `core/saving.js`. If the server refuses, `put` puts the old record back, shows a red
   message and reopens the form with what was typed. Deleting goes through `del`.
5. **Permissions.** `perm('hours.approve')` asks whether the signed-in role may do something. The page only hides what a role
   may not use; the real check is on the server (`pb_hooks/gtg_lib.js`).

Text is written in English in the code. `ui/language.js` translates the page as it is drawn, using `app/i18n/lt.json`.

## The code, section by section

### `core/`

The engine: data, who is signed in, pages and permissions, saving, drawing the page, the action table.

| File | What is in it |
|---|---|
| `action-clicks.js` | The one click listener that runs the action named on the clicked button. |
| `actions.js` | The action table (A). A button with data-a="name" runs A.name. This file holds the actions used everywhere (go to a page, close a dialog, delete, copy); every section adds its own actions at the end of its own file. |
| `boot.js` | Start-up: first draw, then connect to the saved data. |
| `data-and-helpers.js` | The collections the app keeps, the in-memory copy of the data (D), and small helpers used everywhere: dates, numbers, money, names. |
| `companies.js` | Companies in different countries: which records belong to which company, the company switch, VAT rates by country. Same rules on the server: `coSees` in `pb_hooks/gtg_lib.js`. |
| `lookups.js` | Small look-ups on the data: where a worker stays, which car, next flight, invoice and document status, the rate for a worker on a project. |
| `project-types-and-visibility.js` | Project types (recruitment or subcontracting) and what a client user may see. |
| `render.js` | Drawing the page: render() rebuilds the open page after every change. |
| `saving.js` | Saving and deleting records (put, putMany, del) with roll-back when the server refuses, and the toast messages. |
| `session-pages-permissions.js` | Who is signed in (S), the filters of the open page (F), the list of pages with who may open them, the permission list and the menu. |
| `test-hooks.js` | What the page shows to automated tests (window.__gtg). Nothing here is used by people. |

### `ui/`

Building blocks every page uses: labels, icons, language, dialogs, forms, phone navigation.

| File | What is in it |
|---|---|
| `labels-and-icons.js` | Status pills, icons, avatars and the page header picture. |
| `language.js` | Per-user language. English is written in the code; other languages translate the page as it is drawn, from app/i18n/. |
| `modal-and-forms.js` | The dialog layer, the month list, and form(): the one form builder most pages use. |
| `page-building-blocks.js` | Pieces every page is built from: page head, KPI tile, table, select options, worker link. Company details. |
| `phone-navigation.js` | Phone layout: top bar, bottom tabs and the More sheet. |
| `phone-app.js` | GTG on the phone: the "Phone app & reminders" panel (install steps, reminders on/off, test), the card on the worker's home page, the number on the app icon. Talks to `window.GTG_PUSH` from `web/shim.js`. |
| `record-forms.js` | The field lists of the simple records (worker, project, client, car, house, stay, flight, document, cost) and their editor. |

### `signin/`

The sign-in page.

| File | What is in it |
|---|---|
| `background.js` | The animated data hall behind the sign-in page. |
| `brand-and-demo-accounts.js` | Logo and branding, and the demo accounts of the beta. |
| `login.js` | The sign-in form and the demo account list. |
| `mimic.js` | The electrical mimic on the sign-in page (an illustration with made-up values). |

### `dashboard/`

Dashboards and overviews.

| File | What is in it |
|---|---|
| `cash-plan.js` | Cash in and out over the next 30 days. |
| `dashboard.js` | The page registry (P) and the office dashboard with its first-steps card. |
| `live-mimic.js` | The live operations mimic on the dashboard (real data). |
| `overviews.js` | Finance overview, the client overview and the worker's own overview. |

### `timesheets/`

Timesheets: weekly for subcontractors, monthly for employees.

| File | What is in it |
|---|---|
| `month-form.js` | The monthly timesheet form (employees) and its saving. |
| `page.js` | The Timesheets page and the view of one timesheet. |
| `week-form.js` | The weekly timesheet form and its saving. |
| `weeks-and-months.js` | How timesheets are grouped: weeks for subcontractors, months for employees, their status and the small calendar strips. |

### `people/`

Workers, their profile, pay types, leave, contracts and Sodra notices.

| File | What is in it |
|---|---|
| `contracts-and-sodra.js` | Work contracts, terminations and the Sodra notices (1-SD, 2-SD). |
| `contracts-esign-and-page.js` | E-signatures (drawn, or Smart-ID / Mobile-ID through Dokobit), the contract forms and the Contracts & Sodra page. |
| `leave.js` | Rotations and holidays: requests, approval, the timeline and the flights that go with them. |
| `pay-types-and-worker-form.js` | Pay types (hour, day, month), and the worker form: fields per worker type and parts that start folded. |
| `worker-profile.js` | The profile of one worker: everything about them in one view. |
| `recruitment.js` | Recruitment: people who applied through the public form (`web/apply.html`, served at /apply/; server `pb_hooks/gtg_recruit.js`) or were added by hand; accept opens the worker form filled in and moves their files to the worker's documents. Registrations (`web/register.html`, /register/#code) wait here until the office picks the worker type and approves. Both public pages share `web/public-form.css` and `web/public-form.js`. |
| `workers-page.js` | The Workers page and the client users block. |

### `projects/`

Projects and clients, quotes, client sign-off of variations.

| File | What is in it |
|---|---|
| `projects-page.js` | The Projects and clients page. |
| `quotes.js` | Quotes and tenders: priced section by section; a won quote becomes a project with its budget. |
| `variation-signoff.js` | Variations: the client's sign-off. |

### `site/`

On site: site rules, tools, diary, clock, tasks, problems, snags, handover.

| File | What is in it |
|---|---|
| `clock.js` | Clock in and out: the worker's clock card, the site pin on the map (clock in only inside the area), the Clock in / out page (on site now, live; weekly report, CSV, print, fixing a shift) and turning a clocked week into one timesheet. Clocking out does not send a day. |
| `diary.js` | Site diary. |
| `site-rules.js` | Site rules: what each worker needs before going to a site. |
| `snags-and-handover.js` | Snag list, handover pack and retention release. |
| `tasks-and-problems.js` | Crew tasks (jobs) with the circuit picker, and problems reported from site. |
| `tools.js` | Tools register. |

### `progress/`

Progress of subcontracting projects: circuits, stages, the worker's My work page.

| File | What is in it |
|---|---|
| `circuit-forms-and-grid.js` | Adding and editing circuits (one by one or pasted), stages, the circuit grid and list. |
| `circuits-and-progress.js` | Subcontracting progress: circuits, panels, stages, how far a project is, and the pieces the progress views share. |
| `my-work.js` | The worker's My work page: only their own assigned tasks. |
| `page-and-documents.js` | The Project progress page and project documents. |
| `report-export.js` | Export report of one site: printable page (Print or PDF) and an Excel file (own small .xlsx writer, no library). Clients get it without crew, tasks and problems. |

### `budgets/`

Project budgets: costs, sections, variations, purchase orders, claims.

| File | What is in it |
|---|---|
| `page.js` | The Project budgets page and the detail of one project. |
| `project-costs.js` | What a project earns and costs per month (projMonth), where a person's cost lands (wShare), plans and cost bars. |
| `section-editor.js` | The editor for a project's sections. |
| `sections.js` | Sections of a subcontracting project: done, earned, spent. |
| `variations-orders-claims.js` | Variations, purchase orders, claims and retention inside a project budget. |

### `logistics/`

Cars, housing, flights, workwear.

| File | What is in it |
|---|---|
| `cars-and-housing.js` | The Logistics page: cars and housing. |
| `flights-page.js` | The Flights page. |
| `buy-flights.js` | Find and buy flights: search many airlines, cheapest first, and buy for a worker (server `pb_hooks/gtg_fly.js`, booking service Duffel; the test copy shows made-up flights until a test key is set). |
| `crew-planner.js` | Crew planner (Logistics): workers down the side, 12 weeks across, planned stints on site (`plans`: workerId, projectId, from, to, note) as bars per project, time off and flights beside them. `plNeeds` lists what a stint still needs (flight out and back, a bed every night, a car) and what is wrong (double booking, overlapping time off, documents that run out, project ending first). Office only: the server sends plans to no worker or client. |
| `workwear.js` | Workwear: sizes per worker (`wsizes`, id `sz-<workerId>`), hand-outs and worker requests (`workwear`), sizes to order. Workers see it as My workwear: they set their own sizes, ask for items and cancel an unanswered request; the server rules are in `canWrite` in `pb_hooks/gtg_lib.js`. |

### `documents/`

Documents: templates, requests, files, signing on screen.

| File | What is in it |
|---|---|
| `files-and-signing.js` | Uploading files (photos are shrunk first), the upload box, signing on screen, and the request forms. |
| `page.js` | The Documents page. |
| `templates-and-requests.js` | Document templates (car and housing rules), sending a document request, and saving a flight with its ticket. |

### `money/`

Client invoices, payslips, supplier bills, rates, bank.

| File | What is in it |
|---|---|
| `bank-open-banking-and-page.js` | The automatic Luminor feed (Enable Banking, server only) and the Bank page. |
| `bank-statement-import.js` | Bank statement import (Luminor camt.053 XML or CSV) and matching payments to invoices, payslips, bills, flights and rent. |
| `invoices-calculation-and-document.js` | Client invoices: kinds, totals, numbering, progress claims, lines from hours, and the printed invoice. |
| `invoices-editor.js` | The invoice editor. |
| `invoices-email.js` | Emailing an invoice or a payslip. |
| `invoices-page.js` | The Client invoices page. |
| `payment-reminders.js` | Automatic payment reminders to clients: on/off, who is next, what was sent. The server plans and emails them (`pb_hooks/gtg_chase.js`: days 3, 10, 20, weekdays 08:00 Vilnius, one email per client) with the invoice PDFs the page hands over (`_paper`). Off until turned on; `noChase` on a client stops it. |
| `payslips-editor-and-document.js` | The payslip editor, self-billing invoice numbers, and the printed payslip and self-employed invoice. |
| `payslips-page.js` | The Payslips page. |
| `advances.js` | Money advances: a worker asks (My advances), someone approves, it is marked paid, and it comes off the next payslip (`deds` with `advId`). Rules: `advRefusal` in `pb_hooks/gtg_lib.js`; messages: `pb_hooks/gtg_advance.js`. |
| `rates-page.js` | The Rates page. |
| `currencies.js` | Invoices and bills in another currency: the list, the official rate of a day, the bill form's currency fields. Books stay in euros (`invCalc` = euros, `invCalcN` = as printed). |
| `payment-certificates.js` | A client's payment certificate becomes a draft invoice (Client invoices → Invoice from certificate). |
| `supplier-bills-page.js` | The Supplier bills page. |
| `supplier-bills-reading-and-sorting.js` | Files read automatically (Claude API on the server): forms that fill themselves in, and the Bills to sort list. |

### `payroll/`

Pay rules: tax profiles and pay(), Finland, Austria, the payroll self-test.

| File | What is in it |
|---|---|
| `austria.js` | Austria: KV minimum wage, ZKO3 data, German pay papers (LSD-BG), BUAK. |
| `country-rates.js` | Starting payroll figures of 26 countries (`RATES_BY`): tax bands, tax-free amounts, contributions, where they come from and what is not counted (`gap`). Yearly job: check them and change `y`. |
| `country-payroll.js` | Basic payroll for every other country: the Country payroll page and editor, `cpCalc()` (tax and contributions of a month) and `cpPay()`, which `pay()` calls for tax profile `std`. A company's own figures are in settings `payroll` and win over the starting ones. Each payslip keeps the figures it was made with. |
| `finland-worker-list.js` | Finland: the monthly worker list for the main contractor. |
| `payslip-self-test.js` | Payroll self-test: reference cases checked against the accountant's register, and checks on each month's payslips. |
| `tax-rules-and-pay.js` | Tax profiles (A1, LT, FIN, self-employed), Lithuanian working days and holidays, leave and sick pay, tax residency, and pay(): the one place that works out a payslip. |

### `accounting/`

Month-end, GPM and Sodra reports, general ledger, VAT, assets, year-end.

| File | What is in it |
|---|---|
| `cash-book-and-expenses.js` | Cash book (KPO/KIO slips, running balance, printable slips, CSV) and expense reports (avansinės apyskaitos: receipts a worker paid, owed on 4486 until paid back in cash or by bank). Both are `journal` records with `kind` 'cash' or 'exp' and their postings in `lines`. |
| `debts-and-account-card.js` | Debts tab of Accounts (who owes us and whom we owe on a date, by age, checked against 2410/4430/4431), the debt reconciliation act (LT/EN), and the account card (opening and running balance, CSV). |
| `exports-vat-month-close.js` | CSV exports (payroll, sales, purchases), VAT of a month, and closing a month. |
| `general-ledger.js` | General ledger: Lithuanian chart of accounts and postings built from invoices, payslips, bills, flights and the bank. |
| `gpm-sodra.js` | Lithuanian payroll taxes: the monthly GPM and Sodra figures, cards and files. |
| `month-end-page.js` | The Month-end page, payment reminders, and saving a supplier bill. |
| `vat-assets-year-end.js` | VAT (i.SAF file), fixed assets, the year-end statements, the profit tax estimate (rates by year in `PTR`) and the FR0600 box figures (`fr0600`). Credit notes go to i.SAF as type KS with a reference to the invoice. |

### `admin/`

Logins, email settings, permissions and brand, personal data (GDPR).

| File | What is in it |
|---|---|
| `email-settings.js` | Email settings (server only, super admin). |
| `logins.js` | Logins (server only): list, add, edit, invite, reset someone's two-step sign-in; the Security window (change password, two-step sign-in: new backup codes, move to a new phone, turn on/off where optional). |
| `companies-page.js` | The Companies page: add, edit and delete a company. |
| `permissions-page.js` | The Permissions page. |
| `personal-data.js` | Personal data (GDPR): the audit log, the privacy notice, data requests, export and erase, and their pages. |

## Styles

Files are joined in number order, and a later file may adjust an earlier one, so the order matters. Put a new rule in the
file of its page; if it must win over an earlier rule, put it in a later file.

| File | What is in it |
|---|---|
| `01-colours-and-basics.css` | Colours for light and dark, text sizes, inputs and buttons. |
| `02-layout-and-menu.css` | The page frame: side menu, top bar, page head, the dark banner on top of a page. |
| `03-cards-tables-lists.css` | Cards, grids, KPI tiles, tables, status pills, lists, chips, progress tracks. |
| `04-dialogs-and-messages.css` | Dialogs, the side drawer, toasts (the short messages at the bottom). |
| `05-sign-in-first-version.css` | Styles of the first sign-in page (.login). The page no longer uses them; kept until a clean-up removes them. |
| `06-forms-timesheets-documents.css` | Invoice paper, the weekly timesheet form, tabs, document paper, signature box, upload box, toggles. |
| `07-small-screens-and-motion.css` | First rules for phones and tablets, and animation on or off. |
| `08-budgets-cash-sections.css` | Budget bars, language choice, cash plan, subcontract sections, site rules, snags, handover, quotes, variations, workforce. |
| `09-brand-clock-diary.css` | Project type pills, logo and brand card, clock in and out, site diary, checklists. |
| `10-progress.css` | Progress page: summary, ring, stages, circuit rows, the worker's My work page. |
| `11-sign-in.css` | The sign-in page: card, data hall background, the live mimic beside it. |
| `12-dashboard-live.css` | The live operations mimic on the dashboard. |
| `13-phone-navigation.css` | Phone layout: top strip, bottom bar, the More sheet. |
| `14-invoice-and-payslip-editors.css` | Invoice view, invoice editor, payslip editor. |
| `15-print.css` | What is printed: only the open document. |
| `16-polish.css` | Small corrections on top of the files above. |
| `17-leave-and-rotations.css` | Rotation and holiday timeline, leave balances. |
| `18-timesheet-notes-and-tasks.css` | Day notes on timesheets, the task picker, tasks and site problems. |
| `19-progress-grid.css` | Progress page, second version: headline figures, panels, the circuit grid. |
| `20-later-additions.css` | Added later: section warnings, retention, tax reports, month timesheet calendar, ledger, e-sign, privacy text, table fine-tuning. |
| `21-design-refresh.css` | Design refresh of 16 Dec 2026 (Figma file "GTG Workforce – design refresh"): side menu headings and active mark, page head sizes, table headers, quiet row buttons (soft green Approve, plain Reject/Edit/View), desktop box sizes. Loaded last, so it overrides the files above. Menu headings come from `PGRP` in ui/labels-and-icons.js (office roles only). |
| `22-security.css` | The Security window (two-step status box and its buttons). The sign-in code boxes themselves are in `web/shim.css`. |
| `32-companies.css` | The company switch, the country tag and the company picker. |
| `js/ui/top-tools.js` | Top bar tools (16 Dec 2026): quick search panel (Ctrl/⌘ K or /; people, projects, clients, pages, actions), alerts bell (uses `attList()` from dashboard/dashboard.js, count filled in just after drawing), light/dark switch (localStorage `gtg-theme`, sets `data-theme`). Panels live outside #app. |
| `js/dashboard/dash-charts.js` | `dashViz()`: dashboard cards "Days worked, last 8 weeks" (approved/waiting bars) and "Crew on site" (avatars, ring = share of this month's days approved). |

## The server

Every document is stored in one PocketBase collection, `docs`, as `{col, key, data}`. The page never talks to PocketBase's
own data API (it is closed); it uses the routes below.

| File | What is in it |
|---|---|
| `pb_hooks/main.pb.js` | All routes (`/api/gtg/...`): read everything a login may see, save and delete a document, sign-in session, logins, first set-up, email settings, sending documents by email, reminders, audit log, erasing personal data, and the routes of the files below. Also the hourly timers. |
| `pb_hooks/gtg_lib.js` | The rules: who may read which collection and which fields (`view`), who may write (`canWrite`), and what a saved document must look like (`validate`: allowed values, number fields, dates, required fields). The audit log. |
| `pb_hooks/gtg_mail.js` | Emails: welcome links, test email, timesheet reminders, expiry and tax reminders, emailing an invoice or payslip (with the strict check of the attached document). |
| `gtg_pdf.js` | Document pages (invoice, payslip, quote...) as PDF with the headless browser in the image; fonts in `pdf/fonts`. Used by the emails and every document download. |
| `pb_hooks/gtg_bills.js` | Reading supplier bills and uploaded documents with the Claude API. The key stays on the server. |
| `pb_hooks/gtg_esign.js` | Qualified e-signatures through Dokobit. |
| `pb_hooks/gtg_ob.js` | Automatic bank feed through Enable Banking. |
| `pb_hooks/gtg_2fa.js` | Two-step sign-in with an authenticator app (TOTP, RFC 6238: SHA-1, 6 digits, 30 s): who needs it (office roles, or anyone who turned it on), the code check with replay guard, backup codes (stored as SHA-256), wrong-code lock (5 in 10 min), the set-up QR code. Used by the sign-in hook and the `/api/gtg/2fa` routes in main.pb.js. Rule: PocketBase's own OTP, MFA and OAuth2 stay off (migration 1700000700), so the password route with its code check is the only way in. A login that needs two-step but has not set it up gets 401 on every API call (routerUse in main.pb.js). |
| `pb_hooks/vendor_qrcode.js` | qrcode-generator 2.0.4 (MIT, Kazuhiko Arase), unchanged; draws the set-up QR code on the server. |
| `pb_hooks/gtg_var.js` | Client sign-off of variations. |
| `pb_hooks/gtg_fx.js` | Official exchange rate of a day (ECB, then Frankfurter), GET /api/gtg/fx, office only. Sends only a currency code and a date. |
| `pb_hooks/gtg_clock.js` | Clock in and out on the server: refuses a worker's clock-in away from the project's site pin (projects.lat, lng, radius), sends unsent clocked weeks as pending timesheet days on Monday 06:00 Vilnius (cron gtg_clock_weeks), and finds a site address for the map (GET /api/gtg/geocode, office only, OpenStreetMap Nominatim). Map tiles come from tile.openstreetmap.org (allowed in the page's img-src). |
| `pb_hooks/gtg_push.js` | Phone reminders (Web Push). Devices in the server-only collection `_push`; the wake-up carries no text, the service worker (`web/sw.js`) fetches it with the device's pull key. Signs with its own VAPID key (P-256 in plain JavaScript, kept in `_sys/push`). Sends on saves (`afterSave`: new task or snag, flight, hours sent back, site problem, pay sent) and every 15 minutes (`tick`: still clocked in, timesheet due, own documents expiring, office morning note). Only known push services are accepted as addresses. |
| `pb_hooks/gtg_ho.js` | Handover acceptance and retention release dates. |
| `pb_hooks/seed.js` | Built copy of `app/seed.js`. |
| `web/shim.js` | The other end, in the page: replaces the beta's local storage with calls to the routes above, signs in, listens for changes made by other people. |

## How to...

**Change a page.** Find its key in `PAGES`, then search for `P.key =`. The page function, the forms it opens and the actions
of its buttons are in the same folder.

**Add a button.** Put `data-a="myAction"` on it (and `data-id="..."` for what it acts on), then add `myAction: d => { ... }`
to the `Object.assign(A, { ... })` block at the end of the section's file. `d` holds the button's `data-` values. An action
must be a plain function, and its name must not be used twice (the proof tool checks both).

**Add a field to a record.** Add it to the form in `FORMS` (`ui/record-forms.js`) or to the section's own form. If it is a
number, a date, has fixed values, or only some roles may see or change it, add it to the lists in `pb_hooks/gtg_lib.js` too,
otherwise the server stores it as plain text for everyone who may see the record.

**Add a page.** Add a line to `PAGES` (key, name, roles that can have it, roles that have it by default), an icon in
`ui/labels-and-icons.js`, and write `P.key = () => ...` in a new file. List the file in `app/src/load-order.txt` next to the
files of its section.

**Add a collection.** Add it to `COLS` in `core/data-and-helpers.js` and in `pb_hooks/gtg_lib.js`, and give it read and write
rules there (`view`, `canWrite`, `validate`). Without rules the server refuses it.

**Add or change a Lithuanian text.** Edit `app/i18n/lt.json`. The key is the English text exactly as written in the code.
A number in the text is written `{n}` and a name `{s}`. The page cuts a long text into sentences at a full stop and at a
colon, so translate each sentence as its own line. In the browser console, `__gtg.I18N_MISS` lists texts that were shown
without a translation.

**Add starting figures for a country.** Add its two-letter code to `RATES_BY` in `payroll/country-rates.js` with the source, and
a worked example to `PAYREFC` in `payroll/payslip-self-test.js`. A country without them still works: the company types the
figures on the Country payroll page. Lithuania and Finland have their own full payroll (`CP_OWN`).

**Add a file.** Create it in the right folder with a short comment on top saying what is in it, and add it to
`app/src/load-order.txt`. The build refuses a file that is not listed, or a listed file that does not exist.

**Build and test.**

```bash
python3 build.py            # builds app/index.html and pb_public/index.html
python3 build.py --check    # says whether the saved pages match the sources
node tests/payroll.cjs      # payroll reference cases and a smoke test (needs Playwright with Chromium)
```

## Rules to keep

- **No inline scripts or handlers** in HTML text (`onclick=` and the like), and no script from another site. The server page
  only runs scripts whose hash the build wrote into its Content-Security-Policy.
- **Text from people is always escaped** with `e(...)` before it goes into HTML text.
- **Invoice and payslip files stay plain** (`invFile`, `payFile`). The server refuses to email a document with a tag,
  attribute or outside address it does not know; a new one must be added to the lists in `activeHtml()` in
  `pb_hooks/gtg_mail.js` in the same change.
- **Month choices use `mSel()`**, never `<input type="month">` (Safari on a Mac has no month picker).
- **Messages:** `toast(text)` for done, `toast(text, 'bad')` for refused, `toast(text, 'busy')` while waiting. No duration.
- **Pay is worked out in one place:** `pay()` in `payroll/tax-rules-and-pay.js`. Project cost per month in one place:
  `projMonth()` in `budgets/project-costs.js`.
- **No overtime** anywhere: no rate, label, column or multiplier.
- **A closed month keeps its payslips.** The server refuses any change to a payslip of a closed month except paid, payment
  date and history (`payslipFrozen` in `pb_hooks/gtg_lib.js`). Owner, admin or accountant reopen the month on Month-end.
- **A paid payslip** cannot be deleted or set back to unpaid by our own manager (`payDelOk` on the page, the same rule on the server).
- **Secrets stay on the server** (email password, Claude API key, Dokobit token, bank key). The page never receives them.
- **Sample data is fictional.** No real people, clients or projects in `app/seed.js`.

## Moving code without changing it

When code is only moved, renamed between files or re-formatted, the page must stay the same program. To prove it, keep a
copy of the built page from before, build again, and compare:

```bash
cp app/index.html /tmp/before.html
# ... move things, then:
python3 build.py
node tools/same-program.cjs /tmp/before.html app/index.html
```

It passes only when the page text outside styles and scripts is identical, every script is the same parsed code statement
by statement in the same order (layout does not count; an action may sit in another file but must have the same code), and
the browser reads the same style rules in the same order. The split of 15 December 2026 was checked this way against the
page that was live that day.

Formatting is Prettier with the settings in `app/src/.prettierrc.json`: `npx prettier --write "app/src/**/*.{js,css}"`.

## Left-overs, for a later clean-up

Nothing was removed in the split, so that it could be proved to change nothing. These could go in a separate, tested change:

- `css/05-sign-in-first-version.css`: styles of the first sign-in page; the page no longer uses the `.login` layout.
- `approveAll_old` in `timesheets/page.js`: an older version of "Approve all"; no button calls it.
- A few very long lines of HTML text remain inside the code (page templates). They work as they are; breaking them up means
  touching the text of the page, so it was left for when those pages are next changed.
- Styles were kept in the order they were written. Some pages therefore have rules in two files (a first version and later
  adjustments, for example `10-progress.css` and `19-progress-grid.css`).
