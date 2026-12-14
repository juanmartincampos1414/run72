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

### 6. Propuesta comercial + demo asociada (OBLIGATORIO, siempre)
Toda demo de RUN termina con **la propuesta cargada en el lead y la demo atada a ese
lead**. No se da por terminada una demo sin esto (pedido explícito de Juan, 2026-12-14).
1. **Lead completo:** `name` con tildes bien (es client-facing: sale como "PROPUESTA · <NOMBRE>"),
   `company`, `slug` legible para el link (ej. `refrigeracion-pacheco`), `pipeline_stage =
   "propuesta_enviada"` cuando se manda.
2. **Contexto:** `meeting_notes` = resumen de la reunión (notas de Gemini/Fireflies) + datos del
   negocio (dirección, WhatsApp, web actual, qué se le prometió, precio acordado) y
   `transcript` = transcripción completa.
3. **`leads.proposal`** (jsonb) con el molde de CERCA/Pacheco: `positioning`, `summary`,
   `vertical`, `opportunities[] {title, read, build, revenue}`, `phase1 {title, why, scope[]}`,
   `scenarios` con UN solo `completo` (`total`, `deposit`=50%, `tagline`, `includes[]`,
   `lineItems[]` anclados en un `services type=project` real + micros con "↳"),
   `depositPercent: 50`, `warrantyMonths` (3 si se prometió 2-3), `roadmap {unit, steps[]}`,
   `missing[]`, `recommendation`, `nextPhases[]`. Seguir [[run-propuesta-rules]]: client-facing,
   sin nombrar el software/proveedor actual ni competidores, precio NETO + IVA.
   **El precio lo define Juan** — si no lo dijo, preguntalo antes de publicar.
4. **`leads.brand`**: paleta y logo del cliente (`public/propuestas/<slug>/logo.*`), tema claro
   u oscuro según el rubro ([[feedback-propuestas-no-todas-oscuras]]) y un `heroVariant` propio del
   rubro: si no existe, se suma un painter en `components/preview/HeroVisual.tsx`
   (ej. `frio` para refrigeración). Revisar el hero en desktop y celular: nada encima del texto.
5. **Asociar la demo:** la fila `lead_demos` (paso 4) con `lead_id` del lead y `enabled=true`.
   Así la propuesta muestra sola el botón "Ver la demo funcionando".
6. Deploy de RUN (`vercel --prod`) + commit, y verificar en prod `run72.app/proyecto/<slug>`,
   `/proyecto/<slug>/nda` y `run72.app/projects/<demo-slug>`.

Escritura en Supabase: REST con `SUPABASE_SERVICE_ROLE_KEY` de `.env.local` (PATCH a `leads`,
POST a `lead_demos?on_conflict=slug` con `Prefer: resolution=merge-duplicates`).

### 7. Cierre
Resumí al usuario: link de la demo, **link de la propuesta**, estado del toggle, qué
quedó en modo demo, y un mensaje de WhatsApp listo para mandar al cliente con ambos links. Si es un proyecto nuevo relevante, guardá una memoria `<slug>-...`
siguiendo el molde de `grwm-private-mvp` y linkeala en MEMORY.md.

## Qué pedirle al usuario si falta
Brief mínimo: **qué lead** (nombre/slug), **qué hace el producto** (para armar el alcance),
y que confirme que es **pre-venta**. Para la propuesta: **el precio** (+ IVA).
Si la meet ya pasó, las notas/transcripción son la fuente principal del alcance.
