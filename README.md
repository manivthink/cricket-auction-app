# Company Cricket Auction Portal (Company Premier League)

IPL-style Company Cricket Player Auction Management System built for physical hand-raising bidding by team captains, operated by a single Admin/Auction Operator, and broadcast live to viewers via Microsoft Teams screen sharing.

## Architecture
- **Backend**: NestJS (TypeScript), Prisma ORM, Socket.IO, JWT Authentication, Multer (photo uploads), SheetJS (`xlsx`), PDFKit (`pdfkit`)
- **Frontend**: React 18, Vite, TypeScript, Tailwind CSS, Socket.IO Client, Lucide Icons
- **Database**: SQLite out-of-the-box for zero-dependency local setup (`backend/prisma/schema.prisma`), with MySQL 8 schema (`backend/prisma/schema.mysql.prisma`) and `docker-compose.yml` included for production deployment.

## Quick Start (Local Development)

### 1. Backend
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npx ts-node prisma/seed.ts
npm run start:dev
```
Backend runs at `http://localhost:3001`.

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

## Key URLs & Credentials
- **Public Live Auction Display (Microsoft Teams Sharing, No Login)**: `http://localhost:5173/public`
- **Admin / Operator Login**: `http://localhost:5173/login`
  - Username: `operator`
  - Password: `Auction@2026`

## Switching to MySQL in Production
1. Start MySQL (e.g., `docker compose up -d`).
2. Copy `backend/prisma/schema.mysql.prisma` over `backend/prisma/schema.prisma`.
3. Update `backend/.env` `DATABASE_URL="mysql://cpl_user:cpl_password@localhost:3306/cpl_auction"`.
4. Run `npx prisma generate && npx prisma db push && npx ts-node prisma/seed.ts`.
