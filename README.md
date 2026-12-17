# GTG Workforce

Workforce platform for GTGlobal Engineering: workers, timesheets, cars, housing, flights, documents, project progress, invoices and payslips.

It runs on one small server with **PocketBase** (database, logins and files) behind **Caddy** (automatic HTTPS).

## Install on the VPS (Hostinger KVM 2, Ubuntu)

1. Point a subdomain at the server. In your DNS, add an **A record**, for example `app` → the VPS IP address. Wait until it resolves.
2. Open the Hostinger browser terminal (or SSH) and run:
   ```bash
   git clone <repo-url> gtg && cd gtg && sudo bash install.sh
   ```
   It installs Docker if needed and asks for the domain. At the end it prints a **setup code**.
3. Open `https://your-domain`. The page asks you to create the owner account with that setup code.
4. You will then be offered sample data to try things out. You can also start empty.

## Updating

```bash
cd gtg && sudo bash update.sh
```

Your data lives in `./data`, outside the app, so updates never touch it.

## Logins

- Super admins and admins manage everyone under **Logins**. There they can add a login, link it to a worker or client user, set a new password, or disable it.
- **Create logins for N workers** makes logins for all workers who have an email address, and shows their passwords once to copy.
- Everyone can change their own password with the shield button next to Sign out.

## Who can see what

Every read and write goes through the server (`pb_hooks/gtg_lib.js`):

- **Company roles** (super admin, admin, HR manager, accountant): all data. The Permissions page decides which pages each role sees.
- **Workers**: only their own profile, hours, flights, documents, payslips, car, housing and tools, plus their project's circuits. They don't see what the client is billed.
- **Client commercial users**: their own projects, workers (name and position only), hours, invoices, rates, diary, progress and shared documents.
- **Client site managers**: the same, without invoices or rates.
- **Uploaded files**: served only to signed-in users.

## Backups

- PocketBase makes a backup every night at 03:00 and keeps 14. They are stored in `data/pb_data/backups`.
- Also turn on Hostinger's weekly VPS snapshots, and now and then download a backup to keep off the server.

## Database admin panel

The panel is closed to the internet. To open it, run this on your own computer:

```bash
ssh -L 8090:127.0.0.1:8090 root@your-vps-ip
```

Then open http://localhost:8090/_/. The first time, create a panel account on the server with `docker compose exec app /pb/pocketbase superuser upsert you@example.com 'a-long-password' --dir /pb/pb_data`.

## Development

`docs/CODE-MAP.md` says where everything is and how to add a page, a button, a field or a translation. In short:

- `app/src/` is the source of the page, split by section (`js/timesheets/`, `js/money/`, `css/` ...). `app/seed.js` is the sample data and `app/i18n/lt.json` the Lithuanian texts.
- `python3 build.py` joins them into `app/index.html` (the beta, one file) and `pb_public/index.html` (what the server serves). Do not edit those two by hand.
- `python3 build.py --check` says whether the saved pages match the sources. CI runs it on every push.
- `web/shim.js` connects the page to this server. `pb_hooks/` is the server code.

## Two-step sign-in

Office logins (super admin, admin, HR manager, accountant) type a code from an authenticator app (Microsoft Authenticator, Google Authenticator, Apple Passwords...) after their password. They set it up at their first sign-in by scanning a QR code, and get ten backup codes. Clients and workers can turn it on under Security. A lost phone: sign in with a backup code and use "Move to a new phone", or an admin presses "Reset two-step sign-in" on the login (only the super admin can do that for admins). If nobody can sign in (the only super admin lost the phone and the backup codes), on the server:

    docker exec <app container> /pb/pocketbase gtg-2fa-reset <email> --dir=/pb/pb_data --hooksDir=/pb/pb_hooks --migrationsDir=/pb/pb_migrations

- `node tools/same-program.cjs before.html after.html` proves that moving or re-formatting code changed nothing.

## Tests

`node tests/payroll.cjs` (needs Playwright with Chromium) loads `app/index.html` with its sample data and checks the payroll calculator against reference cases (income tax, Sodra, employer Sodra with the Guarantee Fund, NPD, allowances, working days, the Austrian KV hourly figure), checks the sample payslips, and opens the main pages looking for script errors. CI runs it on every push to `main`, and the image is only built when it passes. The same reference cases show in the app on Money → Month-end → Payroll checks.
