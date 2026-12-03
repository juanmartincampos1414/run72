---
name: demo-lead
description: Arrancar una demo pre-venta para un lead de RUN (antes de la meet). Usala cuando el usuario quiere ir armándole algo a un lead y que se monte dentro del universo RUN (run72.app/projects/<slug>) en modo demo con toggle, hasta que se venda. Se invoca desde el repo de RUN como "/demo-lead <nombre-o-slug-del-lead>".
---

# Arranque de demo pre-venta para un lead de RUN

Ritual para montar una demo nueva de un lead **dentro del universo RUN**, siguiendo
el patrón ya probado (IPROT, GRWM). Se corre **desde el repo de RUN**
(`/Users/juancampos/Developer/Projects/Run72`), que es la base: acá viven los leads,
`lead_demos`, el hub `/projects`, los `rewrites` y el toggle. **El código de la demo
en sí vive en una carpeta/repo APARTE** (app Next independiente); RUN sólo la conoce,
la vincula al lead y la monta.

`$ARGUMENTS` = nombre o slug del lead (ej. `guillermo`). Si está vacío, preguntá de
qué lead es antes de seguir.

## Principios (no romper)
- **Modo demo / pre-venta siempre** hasta que se venda: NADA de cobros reales, ni
  tarjetas, ni datos/fotos de personas reales. Pagos aislados y en PENDING (patrón GRWM:
  `src/lib/payments.ts` sin implementar; el admin activa a mano).
- **Todo cuelga del lead**: la demo se vincula a su fila en `leads` y se prende/apaga
  desde RUN. Nada de parches sueltos: es parte del Motor reusable.
- **Deslumbrar**: la demo es lo que ve el cliente → vale la regla [[run-preview-deslumbrar]]
  (nivel refero.design, nunca mockups genéricos).
- **Commitear siempre** tras deployar (repo en sync), push sólo si lo pide [[commit-siempre]].

## Contexto a cargar primero
Leé estas memorias (son la fuente de verdad del patrón) y verificá contra el código actual:
- `iprot-demo-arch` — la arquitectura Multi-Zone y el toggle `lead_demos`.
- `grwm-private-mvp` — el ejemplo más completo y reciente (auth propia, Turso, blobs, deploy).
- `run72-deploy-mechanism` — RUN deploya por `vercel --prod` CLI (login local), NO por git.
- `fianna-github-cuenta` — cuidado con el mismatch de cuentas GitHub/Vercel en deploys.

## Pasos

### 1. Lead
Buscá el lead en Supabase por nombre/slug (`findLeadByHandle` / query a `leads`). Si no
existe y el usuario quiere, creá la fila (nombre, email/phone si los tiene). Guardá el
`lead_id` y definí el **slug** de la demo (corto, sin espacios, ej. `guillermo`,
`iprot`). El slug tiene que coincidir en: rewrite, tarjeta del hub y `lead_demos`.

### 2. App nueva (carpeta aparte, patrón IPROT/GRWM)
Creá `/Users/juancampos/Developer/Projects/<slug>-demo` como app **Next 16 App Router
+ Tailwind v4 + Prisma 6 Turso-ready** (mismo molde que GRWM; `src/lib/prisma.ts` usa
el adapter de Turso sólo si hay `TURSO_DATABASE_URL`, en local SQLite en archivo).
- `basePath = /projects/<slug>` vía `NEXT_PUBLIC_BASE_PATH` (la raíz pelada da 404 a propósito).
- Puerto dev libre: **Fianna=3200, GRWM=3300** → usá el siguiente libre (3400, 3500…).
- Seed idempotente con credenciales demo. **GOTCHA**: el seed debe importar `prisma`
  desde `src/lib/prisma` (adapter Turso), NO `new PrismaClient()`, o escribe siempre en
  el SQLite local y Turso queda vacío.
- Esquema para Turso en `deploy/turso-schema.sql`.

### 3. Montaje en run72.app (en el repo RUN)
- `next.config.ts`: agregá `const <SLUG>_ZONE_URL = process.env.<SLUG>_ZONE_URL ?? "https://<slug>-demo.vercel.app";`
  y los dos rewrites (`/projects/<slug>` y `/projects/<slug>/:path*` → `${<SLUG>_ZONE_URL}/projects/<slug>...`).
- `app/projects/page.tsx`: sumá una tarjeta al array `DEMOS` (slug, nombre, tagline,
  estado `demo`, `disponible`). El cliente la ve en **`run72.app/projects/<slug>`**.

### 4. Toggle pre-venta (`lead_demos`)
Insertá una fila en `lead_demos` (migración `supabase/migration_lead_demos.sql`):
`slug` (= el del rewrite), `lead_id`, `title`, `tagline`, `url`
(`https://www.run72.app/projects/<slug>`), `enabled=true`, e `info` jsonb con la data de
negocio (summary, stack, highlights, simulated, pending, identities, guion, repo/zona).
- Se prende/apaga desde **`/admin/demos`** (lista todas) o el `DemoPanel` de la ficha si
  está atada al lead. Apagada → el middleware reescribe a `/demo-no-disponible`
  ("pausada" con CTA a WhatsApp). El gate es **fail-open** (sin fila igual anda; la fila
  es para el toggle). **Mantener encendida mientras se intenta vender; si no avanza, apagar.**

### 5. Deploy (cuando haya algo mostrable)
- Zona: `vercel --prod` desde la carpeta de la demo (login CLI local). Env prod:
  `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, el secret de sesión y `NEXT_PUBLIC_BASE_PATH=/projects/<slug>`.
- Base Turso nueva (`turso db create <slug>-demo`), aplicar `deploy/turso-schema.sql`, seed con `TURSO_* npm run db:seed`.
- RUN (el repo): `vercel --prod` para publicar el rewrite + la tarjeta, y **commitear**.
- Dar al cliente SIEMPRE el link de `run72.app/projects/<slug>` (la URL directa de la zona NO pasa por el toggle).

### 6. Cierre
Resumí al usuario: link del cliente, estado del toggle, qué quedó en modo demo, y qué
falta para la meet. Si es un proyecto nuevo relevante, guardá una memoria `<slug>-...`
siguiendo el molde de `grwm-private-mvp` y linkeala en MEMORY.md.

## Qué pedirle al usuario si falta
Brief mínimo: **qué lead** (nombre/slug), **qué hace el producto** (para armar el alcance),
y que confirme que es **pre-venta** (sin meet aún). Con eso alcanza para arrancar.
