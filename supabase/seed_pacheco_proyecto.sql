-- ============================================================================
-- Estado del proyecto de Refrigeración Pacheco en el Business Hub (requiere migration_hub_proyecto.sql).
-- Lo marcado shared = true lo ve Mónica cuando RUN active su acceso; el resto es solo de RUN.
-- Idempotente (ids fijos). Correr en el SQL Editor de Supabase. Sin secretos.
-- ============================================================================

insert into public.hub_projects (id, space_id, name, stage, headline, summary, share_overview)
select 'f1000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'Sistema de gestión y web nueva', 7,
  'Tu sistema y tu web ya están funcionando',
  'Para empezar a usarlo en el local necesitamos tus datos, la exportación de EasySoft y que elijas cómo habilitar la factura electrónica. Todo lo que falta está abajo, con quién lo hace y cuándo.',
  true
where exists (select 1 from public.hub_profiles where user_id = 'd0000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into public.hub_project_items (id, project_id, section, title, detail, owner, status, when_label, url, shared, sort)
select v.* from (values
  ('f2000000-0000-4000-8000-000000000001'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'estado', 'Web pública activa', 'Con tus datos de contacto y horarios. Los productos aparecen cuando pasemos los de EasySoft.', 'RUN', 'listo', null, 'https://refrigeracionpacheco.com', true, 10),
  ('f2000000-0000-4000-8000-000000000002'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'estado', 'Sistema de gestión funcionando', 'Todavía sin tus datos reales.', 'RUN', 'listo', null, 'https://refrigeracionpacheco.com/ingresar', true, 20),
  ('f2000000-0000-4000-8000-000000000003'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'estado', 'Tutoriales para usar el sistema', 'Guías paso a paso con imágenes y en PDF. Arrancá por Primeros pasos.', 'RUN', 'listo', null, 'https://refrigeracionpacheco.com/ayuda', true, 30),
  ('f2000000-0000-4000-8000-000000000004'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'estado', 'Herramienta para pasar los datos de EasySoft', 'Artículos, clientes, proveedores, stock, precios y saldos, con control de lo que se cargó.', 'RUN', 'listo', null, null, true, 40),
  ('f2000000-0000-4000-8000-000000000005'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'estado', 'Factura electrónica', 'Desactivada hasta tener el certificado de ARCA. Mientras tanto se puede vender e imprimir comprobantes no fiscales.', 'RUN', 'pendiente', null, null, true, 50),
  ('f2000000-0000-4000-8000-000000000006'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'estado', 'Versión v1.0.0-rc.1 auditada', 'Codex: aprobación técnica de alcance limitado; no apto comercial hasta datos reales, ARCA y aceptación.', 'RUN', 'listo', null, null, false, 60),
  ('f2000000-0000-4000-8000-000000000007'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Datos del negocio', 'Razón social, CUIT y condición de IVA, horario del domingo y logo en buena calidad.', 'Mónica', 'pendiente', null, null, true, 70),
  ('f2000000-0000-4000-8000-000000000008'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Mails de quienes van a usar el sistema', 'Vos, tu hijo y quien atiende el mostrador, y qué puede hacer cada uno.', 'Mónica', 'pendiente', null, null, true, 80),
  ('f2000000-0000-4000-8000-000000000009'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Exportación de EasySoft', 'Artículos, clientes, proveedores y saldos de cuenta corriente. Si querés, lo exportamos juntos.', 'Mónica', 'pendiente', null, null, true, 90),
  ('f2000000-0000-4000-8000-000000000010'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Elegir cómo habilitar la factura electrónica', 'Lo hacés vos o tu contador con el instructivo, nos delegás el trámite, o lo hacemos juntos por llamada.', 'Mónica / contador', 'pendiente', null, 'https://refrigeracionpacheco.com/sistema/configuracion/arca', true, 100),
  ('f2000000-0000-4000-8000-000000000011'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Fotos y textos para la web', 'Fotos del local y de productos, y un texto corto de quiénes son.', 'Mónica', 'pendiente', null, null, true, 110),
  ('f2000000-0000-4000-8000-000000000012'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Carga de prueba de tus datos', 'La revisás y, con tu OK, cargamos los datos definitivos.', 'RUN', 'pendiente', null, null, true, 120),
  ('f2000000-0000-4000-8000-000000000013'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Pruebas de facturación en ARCA', 'En el entorno de prueba, revisadas con tu contador antes de facturar en serio.', 'RUN + contador', 'pendiente', null, null, true, 130),
  ('f2000000-0000-4000-8000-000000000014'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Impresora y lector en el local', 'Probar tickets, etiquetas y lector de códigos.', 'RUN + Mónica', 'pendiente', null, null, true, 140),
  ('f2000000-0000-4000-8000-000000000015'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Enviar el WhatsApp con el pedido y el link de tutoriales', 'Texto en docs/entrega/02-mensaje-monica.md del repo.', 'RUN', 'pendiente', 'Jue 17/12', null, false, 150),
  ('f2000000-0000-4000-8000-000000000016'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'pendiente', 'Decidir COM-2 (lectura de facturas con IA)', 'Está en la propuesta y no está implementada.', 'RUN', 'pendiente', null, null, false, 160),
  ('f2000000-0000-4000-8000-000000000017'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cronograma', 'Podés entrar y recorrer los tutoriales', null, 'Mónica', 'pendiente', 'Vie 18/12', null, true, 170),
  ('f2000000-0000-4000-8000-000000000018'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cronograma', 'Carga de prueba con tu exportación y revisión', null, 'RUN + Mónica', 'pendiente', '21 al 23/12', null, true, 180),
  ('f2000000-0000-4000-8000-000000000019'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cronograma', 'Factura electrónica en prueba y equipos del local', null, 'RUN + contador', 'pendiente', '28 al 30/12', null, true, 190),
  ('f2000000-0000-4000-8000-000000000020'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cronograma', 'Cambio de EasySoft al sistema nuevo', 'Después del cierre del domingo, con respaldo.', 'RUN + Mónica', 'pendiente', 'Dom 03/01', null, true, 200),
  ('f2000000-0000-4000-8000-000000000021'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cronograma', 'Empezás a usar el sistema con facturación', null, 'Mónica', 'pendiente', 'Lun 04/01/2027', null, true, 210),
  ('f2000000-0000-4000-8000-000000000022'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'cronograma', 'Fin de la garantía de 2 meses', null, 'RUN', 'pendiente', '04/03/2027', null, true, 220),
  ('f2000000-0000-4000-8000-000000000023'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'decision', 'Infraestructura a cargo de RUN en garantía y con abono', 'Sin abono, los costos y las cuentas pasan a Mónica.', 'RUN', 'listo', null, null, false, 230),
  ('f2000000-0000-4000-8000-000000000024'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'decision', 'Entrega autogestionada', 'WhatsApp con el link de tutoriales; sin sesión guiada.', 'RUN', 'listo', null, null, false, 240),
  ('f2000000-0000-4000-8000-000000000025'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'decision', 'Nada real sin autorización', 'No se importan datos reales ni se factura sin OK de RUN.', 'RUN', 'listo', null, null, false, 250),
  ('f2000000-0000-4000-8000-000000000026'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'costo', 'Supabase Pro', 'USD 25 por mes', 'RUN', 'listo', null, null, false, 260),
  ('f2000000-0000-4000-8000-000000000027'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'costo', 'Vercel Pro', 'USD 20 por mes', 'RUN', 'listo', null, null, false, 270),
  ('f2000000-0000-4000-8000-000000000028'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'costo', 'Dominio refrigeracionpacheco.com', 'USD 19,99 por año (≈ USD 1,67 por mes)', 'RUN', 'listo', null, null, false, 280),
  ('f2000000-0000-4000-8000-000000000029'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'enlace', 'Tu web', 'refrigeracionpacheco.com', 'RUN', 'listo', null, 'https://refrigeracionpacheco.com', true, 290),
  ('f2000000-0000-4000-8000-000000000030'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'enlace', 'Entrar al sistema', 'refrigeracionpacheco.com/ingresar', 'RUN', 'listo', null, 'https://refrigeracionpacheco.com/ingresar', true, 300),
  ('f2000000-0000-4000-8000-000000000031'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid, 'enlace', 'Tutoriales', 'refrigeracionpacheco.com/ayuda', 'RUN', 'listo', null, 'https://refrigeracionpacheco.com/ayuda', true, 310)
) as v(id, project_id, section, title, detail, owner, status, when_label, url, shared, sort)
where exists (select 1 from public.hub_projects where id = 'f1000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;
