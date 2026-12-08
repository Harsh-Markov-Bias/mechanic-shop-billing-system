# Shop Billing

GST billing app for a mechanic / tyre shop. Works on Windows PCs and Android phones (installed like an app), with all bills stored in the shop's own online database. Any shop can set up its own copy with its own accounts. See *Setting it up for another shop* below.

**Features:** GST tax invoices (prices with or without GST), automatic bill numbers like `INV/26-27/0001` (restart every 1 April), A4 PDF named after the bill number, print / share on WhatsApp, customer and vehicle auto-fill, parts memory (HSN, GST %, last price), pending and partial payments, vehicle service history (odometer, make/model), locked bills (cancel only, never delete), Excel export.

Without the cloud keys the app runs in **demo mode**: everything works, but bills are saved only in that browser. Useful for trying it out.

---

## One-time setup (about 20 minutes)

### 1. Create the database (Supabase)
1. Go to **supabase.com** → *Start your project* → sign up with **9harsh8@gmail.com** (or "Continue with GitHub").
2. **New project**
   - Name: `bdwc-billing`
   - Database password: click *Generate*, then save it somewhere safe
   - Region: **South Asia (Mumbai)**
   - Click *Create new project* and wait about 2 minutes.
3. Left menu → **SQL Editor** → *New query*. Open [`supabase/schema.sql`](supabase/schema.sql), copy **everything**, paste it in, and click **Run**. You should see "Success".
4. Left menu → **Authentication**:
   - **Sign In / Providers** → turn **off** "Allow new users to sign up" → *Save*. (Nobody else can create an account.)
   - **Users** → *Add user* → *Create new user* → your email + a strong password → tick **Auto Confirm User** → *Create*. This is the login for every PC and phone.
5. Left menu → **Project Settings → API** (or *Data API / API Keys*). Keep this tab open. You need:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **anon / publishable key** (a long string). Never use the `service_role` / secret key.

> The free Supabase plan pauses a project after about a week with no activity. Daily billing keeps it active. If it ever pauses, open supabase.com and click *Restore*.

### 2. Put the app online (Vercel)
1. Go to **vercel.com** → *Sign up* → **Continue with GitHub**.
2. *Add New… → Project* → find **mechanic-shop-billing-system** → *Import*.
3. Open **Environment Variables** and add two:
   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | your Project URL |
   | `VITE_SUPABASE_ANON_KEY` | your anon / publishable key |
   | `VITE_APP_NAME` | your shop name, e.g. `Bajrang Dev Wheel Care` (name of the installed app) |
   | `VITE_APP_SHORT_NAME` | short name under the app icon, e.g. `BDWC Billing` (max ~12 letters) |
4. Click **Deploy**. After about a minute you get a link like `https://mechanic-shop-billing-system.vercel.app`.
5. Open it and sign in. The yellow "Demo mode" bar should **not** appear.
6. The first time, a **"Set up your shop"** screen asks for the shop name, address, phone, GSTIN, state and bill prefix (e.g. `BDWC`). These print on every bill and can be changed later in **Settings**, where you can also upload your logo (until then the shop's initials are used).

### 3. Install on each device
- **Windows PC:** open the link in **Chrome or Edge** → click the *Install* icon at the right of the address bar (a screen with a ↓ arrow) → *Install*. It gets a desktop/Start-menu icon and opens in its own window.
- **Android phone:** open the link in **Chrome** → ⋮ menu → **Install app** (or *Add to Home screen*).
- Sign in once on each device. To remove a lost phone: change the password in Supabase → Authentication → Users.

Updates are automatic: every change pushed to GitHub is live on all devices within a couple of minutes.

---

## Daily use
1. **New Bill** → type the mobile number. Returning customers and their vehicle fill in automatically.
2. Add parts. Names you've used before suggest themselves with their HSN, GST % and last price.
3. Choose **Paid in full / Part paid / Pending** and Cash / UPI / Card.
4. **Save & Issue Bill** → the PDF downloads named after the bill number, e.g. `BDWC-26-27-0001.pdf`.
5. **Car staying in the shop?** Fill in what you have and tap **Save for later**. It appears under **Jobs** on every PC and phone, saves itself as you add parts, and has no bill number yet. Use **Estimate PDF** to show the customer the expected cost. When the car is ready, open the job → **Issue Bill**. Use **Discard** if the customer leaves without work.
6. Mistake on an issued bill? Open it → **Cancel bill** (give a reason) → **Copy to new bill** → fix → issue again.
7. Money owed: **Pending** shows who owes what. Tap *Receive* when they pay.
8. **Weekly:** Settings → **Download Excel** and keep the file as your own backup. Give it to your CA for GST filing (the *Monthly GST* and *Line Items* sheets).

## Setting it up for another shop
Each shop gets its **own** accounts and its **own** database, so shops never see each other's bills.
1. The other shop signs in to GitHub, opens this repository and clicks **Fork** to get their own copy.
2. They follow *One-time setup* above with **their own** Supabase and Vercel accounts, importing **their** fork in Vercel and using their shop name for `VITE_APP_NAME` / `VITE_APP_SHORT_NAME`.
3. On first sign-in they fill in their shop details. Nothing in the code needs changing.

To hand this whole setup (with its bills) to someone else instead: transfer the GitHub repo (*Settings → Transfer ownership*), transfer the Supabase project to their organisation (or invite them to yours), and transfer the Vercel project or let them re-import it with the same settings.

## How the numbers are calculated
- "Incl. GST" ticked: the price you type already includes GST. Taxable value = amount ÷ (1 + GST%).
- Discount (₹) comes off **before** GST.
- CGST = SGST = taxable × (GST% ÷ 2), rounded to paise. The bill total is rounded to the nearest rupee and the difference is shown as *Rounded Off*.
- Example: 2 × ₹3,550 incl. 18% → taxable 6,016.95, CGST 541.53, SGST 541.53, rounded off −0.01, **total ₹7,100.00**.

---

## For developers
- React + TypeScript + Vite, installable PWA (`vite-plugin-pwa`), Supabase (Postgres + Auth), pdfmake (PDF, Roboto font with ₹), ExcelJS.
- `npm install` · `npm run dev` (demo mode unless `.env` has the keys, see `.env.example`) · `npm test` · `npm run build`
- Database rules live in `supabase/schema.sql`: bill numbers come from `issue_bill()` with a row lock (no duplicates across devices), triggers block editing/deleting issued bills, and row-level security allows signed-in users only.
- GST maths: `src/lib/calc.ts` (tests in `calc.test.ts`). PDF layout: `src/lib/pdf.ts`. Excel: `src/lib/excel.ts`.
