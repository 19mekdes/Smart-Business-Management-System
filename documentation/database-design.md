# Smart Business Management System — Multi-Tenant Database Design

## 1. Architecture Overview

The Smart Business Management System uses a **shared-database, shared-schema multi-tenant PostgreSQL architecture** managed with **Prisma ORM 7** (`@prisma/adapter-pg`).

- **Tenant Root:** `Shop` (`shops`)
- **Supported Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Multi-Branch Exclusion:** There is no `Branch` table, `branchId`, `activeBranchId`, or multi-branch reporting. Each registered shop operates as an independent tenant.
- **Database-Level Isolation:** Every tenant-owned record carries `shopId` and uses **compound unique constraints** (`@@unique([id, shopId])`) paired with **composite foreign keys** (`fields: [childFkId, shopId], references: [id, shopId]`), preventing cross-shop links at the PostgreSQL constraint layer.

---

## 2. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    Shop ||--o{ User : "employs"
    Shop ||--o{ Category : "defines"
    Shop ||--o{ Product : "owns"
    Shop ||--o{ Supplier : "registers"
    Shop ||--o{ Inventory : "tracks"
    Shop ||--o{ Purchase : "records"
    Shop ||--o{ Sale : "processes"
    Shop ||--o{ Return : "handles"
    Shop ||--o{ StockAlert : "triggers"
    Shop ||--o{ AuditLog : "logs"

    Category ||--o{ Product : "categorizes"
    Product ||--|| Inventory : "has current stock"
    Product ||--o{ PurchaseItem : "purchased in"
    Product ||--o{ InventoryBatch : "stocked in batches"
    Product ||--o{ SaleItem : "sold in"
    Product ||--o{ ReturnItem : "returned in"
    Product ||--o{ StockAlert : "triggers"

    Supplier ||--o{ Purchase : "supplies"
    User ||--o{ Purchase : "creates"
    User ||--o{ Sale : "processes"
    User ||--o{ Return : "processes"
    User ||--o{ AuditLog : "performs"

    Purchase ||--o{ PurchaseItem : "contains"
    PurchaseItem ||--|| InventoryBatch : "creates FIFO batch"

    Sale ||--o{ SaleItem : "contains"
    Sale ||--o{ Payment : "paid by"
    Sale ||--o{ Return : "referenced by"

    SaleItem ||--o{ BatchConsumption : "consumes FIFO"
    InventoryBatch ||--o{ BatchConsumption : "allocated to"

    Return ||--o{ ReturnItem : "contains"
```

---

## 3. Table Summary (17 Tables)

| # | Prisma Model | PostgreSQL Table | Purpose |
|---|--------------|------------------|---------|
| 1 | `Shop` | `shops` | Tenant root representing each independent business |
| 2 | `User` | `users` | Shop owners, managers, and cashiers (`OWNER`, `MANAGER`, `CASHIER`) |
| 3 | `Category` | `categories` | Shop-specific product categories |
| 4 | `Product` | `products` | Shop-specific product catalog, SKU, selling price, and minimum stock threshold |
| 5 | `Supplier` | `suppliers` | Shop-specific product suppliers |
| 6 | `Inventory` | `inventories` | Current available stock quantity (1-to-1 with `Product`) |
| 7 | `Purchase` | `purchases` | Supplier stock purchase headers |
| 8 | `PurchaseItem` | `purchase_items` | Individual purchased line items and unit costs |
| 9 | `InventoryBatch` | `inventory_batches` | FIFO cost layers created per `PurchaseItem` |
| 10 | `Sale` | `sales` | Customer sale headers with unique per-shop `saleNumber` |
| 11 | `SaleItem` | `sale_items` | Individual sold product line items |
| 12 | `BatchConsumption` | `batch_consumptions` | Maps each `SaleItem` to consumed `InventoryBatch` layers for COGS |
| 13 | `Payment` | `payments` | Manual cash, bank transfer, or mobile money payments per sale |
| 14 | `Return` | `returns` | Customer return headers linked to an original `Sale` |
| 15 | `ReturnItem` | `return_items` | Individual returned line items and restock policy flag |
| 16 | `StockAlert` | `stock_alerts` | Low-stock and out-of-stock alerts compared against `minimumStock` |
| 17 | `AuditLog` | `audit_logs` | Immutable shop-scoped action history by users |

---

## 4. Additional Fields Added for Data Integrity

- `shopId` on child tables (`PurchaseItem`, `SaleItem`, `BatchConsumption`, `Payment`, `ReturnItem`): enables PostgreSQL composite foreign keys `(entityId, shopId)` so child rows can never reference parent rows or products from another shop.
- `createdAt` / `updatedAt` on `Return`: provides audit timestamps for return creation and status updates.
- `restock` (`Boolean`, default `true`) on `ReturnItem`: captures whether returned units should be returned to available inventory per shop return policy (e.g., resellable vs. damaged).
- `resolvedAt` (`DateTime?`) on `StockAlert`: records when an active alert is resolved after restocking.

---

## 5. Commands for Setup & Migration

```bash
cd backend

# 1. Validate schema
npm run prisma:validate

# 2. Generate Prisma Client
npm run prisma:generate

# 3. Create & apply initial PostgreSQL migration (after setting DATABASE_URL in .env)
npx prisma migrate dev --name init

# 4. Seed development data (2 independent shops)
npm run prisma:seed

# 5. Verify multi-tenant query & foreign-key isolation
npm run db:verify-isolation
```
