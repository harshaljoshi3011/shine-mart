# Shine Mart — Smart POS & Inventory (Neon PostgreSQL + Vercel)

Upgraded full-stack retail billing, inventory, and sales management system powered by **Neon Serverless PostgreSQL** and ready for **Vercel** deployment.

## Key Upgrades
- **Modern POS UI/UX:** Clean bento-grid layout, sticky dark-slate checkout drawer, real-time Neon DB connection indicator pill, responsive product cards, and `CREATED BY HARSHAL JOSHI` badge anchored in the bottom-right corner.
- **Neon PostgreSQL Integration (`/api/index.js`):**
  - Auto-creates `products`, `sales`, and `store_settings` tables on first request and seeds 35 initial grocery products.
  - Real-time stock deduction when a bill is completed, live price/quantity inline updates, image upload persistence, and cloud-synced admin credentials/offers.
  - Automatic graceful fallback to `localStorage` if `DATABASE_URL` is not yet configured.

## Deploy to Vercel + Neon in 3 Steps

1. **Create a Neon Database:**
   - Go to [console.neon.tech](https://console.neon.tech), create a project, and copy your **PostgreSQL Connection String** (`postgresql://...`).
2. **Deploy to Vercel:**
   - Push this folder to a GitHub repository (or run `npx vercel` inside the project folder).
   - Import the repo in [vercel.com](https://vercel.com).
3. **Add Environment Variable:**
   - In Vercel Project Settings → **Environment Variables**, add:
     - **Name:** `DATABASE_URL`
     - **Value:** *(paste your Neon PostgreSQL connection string)*
   - Redeploy once. The top-left status pill will turn green (**Neon PostgreSQL Live**).
