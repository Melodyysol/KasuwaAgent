# Ojaivo — Smarter business. Better possibilities.

**Ojaivo** is a full-stack, mobile-first AI-powered business operations platform, currently focused on helping small market businesses manage sales, quotations, inventory, and orders in Kwara State, Nigeria.

Ojaivo is the proposed internal product identity while domain and trademark checks are pending. This repository makes no public-launch or legal-availability claim. The name draws inspiration from Yoruba *ọjà* (“market”) and pairs that entrepreneurial grounding with global ambition.

**Tagline:** Smarter business. Better possibilities.

**Initial brand palette:** Deep Forest `#142B29`, Soft Mint `#D8F0DF`, Warm Amber `#E9A44A`, and Warm Ivory `#F5F3ED`.

Vendors can paste incoming customer messages written in **English**, **Nigerian Pidgin**, or **Yoruba-mixed English**, verify live stock and prices from an actual SQLite database, generate persistent quotations with WhatsApp-ready replies, and record **PAID** or **CREDIT** orders only after explicit vendor approval.

> **Important Scope Note**: Ojaivo prepares WhatsApp-ready responses for copy-and-paste and tracks credit/paid orders manually approved by the vendor. It does **not** connect directly to the WhatsApp Business API or perform automatic bank payment verification.

---

## Key Features

- **Multilingual AI Sales Assistant (Backend OpenRouter Function Calling)**
  - Understands English, Nigerian Pidgin (`"Abeg how much be 2 gallon of Kings oil..."`), and Yoruba-mixed English (`"Elo ni derica beans?"`).
  - Uses OpenRouter via the `openai` SDK with tool declarations (`searchInventory`, `getLowStockAlerts`, `getBusinessSummary`) so the AI never fabricates prices or stock quantities.
  - Requests clarification when product names or units are ambiguous (e.g., `"semo"` without quantity, or `"bag"` matching multiple products).
- **Customer Storefront Chat & WhatsApp Reply Actions**
  - Switch between **Vendor Dashboard** and **Customer Storefront Chat** directly from the top navbar.
  - Customers can submit enquiries in English, Pidgin, or Yoruba (or use the **Quick Item Request** basket when AI is unavailable); generated quotes remain `PENDING` until explicitly approved by the vendor.
  - Drafted replies include both **Copy Reply** and a green **Send via WhatsApp** (`https://wa.me/?text=...`) action button (`WhatsappReplyActions`).
- **Persistent Quotations & Explicit Vendor Approval**
  - Stores `Quotation` and `QuotationItem` records in SQLite with backend-calculated Naira integer totals and expiry timestamps.
  - Never auto-creates orders from customer interest; the vendor must explicitly choose **PAID** or **CREDIT** and click **Approve & Deduct Stock**.
  - Revalidates prices and stock atomically inside a Prisma database transaction with idempotency protection (`Idempotency-Key`) and conditional stock updates to prevent negative stock or overselling.
- **Manual Quotation Fallback & AI Error Visibility**
  - Displays clear backend AI connection status (`READY`, `MISSING_API_KEY`, `INVALID_API_KEY`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `MODEL_UNSUPPORTED`, `NETWORK_ERROR`, `AI_TIMEOUT`, `AI_ERROR`).
  - Provides a full **Manual Quotation Builder** (and storefront **Quick Item Request** basket) so the business workflow stays 100% operational even when OpenRouter API access is unavailable.
- **Complete Inventory Management & Audit Trail**
  - Search/filter by product name, unit, or Pidgin/Yoruba aliases.
  - Add new products, edit product details, update prices (with confirmation), adjust stock, restock items, and inspect the `StockMovement` (`SALE`, `RESTOCK`, `ADJUSTMENT`) audit log.
  - Automatically flags low-stock and out-of-stock products.
- **Orders, Credit Ledger & Business Insights**
  - Track `PAID` and `CREDIT` orders with distinct badges.
  - Settle customer debts with **Mark Paid** (duplicate-update protected).
  - Live dashboard metrics calculated strictly from SQLite records: sales today, sales this week, outstanding customer credit, best-selling products, low-stock alerts, and recent activity feed.

---

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Backend**: Node.js 24+, Express 5, TypeScript, Zod, Helmet, CORS
- **Database**: SQLite with Prisma ORM (`Int` Naira amounts)
- **AI**: OpenRouter API via `openai` SDK (`baseURL: "https://openrouter.ai/api/v1"`, configured via `OPENROUTER_MODEL`, default `google/gemini-2.5-flash`)
- **Testing**: Vitest + Supertest

---

## Project Structure

```text
kasuwa-agent/
  client/
    src/
      components/
      features/
        assistant/
        dashboard/
        inventory/
        orders/
      hooks/
      lib/
      pages/
      services/
      types/
      App.tsx
      main.tsx
  server/
    prisma/
      schema.prisma
      seed.ts
    src/
      config/
      controllers/
      middleware/
      routes/
      services/
        ai/
        inventory/
        orders/
      tests/
      utils/
      app.ts
      server.ts
  AGENT_LOG.md
  README.md
  .gitignore
  .env.example
```

---

## Installation & Setup

### Prerequisites
- **Node.js 24+** (`node -v`)
- npm

### 1. Install Dependencies
```bash
cd kasuwa-agent
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `server/.env` (and optionally root `.env`):
```bash
cp .env.example server/.env
```

Edit `server/.env`:
```env
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
DATABASE_URL="file:./dev.db"

# Keep OPENROUTER_API_KEY on the backend only. Never expose it to the browser.
OPENROUTER_API_KEY="your-openrouter-api-key"
OPENROUTER_MODEL="google/gemini-2.5-flash"
OPENROUTER_TIMEOUT_MS=20000
```

> **Note**: If `OPENROUTER_API_KEY` is left empty, the backend starts normally, reports `MISSING_API_KEY` in `/api/assistant/status`, and the frontend enables the **Manual Quotation Builder** and **Customer Storefront Chat** quick-quote fallback.

### 3. Run Database Migration & Seed Initial Inventory
```bash
npm run db:migrate
npm run db:seed
```

Initial seeded products (`server/prisma/seed.ts`):
1. `50kg Mama Gold Rice` (`50kg bag`) — ₦78,000
2. `5L Kings Vegetable Oil` (`5-litre container`) — ₦14,500
3. `1 Carton Indomie Bellefull` (`carton`) — ₦9,200
4. `Derica Tin Beans Oloyin` (`derica tin`) — ₦1,800
5. `Peak Milk Refill 400g` (`400g refill`) — ₦4,500
6. `Golden Penny Semovita 5kg` (`5kg bag`) — ₦8,000

### 4. Start Backend & Frontend
Start both servers concurrently from the repository root:
```bash
npm run dev
```
- Backend API: `http://localhost:4000/api/health`
- Frontend App: `http://localhost:5173`

Or run them separately:
```bash
npm run dev:server
npm run dev:client
```

### 5. Run Tests & Production Builds
```bash
# Run backend integration tests (uses isolated server/prisma/test.db)
cd server && DATABASE_URL="file:./test.db" npx prisma db push --skip-generate && npm test

# Build both server and client
cd .. && npm run build
```

---
---

## Deployment Instructions

### Deploying to Render (Backend)

1. **Create a new Web Service on Render**
   - Go to https://dashboard.render.com/select-repo?type=web
   - Connect your GitHub repository
   - Set the following configuration:
     - **Name**: kasuwa-agent-backend
     - **Runtime**: Node
     - **Build Command**: `npm ci --include=dev && npm run build --workspace=server`
     - **Start Command**: `npm run start --workspace=server`
     - **Plan**: Free or Starter (depending on your needs)
     - **Node Version**: 24.x (matching project requirements)

2. **Configure Environment Variables**
   In the Render dashboard under your web service settings:
   ```
   NODE_ENV=production
   CORS_ORIGIN=https://your-frontend-domain.vercel.app
   OPENROUTER_API_KEY=your-openrouter-api-key-here
   OPENROUTER_MODEL=openrouter/auto
   ```

3. **Set Up Persistent Storage for SQLite**
   - In the Render dashboard, go to your web service settings
   - Under "Disks" section, add a new disk:
     - **Mount Path**: `/var/data`
     - **Size**: 1GB (adjust as needed)
   - Add environment variable:
     ```
     RENDER_DISK_PATH=/var/data
     ```

4. **Deploy**
   - Click "Create Web Service"
   - Wait for the build and deployment to complete

### Deploying to Vercel (Frontend)

1. **Create a new Project on Vercel**
   - Go to https://vercel.com/new
   - Import your GitHub repository
   - Set the following configuration:
     - **Framework Preset**: Vite
     - **Root Directory**: `/client`
     - **Build Command**: `npm run build`
     - **Output Directory**: `dist`

2. **Configure Environment Variables**
   In the Vercel dashboard under your project settings:
   ```
   VITE_API_BASE_URL=https://your-backend-domain.onrender.com/api
   ```

3. **Deploy**
   - Click "Deploy"
   - Wait for the build and deployment to complete

### Running Database Migrations and Seeding in Production

After deploying the backend, you need to run initial migrations and seed the database:

1. **Run Initial Migration**
   ```bash
   # Using Render Shell (in Render dashboard)
   # First generate Prisma Client
   npm run db:generate --workspace=server
   
   # Then deploy migrations (use migrate deploy, NOT migrate dev)
   npx prisma migrate deploy --schema server/prisma/schema.prisma

   # Or using Render CLI
   render ssh --service-id=<your-service-id>
   cd /opt/render/project/src/server
   npx prisma generate
   npx prisma migrate deploy
   ```

2. **Seed Initial Data**
   ```bash
   # Using Render Shell
   npm run db:seed --workspace=server

   # Or using Render CLI
   render ssh --service-id=<your-service-id>
   cd /opt/render/project/src/server
   node prisma/seed.js
   ```

**Important Notes:**
- Always use `prisma migrate deploy` for production, not `prisma migrate dev`
- `prisma migrate deploy` applies already-committed migrations to production
- `prisma migrate dev` is only for development environments
- Prisma Client must be generated before running migrations

## Demo Workflow

1. **Enquiry in Pidgin / Yoruba-English**: Paste `"I wan buy 3 carton of Indomie, I go transfer money tomorrow."` in the **AI Assistant** tab—or try **Customer Storefront Chat** from the top navbar.
   - With `OPENROUTER_API_KEY` configured in `server/.env`, Ojaivo calls `searchInventory("indomie")` via OpenRouter (`google/gemini-2.5-flash` by default), generates a persistent quotation (`3 x ₦9,200 = ₦27,600`), and drafts a WhatsApp-ready reply.
   - Without an OpenRouter API key, use the **Manual Quotation Builder** directly below (or the **Quick Item Request** basket in **Customer Storefront Chat**) to search `"indomie"` and generate the exact same backend-verified quotation.
2. **Copy or Send Reply & Review Quotation**: Use **Copy Reply** or **Send via WhatsApp** on the drafted reply, and inspect stock availability in **Quotation Preview**.
3. **Approve as Credit**: Enter customer name (optional), select **CREDIT (Pay Later)**, and click **Approve & Deduct Stock**.
4. **Verify Stock Deduction & Low-Stock Alert**: `1 Carton Indomie Bellefull` drops from `8` to `5` (hitting its `lowStockLimit` of `5`), automatically triggering a low-stock alert in the dashboard header and Inventory tab.
5. **Inspect Credit Ledger & Settle Debt**: Open **Orders & Credit**, view the `CREDIT` order, and click **Mark Paid** when the customer transfers payment to watch **Outstanding Credit** drop to `₦0`.
6. **Restock Product**: Open **Inventory**, click **Restock** on `1 Carton Indomie Bellefull`, add stock, and confirm the new quantity and `RESTOCK` audit entry in **Stock History**.
