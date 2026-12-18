# KasuwaAgent — Development & Agent Log

This log documents genuine interactions, architectural decisions, implementation phases, errors encountered, and fixes verified during the build of **KasuwaAgent**.

---

## Prompt & Scope

- **Primary Prompt**: Build a functional, mobile-first full-stack prototype called **KasuwaAgent** — an AI Sales and Inventory Assistant for small business owners in Kwara markets (Mandate Market and Oja Oba, Ilorin), supporting English, Nigerian Pidgin, and Yoruba-mixed English customer enquiries, persistent quotations, explicit vendor order approval (`PAID` / `CREDIT`), atomic inventory deductions, low-stock alerts, complete inventory CRUD, and manual fallback mode.
- **Execution Constraint**: Work in clear sequential phases (Phase 1 through Phase 8), verifying builds, migrations, and tests after each phase without fabricating unverified results.

---

## Phases & Features Implemented

### Phase 1 — Environment Inspection & Monorepo Setup
- Inspected local runtime: Node.js `v24.19.0`, npm `11.17.0`.
- Checked shell environment: confirmed `GEMINI_API_KEY` was not set in the local environment.
- Created monorepo structure under `kasuwa-agent/` with npm workspaces (`client` and `server`), `.gitignore`, `.env.example`, `server/.env`, and TypeScript configurations.

### Phase 2 — Database Schema, Migrations & Seeding
- Authored `server/prisma/schema.prisma` using SQLite and integer Naira amounts (`Int` fields for `priceNaira`, `unitPrice`, `subtotal`, `totalAmount`, `grandTotal`).
- Defined models: `Product`, `Customer`, `Order`, `OrderItem`, `Quotation`, `QuotationItem`, `AgentLog`, and `StockMovement` with foreign keys, indexes, and unique constraints (`Order.idempotencyKey`, `Order.quotationId`, `Product.name`).
- Implemented `server/prisma/seed.ts` with the 6 initial Mandate Market / Oja Oba products and English/Pidgin/Yoruba aliases (`iresi`, `ororo`, `ewa oloyin`, `indomie`, `peak`, `semo`), plus initial `RESTOCK` entries in `StockMovement`.
- Ran `prisma generate`, applied migration `20261218120030_init`, and seeded `server/prisma/dev.db` (`6` products).

### Phase 3 — Express API & Core Business Logic
- Built centralized config (`env.ts`, `prisma.ts`), Zod input validation (`validate.ts`), typed error classes (`errors.ts`), and sanitized error middleware (`errorHandler.ts`) that avoids exposing stack traces or credentials.
- Implemented `inventoryService.ts`: alias-aware `searchInventory`, `getLowStockAlerts`, `createProduct`, `updateProduct` (logging `ADJUSTMENT` movements), `updateProductPrice`, `restockProduct` (logging `RESTOCK` movements), and `listStockMovements`.
- Implemented `quotationService.ts`: persistent `Quotation` and `QuotationItem` records, backend-only price & subtotal calculation, per-item availability status, expiry handling, and rejection.
- Implemented `orderService.ts`: atomic `$transaction` order creation, conditional stock decrement (`stockQty: { gte: quantity }`) to prevent negative stock and concurrent overselling, `idempotencyKey` replay protection, quotation revalidation before approval, and duplicate `markOrderPaid` prevention.
- Implemented `dashboardService.ts`: live SQLite aggregations for today's sales, paid vs. credit today, weekly sales, outstanding credit, best-selling products, low-stock alerts, and unified recent business activity.

### Phase 4 — OpenRouter AI Function Calling (`openai` SDK)
- Initially implemented AI tool calling with `@google/genai`, then migrated the backend AI layer to **OpenRouter** (`https://openrouter.ai/api/v1`) via the `openai` SDK (`server/src/services/ai/openrouterService.ts`), reading `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (default `google/gemini-2.5-flash`), and `OPENROUTER_TIMEOUT_MS` exclusively on the backend (`server/src/config/env.ts`).
- Declared OpenAI-compatible `ChatCompletionTool` definitions (`TOOL_DEFINITIONS`) for `searchInventory`, `getLowStockAlerts`, and `getBusinessSummary`, executing multi-turn tool calls before parsing strict JSON responses (`intent`, `needsClarification`, `clarificationReason`, `requestedItems`, `whatsappReply`, `notes`).
- Added strict error classification (`MISSING_API_KEY`, `INVALID_API_KEY`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `MODEL_UNSUPPORTED`, `NETWORK_ERROR`, `AI_TIMEOUT`, `AI_ERROR`) with no blind retry loops, and logged all interactions in `AgentLog`.

### Phases 5, 6 & 7 — Mobile-First React Frontend, Customer Storefront Chat & WhatsApp Actions
- Built responsive Tailwind CSS v4 + Lucide React UI in `client/src/`:
  - `DashboardHeader` with top-navbar switcher between **Vendor Dashboard** and **Customer Storefront Chat**, live AI status indicator, "Verify AI" action, and 4 KPI cards.
  - `AiAssistantPanel` with optional customer name, quick test message chips, tool activity log, `WhatsappReplyActions` (`Copy Reply` + green `Send via WhatsApp` `https://wa.me/?text=...` button), and error banners.
  - `CustomerStorefrontChat` providing a customer-facing storefront chat interface in English, Nigerian Pidgin, and Yoruba-mixed English that forwards generated quotations to the vendor for approval, plus a **Quick Item Request** basket fallback when OpenRouter AI is unavailable.
  - `ManualQuotationPanel` fallback for creating backend-calculated quotations when OpenRouter API access is unavailable.
  - `QuotationPreviewCard` preserving active quotations across tabs, displaying insufficient-stock warnings, including `WhatsappReplyActions` (`Copy Reply` + green `Send via WhatsApp`), requiring explicit vendor `PAID` vs `CREDIT` selection, and confirming order creation.
  - `InventorySection` supporting search/filtering, adding products, restocking, confirmed price edits, confirmed product/stock adjustments, and viewing the `StockMovement` audit log.
  - `OrdersLedgerSection` with `PAID` / `CREDIT` filters and confirmed credit settlement (`Mark Paid`).
  - `BusinessInsights` showing best sellers, low-stock alerts, and live business activity.

### Phase 8 — Test Verification & Documentation Sync
- Updated `server/src/tests/kasuwa.test.ts` for `openrouterService` (`OpenRouterLikeClient` mock & OpenRouter error classifications) and verified all 11 backend integration tests pass (`npm test`) and both workspaces build cleanly (`npm run build`).

---

## Errors Encountered & How They Were Fixed

1. **Sandboxed `npm install` Network Hang**
   - **Symptom**: Initial `npm install` inside the sandboxed terminal hung without output because outbound network access to `registry.npmjs.org` is disabled in standard sandbox mode.
   - **Resolution**: Cancelled the hung task and re-ran `npm install --no-audit --no-fund --loglevel http` outside the sandbox (`BypassSandbox: true`), successfully installing all 320 workspace packages.

2. **Client TypeScript Build Error on `import.meta.env`**
   - **Symptom**: `tsc -b --noEmit` failed with `src/services/api.ts:13:31 - error TS2339: Property 'env' does not exist on type 'ImportMeta'.`
   - **Resolution**: Created `client/src/vite-env.d.ts` with `/// <reference types="vite/client" />`. Re-ran `npm run typecheck --workspace=client && npm run build --workspace=client`, which passed and produced `client/dist/`.

3. **Inventory Ambiguity Scoring Bug Caught in Integration Tests**
   - **Symptom**: Test #5 (`searchInventory('bag')`) returned `ambiguous: false` even though both `50kg Mama Gold Rice` (`50kg bag`) and `Golden Penny Semovita 5kg` (`5kg bag`) share the unit `bag`.
   - **Investigation**: `searchInventory` summed `+50` for *every* matching alias on a product; Mama Gold Rice matched both `'bag of rice'` and `'bag rice'`, inflating its score past `100` and suppressing the `topScore < 100` ambiguity check while Semovita only scored `+10` on unit token match.
   - **Fix**: Updated `searchInventory` in `server/src/services/inventory/inventoryService.ts` to score exact name/alias matches separately from substring/unit matches, added `+45` for `normUnit.includes(normalizedQuery)`, and marked queries ambiguous whenever multiple products score within `40%` of the top match and the top match is not an exact product name or alias.

4. **Supertest Ephemeral Port Binding (`EPERM 127.0.0.1`) in Sandbox**
   - **Symptom**: Running `vitest` inside the restricted sandbox caused `supertest` HTTP assertions to fail with `connect EPERM 127.0.0.1:<port>`.
   - **Resolution**: Re-ran the schema push and `vitest run` with port-binding permission (`BypassSandbox: true`), resulting in all 11 integration test suites passing against `server/prisma/test.db`.
