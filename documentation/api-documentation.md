# Smart Business Management System — Complete Backend API Documentation

**For:** Frontend Engineering Team  
**Base URL:** `http://localhost:5000/api/v1`  
**Interactive Swagger UI:** `http://localhost:5000/api-docs`  
**OpenAPI Specification JSON:** `http://localhost:5000/api-docs.json`  
**Architecture:** Multi-tenant REST API (Node.js + Express + TypeScript + PostgreSQL + Prisma ORM 7)

---

## Table of Contents

1. [Frontend Integration Rules & Conventions](#1-frontend-integration-rules--conventions)
2. [Seeded Development Accounts](#2-seeded-development-accounts)
3. [Role-Based Access Control (RBAC) Summary](#3-role-based-access-control-rbac-summary)
4. [Health Check](#4-health-check)
5. [Authentication Module](#5-authentication-module)
6. [Shop Management Module](#6-shop-management-module)
7. [User / Employee Management Module](#7-user--employee-management-module)
8. [Category Management Module](#8-category-management-module)
9. [Product Management Module](#9-product-management-module)
10. [Supplier Management Module](#10-supplier-management-module)
11. [Purchase Management Module](#11-purchase-management-module)
12. [Inventory Management Module](#12-inventory-management-module)
13. [Sales Management Module](#13-sales-management-module)
14. [Payment Management Module](#14-payment-management-module)
15. [Returns Management Module](#15-returns-management-module)
16. [Stock Alerts Management Module](#16-stock-alerts-management-module)
17. [Reports & Analytics Module](#17-reports--analytics-module)
18. [Enums Quick Reference](#18-enums-quick-reference)

---

## 1. Frontend Integration Rules & Conventions

### Authentication Header
All endpoints (except `GET /health`, `POST /auth/register`, and `POST /auth/login`) require a JWT Bearer token:
```http
Authorization: Bearer <jwt_token>
```

### Multi-Tenant Security (CRITICAL)
- **Never send `shopId`** in request bodies or query parameters. All request/query schemas use strict validation and will reject unknown fields (including `shopId`) with `400 Bad Request`.
- The backend extracts `shopId` strictly from the authenticated JWT/user record (`req.user.shopId`).
- Cross-tenant resource IDs return `404 Not Found` (or `403 Forbidden` for same-shop role/ownership denials).

### Backend Financial & Inventory Authority
- Never compute/submit financial totals (`subtotal`, `totalAmount`, `totalCogs`, `profit`, `totalRefund`) or `unitPrice` from the frontend on sales or returns—strict `.strict()` validation rejects client-supplied totals. The backend calculates everything using PostgreSQL + `Prisma.Decimal`.
- Creating or updating a product does **not** initialize or modify inventory quantities; inventory increases only via `PATCH /purchases/:id/receive` or `RESTOCK` returns (`POST /returns`).

### Standard Response Envelopes

#### Success Response
```json
{
  "success": true,
  "message": "Operation completed successfully.",
  "data": { }
}
```

#### Validation Error (`400 Bad Request`)
```json
{
  "success": false,
  "message": "Validation failed.",
  "errors": [
    {
      "field": "email",
      "message": "Please provide a valid email address."
    }
  ]
}
```

#### Standard Error (`401`, `403`, `404`, `409`, `500`)
```json
{
  "success": false,
  "message": "Descriptive error message."
}
```

### List Pagination Wrapper Keys
Every paginated list endpoint returns `{ <listKey>: [...], pagination: { page, limit, total, totalPages } }`. Use these exact `<listKey>` property names in `data`:

| Module / Endpoint | List Array Key in `data` |
|---|---|
| `GET /users` | `data.employees` |
| `GET /categories` | `data.categories` |
| `GET /products` | `data.products` |
| `GET /suppliers` | `data.suppliers` |
| `GET /purchases` | `data.purchases` |
| `GET /inventory`, `/low-stock`, `/out-of-stock` | `data.items` |
| `GET /inventory/:productId/batches` | `data.batches` |
| `GET /inventory/movements` | `data.movements` |
| `GET /sales` | `data.sales` |
| `GET /payments` | `data.payments` |
| `GET /returns` | `data.returns` |
| `GET /stock-alerts` | `data.alerts` |
| `GET /stock-alerts/low-stock`, `/out-of-stock` | `data.items` |

---

## 2. Seeded Development Accounts

Password for all seeded accounts: **`DevPassword!2026`**

| Shop | Role | Email |
|---|---|---|
| Sunrise Mini Market (Shop A) | `OWNER` | `owner.sunrise@example.com` |
| Sunrise Mini Market (Shop A) | `MANAGER` | `manager.sunrise@example.com` |
| Sunrise Mini Market (Shop A) | `CASHIER` | `cashier.sunrise@example.com` |
| BluePeak Electronics (Shop B) | `OWNER` | `owner.bluepeak@example.com` |
| BluePeak Electronics (Shop B) | `MANAGER` | `manager.bluepeak@example.com` |
| BluePeak Electronics (Shop B) | `CASHIER` | `cashier.bluepeak@example.com` |

Postman collections are available in `backend/postman/` for all modules.

---

## 3. Role-Based Access Control (RBAC) Summary

| Module | `OWNER` | `MANAGER` | `CASHIER` |
|---|---|---|---|
| **Shop (`GET /shops/me`)** | Yes | Yes | Yes |
| **Shop (`PUT /shops/me`)** | Yes | No | No |
| **Users (Create, Update, Status)** | Yes | No | No |
| **Users (List, View)** | Yes | Yes | No |
| **Categories (List, View)** | Yes | Yes | Yes |
| **Categories (Create, Update, Delete)** | Yes | Yes | No |
| **Products (List, View)** | Yes | Yes | Yes |
| **Products (Create, Update)** | Yes | Yes | No |
| **Products (Delete, Status)** | Yes | No | No |
| **Suppliers (Create, List, View, Update)** | Yes | Yes | No |
| **Suppliers (Delete, Status)** | Yes | No | No |
| **Purchases (Create, List, View, Update, Receive)** | Yes | Yes | No |
| **Purchases (Cancel Draft)** | Yes | No | No |
| **Inventory (List, Product, Low/Out-of-Stock)** | Yes | Yes | Yes |
| **Inventory (FIFO Batches, Movements)** | Yes | Yes | No |
| **Sales (Create)** | Yes | Yes | Yes |
| **Sales (List, View, Items, Receipt)** | Yes | Yes | Own sales only |
| **Sales (Cancel)** | Yes | No | No |
| **Payments (Record)** | Yes | Yes | Own sales only |
| **Payments (List All)** | Yes | Yes | No |
| **Payments (Details, Sale History, Summary)** | Yes | Yes | Own records/sales only |
| **Returns (Create, Details, Sale Returns, Summary)** | Yes | Yes | Own sales only |
| **Returns (List All)** | Yes | Yes | No |
| **Stock Alerts (List, Details, Summary, Low/Out-of-Stock)** | Yes | Yes | Yes |
| **Stock Alerts (Acknowledge)** | Yes | Yes | No |
| **Reports (`profit-loss`)** | Yes | No | No |
| **Reports (`dashboard`, `sales`, `purchases`, `payments`, `returns`)** | Yes | Yes | No |
| **Reports (`inventory`, `stock-alerts`)** | Yes | Yes | Yes |

---

## 4. Health Check

### `GET /health`
Public endpoint to verify API and PostgreSQL database availability.

- **Success `200`:** Note that `/health` returns a top-level status JSON (not `{ success, data }`):
```json
{
  "status": "ok",
  "service": "smart-business-management-system-api",
  "database": "connected",
  "environment": "development"
}
```
- **Error `503`:** `{ "status": "error", "database": "disconnected", ... }`

---

## 5. Authentication Module

Base route: `/api/v1/auth`

### `POST /auth/register`
Registers a new independent shop and creates its initial `OWNER` user in one transaction.
- **Auth:** Public
- **Body:**
```json
{
  "shopName": "Mekdes Mini Market",
  "ownerName": "Abebe Kebede",
  "email": "owner@example.com",
  "password": "StrongPassword123",
  "phone": "0912345678",
  "address": "Bahir Dar, Ethiopia"
}
```
  - `password`: min 8 chars, at least 1 uppercase, 1 lowercase, 1 digit.
  - `address`: optional (max 500 chars).
- **Success `201`:** `{ success: true, message, data: { token, user, shop } }`
- **Errors:** `400` validation, `409` email already exists.

### `POST /auth/login`
Authenticates an active user inside an active shop. Returns `403` if user or shop account is `INACTIVE`/`SUSPENDED`.
- **Auth:** Public
- **Body:** `{ "email": "owner@example.com", "password": "StrongPassword123" }`
- **Success `200`:** `{ success: true, message, data: { token, user, shop } }`
- **Errors:** `400` validation, `401` invalid credentials, `403` inactive account/shop.

### `GET /auth/me`
Returns the currently authenticated user and shop.
- **Auth:** Bearer token (`OWNER`, `MANAGER`, `CASHIER`)
- **Success `200`:** `{ success: true, message, data: { user, shop } }`

---

## 6. Shop Management Module

Base route: `/api/v1/shops`

### `GET /shops/me`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Success `200`:** `data` contains `{ id, shopName, email, phone, address, status, createdAt, updatedAt }`.

### `PUT /shops/me`
- **Roles:** `OWNER` only (`403` otherwise)
- **Body:** `{ "shopName": "...", "email": "...", "phone": "...", "address": "..." | null }` (`address` optional)
- **Success `200`:** Updated shop object in `data`.
- **Errors:** `400`, `403`, `409` duplicate shop email.

---

## 7. User / Employee Management Module

Base route: `/api/v1/users`

### `POST /users`
Creates a `MANAGER` or `CASHIER` in the authenticated shop. (`OWNER` cannot be created via this endpoint.)
- **Roles:** `OWNER` only
- **Body:**
```json
{
  "fullName": "Abebe Kebede",
  "email": "cashier@example.com",
  "password": "Employee123",
  "phone": "0912345678",
  "role": "CASHIER"
}
```
  - `phone` optional; `role` must be `MANAGER` or `CASHIER`.
- **Success `201`:** Safe employee object (`password` never returned).

### `GET /users`
- **Roles:** `OWNER`, `MANAGER`
- **Query Params:** `page` (default `1`), `limit` (default `10`, max `100`), `search` (name/email), `role` (`OWNER` | `MANAGER` | `CASHIER`), `status` (`ACTIVE` | `INACTIVE`)
- **Success `200`:** `data: { employees: [...], pagination: { page, limit, total, totalPages } }`

### `GET /users/:id`
- **Roles:** `OWNER`, `MANAGER`
- **Success `200`:** Safe employee object (`404` if not in shop).

### `PUT /users/:id`
Updates employee profile or role (`MANAGER` | `CASHIER`). Cannot modify the authenticated `OWNER` account.
- **Roles:** `OWNER` only
- **Body:** `{ "fullName"?, "email"?, "phone"?: string | null, "role"?: "MANAGER" | "CASHIER" }` (at least 1 field required).
- **Success `200`:** Updated safe employee object.

### `PATCH /users/:id/status`
Activates or deactivates an employee (cannot deactivate self). Inactive users are blocked on login and protected routes.
- **Roles:** `OWNER` only
- **Body:** `{ "status": "ACTIVE" | "INACTIVE" }`
- **Success `200`:** Updated safe employee object.

---

## 8. Category Management Module

Base route: `/api/v1/categories`

### `POST /categories`
- **Roles:** `OWNER`, `MANAGER`
- **Body:** `{ "name": "Beverages", "description": "Cold drinks" | null }` (`description` optional; duplicate name in same shop returns `409`).
- **Success `201`:** Category object `{ id, shopId, name, description, createdAt, updatedAt }`.

### `GET /categories`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page` (default `1`), `limit` (default `20`, max `100`), `search`
- **Success `200`:** `data: { categories: [...], pagination }`

### `GET /categories/:id`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Success `200`:** Category object (`404` cross-shop/missing).

### `PUT /categories/:id`
- **Roles:** `OWNER`, `MANAGER`
- **Body:** `{ "name"?, "description"?: string | null }` (at least 1 field required).
- **Success `200`:** Updated category object.

### `DELETE /categories/:id`
- **Roles:** `OWNER`, `MANAGER`
- **Success `200`:** Deletes category (`409 Conflict` if products are associated with it).

---

## 9. Product Management Module

Base route: `/api/v1/products`

### `POST /products`
Creates a product without initializing inventory.
- **Roles:** `OWNER`, `MANAGER`
- **Body:**
```json
{
  "categoryId": "CATEGORY_UUID",
  "name": "Bottled Water 1L",
  "sku": "WATER-1L",
  "barcode": "123456789012",
  "description": "Purified bottled water",
  "unit": "bottle",
  "purchasePrice": 15.0,
  "sellingPrice": 25.0,
  "minimumStock": 10,
  "status": "ACTIVE"
}
```
  - Required: `categoryId` (must belong to same shop), `name`, `sku` (unique per shop), `sellingPrice` (`> 0`).
  - Defaults: `unit = "pcs"`, `purchasePrice = 0` (`>= 0`), `minimumStock = 0` (`>= 0` int), `status = "ACTIVE"` (`ACTIVE` | `INACTIVE`).
- **Success `201`:** Product DTO with nested `{ id, name }` category.

### `GET /products`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (name, SKU, or barcode), `categoryId`, `status` (`ACTIVE` | `INACTIVE` | `DISCONTINUED`), `sortBy` (`name` | `createdAt` | `sellingPrice`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { products: [...], pagination }`

### `GET /products/:id`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Success `200`:** Product DTO.

### `PUT /products/:id`
If `minimumStock` changes for a product that has an `Inventory` record, active stock alerts are automatically synced atomically.
- **Roles:** `OWNER`, `MANAGER`
- **Body:** Any updatable product fields except `status` (use `PATCH /:id/status` for status).
- **Success `200`:** Updated Product DTO.

### `DELETE /products/:id`
- **Roles:** `OWNER` only
- **Success `200`:** Deletes product (`409 Conflict` if referenced by inventory, batches, purchases, sales, or returns).

### `PATCH /products/:id/status`
- **Roles:** `OWNER` only
- **Body:** `{ "status": "ACTIVE" | "INACTIVE" }` (Inactive products cannot be purchased or sold in new transactions).
- **Success `200`:** Updated Product DTO.

---

## 10. Supplier Management Module

Base route: `/api/v1/suppliers`

### `POST /suppliers`
- **Roles:** `OWNER`, `MANAGER`
- **Body:**
```json
{
  "name": "ABC Trading",
  "contactPerson": "Abebe Kebede",
  "email": "abc@example.com",
  "phone": "+251911223344",
  "alternativePhone": "+251922334455",
  "address": "Bahir Dar, Ethiopia",
  "description": "Wholesale supplier"
}
```
  - Required: `name`, `phone`. Others optional/nullable.
- **Success `201`:** Supplier DTO.

### `GET /suppliers`
- **Roles:** `OWNER`, `MANAGER`
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (name, phone, email), `status` (`ACTIVE` | `INACTIVE`), `sortBy` (`name` | `createdAt`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { suppliers: [...], pagination }`

### `GET /suppliers/:id`
- **Roles:** `OWNER`, `MANAGER`
- **Success `200`:** Supplier DTO.

### `PUT /suppliers/:id`
- **Roles:** `OWNER`, `MANAGER`
- **Body:** `{ name?, contactPerson?, email?, phone?, alternativePhone?, address?, description? }` (cannot modify `status`).
- **Success `200`:** Updated Supplier DTO.

### `DELETE /suppliers/:id`
- **Roles:** `OWNER` only (`409 Conflict` if linked to purchases).

### `PATCH /suppliers/:id/status`
- **Roles:** `OWNER` only
- **Body:** `{ "status": "ACTIVE" | "INACTIVE" }`

---

## 11. Purchase Management Module

Base route: `/api/v1/purchases`

### `POST /purchases`
Creates a `DRAFT` purchase (does **not** increase inventory yet). Subtotals and `totalAmount` are calculated by the backend.
- **Roles:** `OWNER`, `MANAGER`
- **Body:**
```json
{
  "supplierId": "SUPPLIER_UUID",
  "purchaseDate": "2026-12-14",
  "referenceNumber": "PUR-001",
  "items": [
    { "productId": "PRODUCT_UUID_1", "quantity": 20, "unitCost": 45 },
    { "productId": "PRODUCT_UUID_2", "quantity": 10, "unitCost": 80 }
  ]
}
```
  - `purchaseDate` optional ISO date string; `quantity` integer `>= 1`; `unitCost > 0`.
- **Success `201`:** Full Purchase DTO `{ id, referenceNumber, purchaseDate, totalAmount, status: "DRAFT", receivedAt, supplier, user, items: [...] }`.

### `GET /purchases`
- **Roles:** `OWNER`, `MANAGER`
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (referenceNumber), `supplierId`, `status` (`DRAFT` | `PENDING` | `RECEIVED` | `CANCELLED`), `startDate`, `endDate`, `sortBy` (`purchaseDate` | `createdAt`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { purchases: [...], pagination }`

### `GET /purchases/:id`
- **Roles:** `OWNER`, `MANAGER`
- **Success `200`:** Purchase DTO.

### `PUT /purchases/:id`
Updates a `DRAFT` purchase (`409 Conflict` if already `RECEIVED` or `CANCELLED`).
- **Roles:** `OWNER`, `MANAGER`
- **Body:** `{ supplierId?, purchaseDate?, referenceNumber?, items? }` (at least 1 field required).

### `PATCH /purchases/:id/receive`
Transitions `DRAFT -> RECEIVED` atomically, creates one `InventoryBatch` per purchase item, increments `Inventory.quantity`, records `PURCHASE_RECEIVED` `InventoryMovement`s, and syncs `StockAlert`s. Duplicate receive calls return `409 Conflict`.
- **Roles:** `OWNER`, `MANAGER`
- **Body:** None required.
- **Success `200`:** Updated Purchase DTO (`status: "RECEIVED"`).

### `PATCH /purchases/:id/cancel`
Cancels a `DRAFT` purchase (`DRAFT -> CANCELLED`). `RECEIVED` purchases cannot be cancelled (`409`).
- **Roles:** `OWNER` only
- **Success `200`:** Updated Purchase DTO (`status: "CANCELLED"`).

---

## 12. Inventory Management Module

Base route: `/api/v1/inventory` (Read-only inspection endpoints)

### `GET /inventory`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (name/SKU), `categoryId`, `stockStatus` (`IN_STOCK` | `LOW_STOCK` | `OUT_OF_STOCK`), `sortBy` (`name` | `quantity` | `updatedAt`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { items: [{ inventoryId, productId, productName, sku, unit, category, availableQuantity, minimumStock, stockStatus, lastUpdatedAt }], pagination }`

### `GET /inventory/low-stock`
Lists products where `availableQuantity <= minimumStock`.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page`, `limit`, `search`
- **Success `200`:** `data: { items: [...], pagination }`

### `GET /inventory/out-of-stock`
Lists products where `availableQuantity = 0`.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page`, `limit`, `search`
- **Success `200`:** `data: { items: [...], pagination }`

### `GET /inventory/movements`
Audit trail of inventory changes (`PURCHASE_RECEIVED`, `SALE`, `RETURN`, `ADJUSTMENT` — plus `SALE_CANCELLED` returned in history rows).
- **Roles:** `OWNER`, `MANAGER`
- **Query Params:** `page`, `limit`, `productId`, `movementType` (`PURCHASE_RECEIVED` | `SALE` | `RETURN` | `ADJUSTMENT`), `startDate`, `endDate`, `order` (`asc` | `desc`)
- **Success `200`:** `data: { movements: [{ id, product, movementType, quantityChange, previousQuantity, newQuantity, referenceId, notes, movementDate, user }], pagination }`

### `GET /inventory/:productId`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Success `200`:** `{ inventoryId, product, currentQuantity, availableQuantity, availableBatchQuantity, minimumStock, stockStatus, updatedAt }`

### `GET /inventory/:productId/batches`
Returns FIFO batches (oldest first by default).
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `page`, `limit`, `status` (`AVAILABLE` | `EXHAUSTED` | `ALL`), `includeExhausted` (`"true"` | `"false"`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { batches: [{ batchId, productId, purchaseId, purchaseReference, purchaseDate, quantityReceived, remainingQuantity, unitCost, receivedAt, batchStatus }], pagination }`

---

## 13. Sales Management Module

Base route: `/api/v1/sales` (also hosts nested payment & return history routes under `/:saleId/...`)

### `POST /sales`
Processes a POS sale atomically: uses `Product.sellingPrice` from DB, consumes FIFO `InventoryBatch`es, creates `BatchConsumption` records, computes `totalAmount`, `totalCogs`, and `profit` via `Prisma.Decimal`, writes `SALE` `InventoryMovement`s, and syncs `StockAlert`s.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Body:**
```json
{
  "items": [
    { "productId": "PRODUCT_UUID", "quantity": 7 }
  ],
  "notes": "Customer purchase"
}
```
  - `notes`: optional/nullable. Initial `status = "COMPLETED"`, `paymentStatus = "UNPAID"`.
- **Success `201`:** Full `SaleDetailDto` (`id, saleNumber, saleDate, subtotal, discount, totalAmount, totalCogs, profit, status, cashier, items: [{ id, productId, product, quantity, unitPrice, subtotal, fifoCost, batchConsumptions }]`).
- **Errors:** `400` validation, `404` product not found, `409` insufficient stock or inactive product.

### `GET /sales`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (**Cashier sees own sales only**; passing another `userId` returns `403`).
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (`saleNumber`), `status` (`COMPLETED` | `PARTIAL` | `CANCELLED` | `REFUNDED`), `userId`, `startDate`, `endDate`, `sortBy` (`saleDate` | `createdAt`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { sales: [...], pagination }`

### `GET /sales/:id`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only -> `403` otherwise)
- **Success `200`:** `SaleDetailDto`

### `GET /sales/:id/items`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only)
- **Success `200`:** `data: { saleId, saleNumber, items: [...] }`

### `GET /sales/:id/receipt`
Structured receipt payload for printing/rendering.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only)
- **Success `200`:** `data: { shop, saleId, saleNumber, saleDate, status, cashier, items, subtotal, discount, totalAmount, notes, paymentSummary: { totalPaid, balanceDue, paymentsCount, payments } }`

### `PATCH /sales/:id/cancel`
Cancels an unpaid sale with no returns (`COMPLETED -> CANCELLED`), restoring original FIFO batches, `Inventory.quantity`, `SALE_CANCELLED` movements, and `StockAlert`s. Blocked with `409` if already cancelled/refunded, if returns exist, or if `COMPLETED`/`PENDING` payments exist.
- **Roles:** `OWNER` only (`403` for Manager/Cashier)
- **Success `200`:** Updated `SaleDetailDto` (`status: "CANCELLED"`).

---

## 14. Payment Management Module

Base routes: `/api/v1/payments` and `/api/v1/sales/:saleId/payment*`

### `POST /payments`
Records a manual payment (`status = "COMPLETED"` immediately) inside a row-locked transaction, preventing overpayments (`409`) and updating `Sale.paymentStatus` (`UNPAID` -> `PARTIALLY_PAID` -> `PAID`). Blocked on `CANCELLED`/`REFUNDED` sales (`409`).
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (**Cashier can only record payments for own sales**, `403` otherwise).
- **Body:**
```json
{
  "saleId": "EXISTING_SALE_UUID",
  "amount": 300,
  "paymentMethod": "CASH",
  "referenceNumber": null,
  "notes": "First partial payment",
  "paymentDate": "2026-12-14T10:00:00.000Z"
}
```
  - `amount`: `> 0`, max 2 decimal places.
  - `paymentMethod`: `CASH` | `BANK_TRANSFER` | `MOBILE_MONEY` | `OTHER`.
  - `referenceNumber`, `notes`, `paymentDate`: optional.
- **Success `201`:** `data: { payment: PaymentDto, summary: SalePaymentSummaryDto }`

### `GET /payments`
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (`referenceNumber` or `saleNumber`), `saleId`, `paymentMethod`, `status` (`COMPLETED` | `PENDING` | `FAILED` | `VOIDED` | `REFUNDED`), `startDate`, `endDate`, `sortBy` (`paymentDate` | `createdAt` | `amount`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { payments: [...], pagination }`

### `GET /payments/:id`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own recorded payments only)
- **Success `200`:** `PaymentDto`

### `GET /sales/:saleId/payments`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only)
- **Success `200`:** `data: { summary: SalePaymentSummaryDto, payments: PaymentDto[] }`

### `GET /sales/:saleId/payment-summary`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only)
- **Success `200`:**
```json
{
  "saleId": "UUID",
  "saleNumber": "SALE-20261214-ABC123",
  "saleStatus": "COMPLETED",
  "totalAmount": 1000,
  "paidAmount": 300,
  "outstandingAmount": 700,
  "paymentStatus": "PARTIALLY_PAID",
  "completedPaymentsCount": 1
}
```

---

## 15. Returns Management Module

Base routes: `/api/v1/returns` and `/api/v1/sales/:saleId/return*`

### `POST /returns`
Processes a partial or full return on an eligible sale inside a row-locked transaction:
- Uses historical `SaleItem.unitPrice` (never current `Product.sellingPrice`).
- Rejects excess return quantities (`409`), cancelled/fully-refunded sales (`409`), and duplicate `saleItemId`s (`400`).
- `RESTOCK` items restore original FIFO `InventoryBatch.remainingQuantity`, `Inventory.quantity`, create `RETURN` `InventoryMovement`, and sync `StockAlert`s.
- `DAMAGED` items are recorded with FIFO cost & audit log without increasing sellable inventory or batches.
- Monetary refund (`totalRefund`) is capped at `(completed payments - prior refunds)`; when `> 0`, creates a `Payment` record with `status: "REFUNDED"` while keeping original `COMPLETED` payments intact.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only -> `403` otherwise).
- **Body:**
```json
{
  "saleId": "EXISTING_SALE_UUID",
  "reason": "Customer returned damaged packaging",
  "refundMethod": "CASH",
  "refundReference": "REF-001",
  "items": [
    {
      "saleItemId": "SALE_ITEM_UUID_1",
      "quantity": 2,
      "disposition": "RESTOCK",
      "notes": "Product inspected and accepted"
    },
    {
      "saleItemId": "SALE_ITEM_UUID_2",
      "quantity": 1,
      "disposition": "DAMAGED",
      "notes": "Product cannot be resold"
    }
  ]
}
```
  - `returnDate`, `refundMethod` (defaults to sale's latest completed payment method or `CASH`), `refundReference`, and item `notes` are optional.
- **Success `201`:** Full `ReturnDetailDto` (`id, returnNumber, returnDate, reason, totalReturnAmount, totalRefund, totalFifoCost, status, sale, processedBy, items: [{ ..., batchAllocations }], payments`).

### `GET /returns`
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `page` (`1`), `limit` (`10`), `search` (`returnNumber`, `reason`, `saleNumber`), `saleId`, `status` (`PENDING` | `APPROVED` | `COMPLETED` | `REJECTED`), `disposition` (`RESTOCK` | `DAMAGED`), `startDate`, `endDate`, `sortBy` (`returnDate` | `createdAt` | `totalRefund`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { returns: [...], pagination }`

### `GET /returns/:id`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales' returns only)
- **Success `200`:** `ReturnDetailDto`

### `GET /sales/:saleId/returns`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only)
- **Success `200`:** `data: { summary: SaleReturnSummaryDto, returns: ReturnDetailDto[] }`

### `GET /sales/:saleId/return-summary`
Shows per-item `soldQuantity`, `returnedQuantity`, `restockedQuantity`, `damagedQuantity`, `remainingQuantity`, `returnableAmount`, and `refundablePaidBalance`.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER` (Cashier: own sales only)
- **Success `200`:** `SaleReturnSummaryDto`

---

## 16. Stock Alerts Management Module

Base route: `/api/v1/stock-alerts`

Alerts are automatically generated/resolved inside Purchase Receiving, Sale Creation/Cancellation, RESTOCK Returns, and Product `minimumStock` updates:
- `OUT_OF_STOCK`: `Inventory.quantity <= 0`
- `LOW_STOCK`: `Inventory.quantity > 0 && Inventory.quantity <= Product.minimumStock`
- Only one open (`ACTIVE` or `ACKNOWLEDGED`) alert per `(shopId, productId, alertType)` can exist at a time; historical `RESOLVED` alerts are preserved.

### `GET /stock-alerts`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page` (`1`), `limit` (`10`), `alertType` (`LOW_STOCK` | `OUT_OF_STOCK`), `status` (`ACTIVE` | `ACKNOWLEDGED` | `RESOLVED`), `productId`, `search` (product name/SKU/message), `startDate`, `endDate`, `sortBy` (`createdAt` | `acknowledgedAt` | `resolvedAt` | `status` | `alertType`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { alerts: [{ id, productId, alertType, status, message, quantityAtAlert, minimumStockAtAlert, currentQuantity, minimumStock, acknowledgedAt, resolvedAt, createdAt, product, acknowledgedBy }], pagination }`

### `GET /stock-alerts/summary`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Success `200`:** `{ activeCount, acknowledgedCount, openCount, resolvedCount, totalAlertsCount, openLowStockAlerts, openOutOfStockAlerts, lowStockProductsCount, outOfStockProductsCount }`

### `GET /stock-alerts/low-stock`
Products currently satisfying `Inventory.quantity > 0 AND Inventory.quantity <= Product.minimumStock`.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `page`, `limit`, `search`, `categoryId`, `sortBy` (`name` | `quantity` | `minimumStock`), `order` (`asc` | `desc`)
- **Success `200`:** `data: { items: [{ productId, name, sku, unit, status, category, currentQuantity, minimumStock, updatedAt, activeAlert }], pagination }`

### `GET /stock-alerts/out-of-stock`
Products currently satisfying `Inventory.quantity <= 0`.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** Same as `/stock-alerts/low-stock`.
- **Success `200`:** `data: { items: [...], pagination }`

### `GET /stock-alerts/:id`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Success `200`:** Single `StockAlertDto`.

### `PATCH /stock-alerts/:id/acknowledge`
Transitions an `ACTIVE` alert to `ACKNOWLEDGED` without modifying inventory (`409` if already `ACKNOWLEDGED` or `RESOLVED`).
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Body:** Optional empty `{}` (do not send `shopId` or extra keys).
- **Success `200`:** Updated `StockAlertDto`.

---

## 17. Reports & Analytics Module

Base route: `/api/v1/reports` (All endpoints are **read-only**. Date-only filters `YYYY-MM-DD` use inclusive `startDate` and exclusive next-day `endDate` UTC boundaries; `startDate > endDate` returns `400`.)

### `GET /reports/dashboard`
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `startDate?`, `endDate?` (supplying both enables `previousPeriodComparison`).
- **Success `200`:** `data: { filters, metrics: { totalSalesCount, cancelledSalesCount, totalSalesRevenue, netSalesRevenue, totalCompletedPaymentsReceived, totalRefundsIssued, netCashCollected, outstandingCustomerBalances, totalPurchaseCount, totalPurchaseAmount, totalReturnCount, totalReturnAmount, totalProducts, totalInventoryQuantity, lowStockProductCount, outOfStockProductCount, totalCogs, totalGrossProfit, adjustedGrossProfit }, previousPeriodComparison, definitions }`

### `GET /reports/sales`
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `startDate?`, `endDate?`, `productId?`, `categoryId?`, `userId?`, `saleStatus?`, `paymentStatus?`, `groupBy` (`day` | `month` | `product` | `cashier`, default `day`), `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary, salesBySaleStatus, salesByPaymentStatus, bestSellingProducts, salesByDay, salesByMonth, salesByProduct, salesByCashier, groupedResults: { groupBy, rows, pagination } }`

### `GET /reports/profit-loss`
FIFO-based Profit & Loss including restocked vs. damaged return cost adjustments.
- **Roles:** `OWNER` ONLY (`403` for `MANAGER` & `CASHIER`)
- **Query Params:** `startDate?`, `endDate?`, `productId?`, `categoryId?`, `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary: { eligibleSalesCount, unitsSold, returnTransactionsCount, returnedUnits, revenue, cogs, grossProfit, grossMarginPercent, returnedSalesValue, actualRefundsIssued, restockedReturnFifoCost, damagedReturnFifoCost, netSalesRevenue, adjustedCogs, adjustedGrossProfit, adjustedMarginPercent }, productBreakdown, pagination, accountingDefinitions }`

### `GET /reports/purchases`
Counts only `RECEIVED` purchases toward expenditure totals; exposes `DRAFT`/`PENDING` separately.
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `startDate?`, `endDate?`, `supplierId?`, `status?` (`DRAFT` | `PENDING` | `RECEIVED` | `CANCELLED`), `groupBy` (`day` | `month` | `supplier`, default `day`), `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary, purchaseStatusBreakdown, pendingAndDraftPurchases, topSuppliers, purchasesByDay, purchasesByMonth, purchasesBySupplier, groupedResults: { groupBy, rows, pagination } }`

### `GET /reports/inventory`
Uses `Inventory.quantity` as authoritative stock quantity and computes FIFO valuation via positive `InventoryBatch.remainingQuantity * unitCost`, explicitly surfacing any `quantityDiscrepancy`.
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `categoryId?`, `productId?`, `stockStatus` (`ALL` | `IN_STOCK` | `LOW_STOCK` | `OUT_OF_STOCK`, default `ALL`), `sortBy` (`name` | `quantity` | `valuation` | `minimumStock`, default `name`), `order` (`asc` | `desc`), `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary, inventoryByCategory, products, pagination }`

### `GET /reports/payments`
Separates `COMPLETED` gross collections, `REFUNDED` reversals, `netRecordedPaymentAmount`, method breakdowns, and sale payment standing.
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `startDate?`, `endDate?`, `paymentMethod?`, `paymentStatus?`, `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary, paymentMethods: { cash, bankTransfer, mobileMoney, other, breakdown }, paymentsByDay, paymentsByMonth, payments, pagination }`

### `GET /reports/returns`
Separates historical return value (`ReturnItem.quantity * unitPrice`) from `totalRefundsIssued`, with `RESTOCK`/`DAMAGED` quantities and FIFO costs.
- **Roles:** `OWNER`, `MANAGER` (`CASHIER` -> `403`)
- **Query Params:** `startDate?`, `endDate?`, `productId?`, `disposition?` (`RESTOCK` | `DAMAGED`), `status?` (`PENDING` | `APPROVED` | `COMPLETED` | `REJECTED`), `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary, dispositionBreakdown, mostReturnedProducts, returnsByProduct, pagination, returnsByDay, returnsByMonth }`

### `GET /reports/stock-alerts`
- **Roles:** `OWNER`, `MANAGER`, `CASHIER`
- **Query Params:** `startDate?`, `endDate?`, `alertType?` (`LOW_STOCK` | `OUT_OF_STOCK`), `status?` (`ACTIVE` | `ACKNOWLEDGED` | `RESOLVED`), `productId?`, `page` (`1`), `limit` (`10`)
- **Success `200`:** `data: { filters, summary, mostFrequentlyAlertedProducts, alertHistoryByDate, alerts, pagination }`

---

## 18. Enums Quick Reference

- `UserRole`: `OWNER` | `MANAGER` | `CASHIER`
- `UserStatus` / `SupplierStatus`: `ACTIVE` | `INACTIVE`
- `ShopStatus`: `ACTIVE` | `INACTIVE` | `SUSPENDED`
- `ProductStatus`: `ACTIVE` | `INACTIVE` | `DISCONTINUED`
- `PurchaseStatus`: `DRAFT` | `PENDING` | `RECEIVED` | `CANCELLED`
- `SaleStatus`: `COMPLETED` | `PARTIAL` | `CANCELLED` | `REFUNDED`
- `SalePaymentStatus`: `UNPAID` | `PARTIALLY_PAID` | `PAID`
- `PaymentMethod`: `CASH` | `BANK_TRANSFER` | `MOBILE_MONEY` | `OTHER`
- `PaymentStatus`: `COMPLETED` | `PENDING` | `FAILED` | `VOIDED` | `REFUNDED`
- `ReturnStatus`: `PENDING` | `APPROVED` | `COMPLETED` | `REJECTED`
- `ReturnDisposition`: `RESTOCK` | `DAMAGED`
- `AlertType`: `LOW_STOCK` | `OUT_OF_STOCK`
- `AlertStatus`: `ACTIVE` | `ACKNOWLEDGED` | `RESOLVED`
- `InventoryMovementType`: `PURCHASE_RECEIVED` | `SALE` | `SALE_CANCELLED` | `RETURN` | `ADJUSTMENT`
