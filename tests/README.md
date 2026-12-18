# Pruebas

- `npm test`: texto, validaciones y PDF del acuerdo. No necesita base.
- `npm run test:acuerdos`: recorrido completo de la firma contra una **base local** (nunca la real; la prueba se
  niega a correr si la dirección no es de esta máquina). Necesita:
  1. un Supabase local con `supabase/rebuild_all.sql` y las migraciones `migration_hub*.sql`;
  2. `PRUEBA_SUPABASE_URL`, `PRUEBA_SERVICE_KEY`, `PRUEBA_ANON_KEY`;
  3. la app levantada con esas claves, `RESEND_API_KEY=prueba` y
     `NODE_OPTIONS="--import ./tests/correo-falso.mjs"`, que guarda los mails en `CORREO_FALSO` en vez de mandarlos;
  4. `PRUEBA_APP_URL` con su dirección.
