# Family Loan Ledger

Family Loan Ledger is a family-loan SaaS application for parents who lend money to their
children and want a private, transparent record. Parents are family
administrators; children receive read-only access to their own account.

## What is included

- Super-user, parent, and child sign-in with secure HTTP-only session cookies
- Browser and native sessions are individually revocable on the server, with a 24-hour safety ceiling and forced password changes for temporary credentials
- Durable account lockout and shared database-backed rate limits for sign-in and account creation
- Required authenticator-app MFA for the super-user account, with one-time recovery codes
- Show/hide controls on sign-in, registration, temporary-password, and password-change fields
- Server-enforced `SUPER_USER`, `ADMIN`, and `CHILD` permissions
- Public family workspace signup with free and paid plan options
- Free and family subscription plans with Stripe-hosted checkout
- Super-user coupon-code creation and management
- Super-user console for approving or declining parent-lender applications
- A parent portfolio with one ledger per child
- Parent-created child accounts with temporary credentials and read-only access
- Parent-created co-parent accounts with equal family-administrator permissions
- Loan, payment, adjustment, and monthly interest ledger entries
- Positive or negative adjustments, including balance-reducing family gifts
- Parent-only transaction editing and recoverable removal with automatic balance recalculation
- Audit records for security-sensitive family, access, APR, interest, and ledger changes
- Interest rate captured on every applicable ledger line
- Parent-controlled, effective-dated APR changes across a child's entire loan ledger
- Parent editing and recoverable removal of APR-change dates and rates
- Exact day-count interest calculation with duplicate-posting protection
- Automatic monthly interest posting on each familyâ€™s configured posting day
- Working Family Access panel for reviewing read-only child membership
- Family Access editing and recoverable removal for child and co-parent accounts
- Parent-triggered current-balance emails and per-child monthly email reminders
- Working family settings for workspace name and monthly interest-posting day
- Live loan snapshot progress derived from posted loans and payments
- Accessible pop-out contact form with server-side validation and Resend-ready delivery
- Interactive, database-free demo at `/demo`
- Persistent **Demo** button in the homepage header
- Demo navigation back to the homepage and parent-mode child creation
- CSV ledger export
- Responsive desktop and mobile layouts
- Smooth scrolling that cooperates with Next.js route transitions
- Same-origin API request validation, Content Security Policy, and production security headers
- Public privacy notice at `/privacy`
- In-app and external account-deletion requests, with identifying details removed while shared family ledgers are retained
- Prisma schema for PostgreSQL
- Eight months of realistic seed history for one parent and three children
- Vercel and Neon-ready configuration

## Stack

- Next.js (React + Node.js)
- TypeScript
- PostgreSQL on Neon
- Prisma ORM
- Vercel

## Mobile apps

The Expo app for iOS and Android is in `apps/mobile`. It uses the existing
Family Loan Ledger API at `https://familyloanledger.com` and stores its short-lived
sign-in token in the device's secure storage. Mobile tokens are recorded per device on the server and revoked when
the app signs out. If the device is offline, its local token is still cleared
and the server token expires within 24 hours. Web sign-out revokes just that browser
session. When rolling out the revocable browser sessions, existing browser users
sign in again once; existing native tokens remain valid until their usual expiry
unless revoked. This change reuses the existing session table and does not require
a database migration. For local development, point
`EXPO_PUBLIC_API_URL` in `apps/mobile/.env` to the local web server. Production
builds use `https://familyloanledger.com` unless overridden by the EAS environment.

Mobile development uses Node.js 22.13 or newer with the current Expo SDK.
Store builds use Expo Application Services (EAS). After signing in to an Expo
account and setting `EXPO_PUBLIC_API_URL` to the production HTTPS origin in
the EAS production environment, run either:

```powershell
pnpm install
pnpm mobile
```

```powershell
pnpm --filter @familyloanledger/mobile build:android
pnpm --filter @familyloanledger/mobile build:ios
```

The mobile project is configured with the store identifiers
`com.familyloanledger.app`. Store submission still requires developer accounts, final
privacy and account-deletion flows, store listing assets, and review-ready test
access.

## Mobile advertising

Free-plan parent dashboards include one Google AdMob banner. The server returns
`advertising.showBanner` with the mobile home response using the same entitlement
rules as family limits. Children, paid families, and grandfathered families do
not receive banners. An older server response without this flag also shows no ad.
Signing out, opening account deletion, or changing to a paid entitlement on the
next home refresh removes the banner.

The native config plugin contains the iOS and Android AdMob App IDs; banner IDs
are in `apps/mobile/components/FreePlanBanner.tsx`. These identifiers are public.
`public/app-ads.txt` authorizes publisher `pub-9535995743311423`; deploy the website
to publish it at `https://familyloanledger.com/app-ads.txt`.

Development and EAS preview builds use Google test ads. Only the EAS production
profile sets `EXPO_PUBLIC_ADMOB_TEST_ADS=false` to use the live banner IDs. Builds
without an explicit setting default to test ads. For production-mode testing,
register the device in AdMob as a test device before requesting live units.

The app gathers UMP consent before initializing the ad SDK, requests only
non-personalized ads with G-rated inventory, disables publisher first-party IDs,
and exposes Ad privacy choices wherever UMP requires it. Measurement is delayed
until initialization; no account identifiers or financial records are supplied
to ad requests. Ad or consent failures leave the ledger usable without banners.

Before releasing ads:

1. Deploy the updated API, privacy notice, and `app-ads.txt` website file.
2. In AdMob Privacy & messaging, configure and publish the applicable European
   and US state privacy messages for both apps using the privacy notice URL.
   If configuring an iOS IDFA/ATT message, the plugin already supplies its usage
   description; do not make ledger access depend on allowing tracking.
3. Set the store developer website to `https://familyloanledger.com`, link each
   public store listing in AdMob, and complete verification/readiness review.
4. Update App Store privacy disclosures and Google Play Data safety / Contains
   ads declarations to match the Google Mobile Ads SDK and actual configuration.
5. Build and test a preview on physical devices. Check free admin, paid admin,
   grandfathered admin, child, sign-out, consent acceptance/rejection/reopening,
   and network failure. Ads require a native development/EAS build; Expo Go
   cannot display them.
6. Build and submit new iOS and Android production releases. Updating only the
   website or pushing JavaScript to an old binary cannot install the native SDK.

Run the server ad-entitlement checks with
`pnpm exec tsx --test lib/mobile-ads.test.ts` and mobile types with
`pnpm --filter @familyloanledger/mobile typecheck`. Native rendering, consent,
and store approval must also be checked on device.

## Local setup

Prerequisites: Node.js 20.9 or newer and pnpm 10.34. The project pins the pnpm
version through the `packageManager` field so Corepack and Vercel use the same
compatible release.

Run every project command from:

```powershell
cd C:\Users\jrebe\Desktop\projects\family-loan
```

The application now lives directly in this folder; there is no second nested
`family-loan` project directory.

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Copy `.env.example` to `.env` and add your Neon connection strings. Use the
   pooled Neon URL for `DATABASE_URL` and the direct URL for `DIRECT_URL`.
   Keep real credentials only in `.env`, which Git ignores. Never paste
   database passwords or other secrets into the tracked `.env.example` file.

3. Create a secure session secret:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Save the output as `SESSION_SECRET` in `.env`.

   Create a separate 32-byte key for encrypting the super-user authenticator
   secret at rest:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Save that output as `MFA_ENCRYPTION_KEY`. Add both secrets to the production
   deployment environment. The rate limiter stores HMACed identities in the
   database; it does not store raw email addresses or IP addresses.

4. To enable the contact form, create a sending-only API key in Resend and add:

   ```env
   RESEND_API_KEY="re_..."
   RESEND_FROM_EMAIL="Family Loan Ledger <onboarding@resend.dev>"
   CONTACT_TO_EMAIL="jreberhard3@gmail.com"
   CRON_SECRET="a-second-long-random-secret"
   REMINDER_TIME_ZONE="America/Denver"
   ```

   The same Resend configuration sends child balance emails. Resend test mode
   can send from `onboarding@resend.dev` only to the email address
   associated with the Resend account. Before sending to other recipients,
   verify a domain in Resend and update `RESEND_FROM_EMAIL`.

5. Create the database tables and load the demo:

   ```bash
   pnpm db:push
   ```

   To load the destructive demo seed into a disposable development database,
   explicitly opt in from PowerShell:

   ```powershell
   $env:ALLOW_DEMO_SEED = "true"
   pnpm db:seed
   Remove-Item Env:ALLOW_DEMO_SEED
   ```

   The seed command refuses to run when `NODE_ENV=production` and also refuses
   to run without the explicit opt-in.

   For an empty production Neon database, run `pnpm db:push` but do not run the
   demo seed. Configure unique `SUPER_USER_*` values and use
   `pnpm db:create-super` instead.

6. Start the application:

   ```bash
   pnpm dev
   ```

Open `http://localhost:3000`. The visual demo at `/demo` does not require a
database.

## Demo accounts

All seeded accounts use the password `FamilyDemo2026!`.

| Role | Email | Access |
| --- | --- | --- |
| Super user | `super@demo.family` | Parent-lender approval console |
| Parent admin | `james@demo.family` | All family accounts and write actions |
| Child | `olivia@demo.family` | Olivia's ledger, read only |
| Child | `ethan@demo.family` | Ethan's ledger, read only |
| Child | `maya@demo.family` | Maya's ledger, read only |

Change or remove these demo passwords before using real family data.

## Family signup

Free signup activates the family workspace immediately. The free plan includes
one parent and one child, with the existing ledger and read-only child access.
Paid signup opens Stripe Checkout during registration; once payment succeeds,
the webhook activates the whole family workspace. If the parent cancels
checkout, signing in resumes the checkout flow. Older pending applications can
still be reviewed from `/super-admin`.

The parent gives each child their temporary password. A child can see only their
own ledger and cannot call parent write endpoints.

## Co-parent access

The family parent can open **Family Access** from the dashboard and select
**Add co-parent**. The parent supplies the co-parent's name, email address, and
a temporary password of at least 12 characters.

Co-parents are family administrators. Either parent can create child accounts,
add, edit, or remove ledger transactions, change APRs, calculate interest, and
manage family settings. Child accounts remain read only. A co-parent or child
must replace the temporary password on first sign-in. The co-parent signs in
through the normal login page and does not require a second super-user approval
because the family workspace is already approved.

## Contact form

The public contact modal posts to `/api/contact`. It opens from the homepage
navigation, homepage contact callout, and Privacy page; it closes from its close
button, backdrop, or Escape key and restores focus to its trigger. The server validates
field lengths and email format, uses a hidden bot trap and basic rate limiting,
and sends a plain-text message through Resend. Visitor email addresses are used
as the reply-to address and are never exposed to the browser through Resend
credentials.

Create a Resend API key with sending-only access and store it in
`RESEND_API_KEY`. Also add these variables to the Vercel project for Production,
Preview, and Development before deploying.

## Balance emails and monthly reminders

A parent administrator can select **Email balance** on a child account. The
confirmation panel shows the recipient, current ledger balance, and APR before
the parent sends. The email includes only the current balance and APR, plus a
sign-in link; it does not include the full ledger.

The same panel can schedule an automatic email for day 1 through 28 of every
month or turn automatic reminders off. Vercel calls
`/api/cron/balance-reminders` once daily using the schedule in `vercel.json`.
The route requires `CRON_SECRET`, evaluates the configured
`REMINDER_TIME_ZONE`, records successful delivery, and skips duplicate sends
for the same child and date.

Add `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET`,
`REMINDER_TIME_ZONE`, and set `NEXT_PUBLIC_APP_URL` to
`https://familyloanledger.com` in the Vercel Production environment. Verify a sending domain in Resend before emailing
children at addresses other than the Resend account owner.

Super-user accounts are not publicly creatable. Provision them through the seed
process or the dedicated production command. Set `SUPER_USER_NAME`,
`SUPER_USER_EMAIL`, and a unique 12+ character `SUPER_USER_PASSWORD`, then run:

```bash
pnpm db:create-super
```

The command refuses to convert an existing parent or child email into a super
user. Re-running it for an existing super user safely updates that account’s
name and password, clears a login lock, and invalidates its previous sessions.

## Monthly interest

The family record stores an administrator-selected posting day and every loan
uses its annual percentage rate (APR). Interest accrues daily using:

```text
daily interest = outstanding balance × (APR / 100) ÷ 365
```

The calculation walks the ledger chronologically instead of assuming one
unchanged balance for a whole month:

1. verifies that the signed-in user is a family administrator;
2. verifies that the loan belongs to that administrator's family;
3. starts a new loan’s interest on that loan’s effective date;
4. closes the current balance interval on each payment, gift, adjustment, or
   additional loan date;
5. calculates APR interest for the exact number of days in every interval;
6. applies any parent-created APR change from its effective date forward;
7. records the APR on the new interest ledger row; and
8. refuses a duplicate interest posting for the same account and date.

This means a loan made partway through a month accrues only from its loan date.
A payment made before the monthly posting date reduces the balance used from
the payment date onward, producing the correct partial-month interest.

Parents can use **Change APR** on a child account to set a new rate and effective
date. Family Loan Ledger records this as a zero-dollar rate-change ledger event. Earlier
balance intervals retain their historical APR, while all outstanding and future
loan balances for that child use the new APR from the selected date forward.

The **Family Access** control lists every child account and its read-only login
status. Parent administrators can edit child and co-parent names and emails,
issue replacement temporary passwords, or remove their access. Removed child
ledgers and account audit history are retained rather than permanently deleted.
A co-parent cannot remove their own account or the family's last administrator.
**Settings** lets the parent rename the family workspace and choose the
monthly interest-posting day from 1 through 28. The next-posting dashboard card
also provides a direct **Change posting day** control for parent administrators.

## Family plans and billing

The Free plan includes one parent administrator and the first child account. The
family subscription covers the entire workspace at $2.99 per month or $29.99 per
year; members are not billed individually. It includes up to four parent
administrators and ten child loan accounts along with the existing family ledger features. When a paid plan
ends, the original parent and earliest active child remain available on Free.
Other accounts and their records are kept but hidden until the family renews.
Existing workspaces are grandfathered with paid-tier access and the same
four-parent and ten-child limits; they are not automatically billed.

Free workspaces activate immediately at signup. Paid signups open Stripe
Checkout during registration and activate the full family as soon as payment
is confirmed. If checkout is canceled, the parent can sign in to resume it.
Stripe Checkout accepts discount codes. Super users can create percentage
discounts and manage redemption limits in the coupon section at the bottom of
the super-user console.

Configure `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in the deployment
environment. The app creates its monthly and yearly Stripe prices on first use.
Enable the Stripe customer portal so a family billing owner can update payment
details and cancel their subscription. Add a webhook endpoint at
`/api/billing/webhook` and subscribe to
`checkout.session.completed`, `customer.subscription.created`,
`customer.subscription.updated`, and `customer.subscription.deleted`. Keep
Stripe in test mode while verifying checkout and webhook delivery, then use the
live keys and live webhook secret for production. This project currently uses
Prisma schema synchronization rather than a checked-in migration history, so
run `pnpm db:push` against the existing database before deploying the billing
code. Existing families default to grandfathered paid-tier access when the new
columns are added, with the same four-parent and ten-child limits.

Vercel calls `/api/cron/post-interest` once daily. The route evaluates the
configured `REMINDER_TIME_ZONE`, selects approved families whose posting day
matches the local calendar day, and posts exact daily APR interest to every
active loan with a positive interest-bearing balance. A transaction-scoped
database lock and same-date duplicate check make retries and overlapping cron
runs safe. Automatic postings are recorded in the audit log.

## Corrections and gifts

Parent administrators can edit or remove any ledger line. Removal is recoverable:
the line disappears from balances and interest calculations while the original
record and an audit event remain in the database. The server verifies
that the transaction belongs to the signed-in parent’s family before allowing
either action. Child users cannot access these controls or endpoints.

Adjustment signs are preserved:

- a positive adjustment increases the child’s balance;
- a negative adjustment reduces the child’s balance;
- for example, an adjustment of `-500.00` records a $500 family gift.

After an edit or removal, Family Loan Ledger recalculates all displayed running balances
from the remaining chronological ledger entries.

## Deploy to Vercel with Neon

1. Create a Neon PostgreSQL project.
2. Import this repository into Vercel.
3. Add `DATABASE_URL`, `DIRECT_URL`, and `SESSION_SECRET` to the Vercel project
   environment variables. Set `NEXT_PUBLIC_APP_URL` to
   `https://familyloanledger.com` so
   social previews resolve correctly.
4. Apply the Prisma schema to the production database:

   ```bash
   pnpm exec prisma db push
   ```

5. Deploy. Vercel runs `pnpm build`, which generates the Prisma client before
   compiling Next.js.

The application uses pooled connections at runtime and a direct connection for
schema operations, matching Neon's recommended connection pattern.

## Main data model

- `Family`: workspace, approval status, review note, and monthly posting preference
- `User`: super user, one or more parent administrators, or a read-only child
- `MobileSession`: revocable, expiring bearer session for one mobile device
- `LoanAccount`: one child loan with its default annual rate
- `LedgerEntry`: dated financial line item for loans, payments, interest,
  adjustments, and effective APR changes
- `AuditLog`: record of important account and ledger changes
- `AccountDeletionRequest`: pending external requests and a minimal completion record for deleted accounts

Authorization checks live on the server. Hiding controls in the interface is
only a convenience; child accounts cannot call write endpoints successfully.

## Security and privacy

- Passwords are hashed with bcrypt and new passwords require at least 12 characters.
- Five failed sign-in attempts lock the account for 15 minutes.
- Sign-in, parent registration, and family-managed account creation also use
  shared PostgreSQL rate limits so the limits apply across server instances.
- Every super-user sign-in requires an authenticator code. The authenticator
  secret is encrypted using `MFA_ENCRYPTION_KEY`; ten one-time recovery codes
  are shown during enrollment and only their hashes are stored. Save the codes
  securely. If the authenticator and all recovery codes are lost, an operator
  must restore access through a controlled database recovery procedure.
- Signed HTTP-only cookies are browser-session cookies, so closing the browser
  session signs the user out. Tokens also expire after 24 hours as a safety
  ceiling. Password changes increment a database session version, immediately
  invalidating other sessions.
- Mobile bearer tokens have a server-side per-device session record and are
  revoked on sign-out, password change, and account deletion. Expired or revoked
  records are pruned after 30 days.
- Production cookies use the `__Host-` prefix, `Secure`, `SameSite=Lax`, and path `/`.
- Mutating API requests reject cross-site browser origins.
- Security headers restrict framing, content types, referrers, browser features,
  and allowed content sources.
- Local development permits React's development-only `eval()` debugging support.
  Production builds omit `unsafe-eval` and enable HTTPS upgrade and HSTS headers.
- Parent and child authorization is checked against the current database record
  on every authenticated request.
- Ledger removals are recoverable, and important mutations create audit records.
- Database connections require TLS, and secrets belong only in `.env` locally
  and Vercel environment variables in deployment.

Resend notices are sent after the API key and
sender settings are added. The privacy notice is at `/privacy`; users can
request deletion from the signed-in mobile app or at `/delete-account`. A
super-user verifies and completes external requests. Deletion removes sign-in
and identifying details while preserving shared ledger entries in anonymized
form. A family's last administrator must arrange continued admin access before
deletion can complete.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start local development |
| `pnpm build` | Generate Prisma Client and build for production |
| `pnpm lint` | Run code-quality checks |
| `pnpm db:push` | Synchronize the Prisma schema |
| `pnpm db:migrate` | Create a development migration |
| `pnpm db:seed` | Replace local data with the Bennett demo |
| `pnpm db:create-super` | Provision or rotate the production super user |

If the editor reports that a newly added Prisma field does not exist after a
schema update, run `pnpm exec prisma generate`, restart `pnpm dev`, and restart
the editor's TypeScript server. This refreshes cached Prisma model types.

## Brand

The UI follows the requested off-white, forest green, sage, warm gold, silver,
charcoal, slate, and light-gray palette. The parent-to-child coin illustration
is used as the product logo and as the source for the favicon.
