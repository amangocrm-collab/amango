# Amango CRM · Pedidos WhatsApp

CRM multicanal (WhatsApp) para **Amango** (Barranquilla · Sede Calle 76 y Sede Calle 82), construido con Next.js App Router, TypeScript, Supabase Cloud (Auth + Postgres + RLS por migraciones CLI), Zernio API v2, PWA instalable y notificaciones Web Push.

## Stack
- **Frontend & API:** Next.js 16 (App Router + TypeScript) + Tailwind CSS v4
- **Base de datos & Auth:** Supabase Cloud (migraciones en `supabase/migrations/`, RLS activo en las 16 tablas)
- **Mensajería WhatsApp:** Zernio API v2 (`@zernio/node`), webhook en `/api/webhooks/zernio`
- **PWA & Push:** Web App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`) y Web Push (VAPID)
- **Deploy:** Vercel

## Roles y sedes
- **Dueños (`admin`):** acceso total a ambas sedes, filtro global por sede (`Todas / Calle 76 / Calle 82`), panel **Ajustes** (menú, zonas de domicilio, conexión Zernio y equipo).
- **Sede Calle 76 / Sede Calle 82 (`location_staff`):** ven y gestionan únicamente conversaciones, contactos y pedidos de su sede (aislamiento garantizado por RLS en PostgreSQL).

## Variables de entorno
Copia `.env.example` a `.env.local` y rellena tus valores (nunca subas `.env` ni `.env.local` a git):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` *(solo servidor)*
- `ZERNIO_API_KEY` *(solo servidor)*
- `ZERNIO_WEBHOOK_SECRET` *(solo servidor, para validar HMAC en `/api/webhooks/zernio`)*
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` *(notificaciones Web Push)*
- `AI_GATEWAY_API_KEY` *(opcional, Vercel AI Gateway)*

## Desarrollo local
```bash
npm install
npm run dev
```

## Migraciones Supabase (solo por CLI)
```bash
npx supabase link --project-ref <project_ref>
npx supabase db push --remote
```
