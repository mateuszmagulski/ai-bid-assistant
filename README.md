# AI Bid Assistant

AI Bid Assistant is a SaaS tool that helps freelancers and agencies generate professional client proposals. Users maintain a rate card of services, then compose proposals from those services — complete with line-item pricing overrides, PDF export, and a full proposal history.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Monorepo tooling | [Nx](https://nx.dev) 22 |
| Package manager | [pnpm](https://pnpm.io) 9 |
| Frontend | [Next.js](https://nextjs.org) 16 (App Router, React 19) |
| API | [Fastify](https://fastify.dev) 5 with pino logging |
| Database ORM | [Prisma](https://www.prisma.io) 7 (PostgreSQL, adapter-pg) |
| Authentication | [Clerk](https://clerk.com) (JWT-based, server-side verification) |
| Deployment | [Railway](https://railway.app) (API + PostgreSQL) |

---

## Repository Structure

```
ai-bid-assistant/
├── apps/
│   ├── api/          # Fastify REST API (Node.js)
│   └── web/          # Next.js frontend
├── libs/
│   └── types/        # Shared TypeScript types (@repo/types)
├── nx.json           # Nx workspace configuration
├── package.json      # Root workspace manifest (pnpm workspaces)
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

---

## Prerequisites

- **Node.js** 20 or later (`node --version`)
- **pnpm** 9 or later (`npm install -g pnpm`)
- A running **PostgreSQL** instance (local or Railway) for the API
- A **Clerk** account for authentication keys

---

## Local Development Setup

### 1. Clone the repository

```bash
git clone https://github.com/your-org/ai-bid-assistant.git
cd ai-bid-assistant
```

### 2. Copy environment variable files

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Fill in the actual values in both `.env` files. See [apps/api/.env.example](apps/api/.env.example) and [apps/web/.env.example](apps/web/.env.example) for descriptions of each variable.

### 3. Install dependencies

```bash
pnpm install
```

### 4. Start the API server

```bash
pnpm nx serve api
```

The Fastify API starts on `http://localhost:3001`. Verify it is running:

```bash
curl http://localhost:3001/health
# {"status":"ok"}
```

### 5. Start the Next.js frontend

```bash
pnpm nx dev web
```

The frontend starts on `http://localhost:3000`.

---

## Environment Variables

| File | Purpose |
|------|---------|
| [`apps/api/.env.example`](apps/api/.env.example) | API variables: `PORT`, `DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY` |
| [`apps/web/.env.example`](apps/web/.env.example) | Frontend variables: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_API_URL` |

Never commit `.env` or `.env.local` files — they are listed in `.gitignore`.
