# Smart Business Management System

University final-year software engineering project for managing core retail/wholesale business operations, including authentication, user management, categories, products, suppliers, inventory, purchases, sales, payments, returns, alerts, and reporting.

> **Project Status:** Initial project scaffold and development environment setup. Database schema and business modules are intentionally left unimplemented pending finalized project requirements.

---

## Technology Stack

### Frontend
- **React** (TypeScript)
- **Vite**
- **Tailwind CSS**

### Backend
- **Node.js** & **Express.js** (TypeScript)
- **REST API**

### Database & ORM
- **PostgreSQL**
- **Prisma ORM**

### Development Tools
- **Git** & **GitHub**
- **Postman** (API testing)

---

## Project Structure

```text
Smart-Business-Management-System/
├── frontend/               # React + TypeScript + Vite + Tailwind CSS client
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/     # common/, layout/, ui/
│   │   ├── pages/          # auth/, dashboard/, products/, categories/, etc.
│   │   ├── services/       # API service clients
│   │   ├── hooks/          # Custom React hooks
│   │   ├── contexts/       # React contexts
│   │   ├── types/          # Shared frontend TypeScript types
│   │   ├── utils/          # Frontend helper utilities
│   │   ├── routes/         # Application routing definitions
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── backend/                # Node.js + Express + TypeScript REST API
│   ├── prisma/
│   │   ├── migrations/
│   │   ├── schema.prisma
│   │   └── seed.ts
│   ├── src/
│   │   ├── config/         # Environment & app configuration
│   │   ├── middlewares/    # Express middlewares
│   │   ├── modules/        # Planned domain modules (auth, users, products, etc.)
│   │   ├── types/          # Shared backend TypeScript types
│   │   ├── utils/          # Backend helper utilities
│   │   ├── app.ts
│   │   └── server.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
│
├── documentation/          # SRS, diagrams, Postman collections, and project docs
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js** (v20+ recommended)
- **npm**
- **PostgreSQL**
- **Git**

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/19mekdes/Smart-Business-Management-System.git
cd Smart-Business-Management-System
```

### 2. Backend Setup

```bash
cd backend
npm install
cp .env.example .env
```

Update `backend/.env` with your local PostgreSQL connection string (`DATABASE_URL`) and configuration values, then start the development server:

```bash
npm run dev
```

Available health check endpoint:
- `GET http://localhost:5000/api/v1/health`

### 3. Frontend Setup

In a separate terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The Vite development server runs by default at `http://localhost:5173`.

---

## Environment Variables

Template files are provided at:
- [`backend/.env.example`](backend/.env.example)
- [`frontend/.env.example`](frontend/.env.example)

Do **not** commit `.env` files or sensitive credentials to version control.

---

## Current Scope Notes

- Only the base project architecture, toolchain, and health check endpoint are configured at this stage.
- Business modules, Prisma data models, and frontend module pages will be implemented incrementally according to the approved project requirements.
