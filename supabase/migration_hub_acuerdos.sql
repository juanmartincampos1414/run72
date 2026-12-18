-- ============================================================
-- RUN72 Business Hub — Acuerdos con datos editables y firma electrónica
-- Ejecutar en Supabase → SQL Editor → Run. Idempotente. Solo agrega tablas y funciones.
--
-- Vida de un acuerdo: borrador → enviado (texto y PDF congelados) → firmado | anulado.
-- Lo enviado no se edita ni se borra; el registro de eventos solo crece y está encadenado por hash.
-- Toda escritura pasa por las funciones de abajo, que solo puede ejecutar el servidor.
-- ============================================================

create table if not exists public.hub_agreements (
  id          uuid primary key default gen_random_uuid(),
  space_id    uuid not null references public.hub_profiles(user_id) on delete restrict,
  title       text not null,
  fields      jsonb not null default '{}'::jsonb,   -- datos que completa RUN
  rev         int  not null default 1,              -- evita pisar lo que guardó otra pestaña
  status      text not null default 'borrador' check (status in ('borrador','enviado','firmado','anulado')),
  snapshot    jsonb,                                -- texto exacto que se firma
  doc_path    text,                                 -- PDF a firmar
  doc_sha256  text,                                 -- su huella
  final_path  text,                                 -- PDF con las firmas y el registro
  final_sha256 text,
  sent_at     timestamptz,
  signed_at   timestamptz,
  void_reason text,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (status = 'borrador' or (snapshot is not null and doc_path is not null and doc_sha256 is not null))
);
create index if not exists hub_agreements_space_idx on public.hub_agreements (space_id, created_at desc);

create table if not exists public.hub_agreement_signers (
  id           uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.hub_agreements(id) on delete restrict,
  sort         int  not null,
  party        text not null check (party in ('prestador','cliente')),
  name         text not null,
  role         text,
  doc          text not null,          -- DNI o CUIT, solo números
  email        text not null,
  token_hash   text not null unique,   -- huella del link personal
  token_enc    text not null,          -- link cifrado, para poder volver a copiarlo
  code_hash    text,
  code_expires timestamptz,
  code_sent_at timestamptz,
  code_tries   int not null default 0,
  code_count   int not null default 0,
  opened_at    timestamptz,
  signed_at    timestamptz,
  signature    text,                   -- firma dibujada (PNG en data URL), opcional
  ip           text,
  user_agent   text,
  unique (agreement_id, sort)
);

create table if not exists public.hub_agreement_events (
  agreement_id uuid not null references public.hub_agreements(id) on delete restrict,
  seq          int  not null,
  type         text not null,
  detail       jsonb not null default '{}'::jsonb,
  at           timestamptz not null default now(),
  prev_hash    text not null,
  hash         text not null,
  primary key (agreement_id, seq)
);

alter table public.hub_agreements enable row level security;
alter table public.hub_agreement_signers enable row level security;
alter table public.hub_agreement_events enable row level security;
-- Sin policies: solo el servidor. Ni siquiera el servidor escribe directo: usa las funciones.
revoke all on public.hub_agreements, public.hub_agreement_signers, public.hub_agreement_events from anon, authenticated, service_role;
grant select on public.hub_agreements, public.hub_agreement_signers, public.hub_agreement_events to service_role;

-- ---------------- Candados ----------------
create or replace function public.hub_agreement_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'borrador' then raise exception 'ACUERDO_CERRADO'; end if;
    return old;
  end if;
  if old.status <> 'borrador' and (
       new.space_id, new.title, new.fields, new.snapshot, new.doc_path, new.doc_sha256, new.sent_at)
     is distinct from (
       old.space_id, old.title, old.fields, old.snapshot, old.doc_path, old.doc_sha256, old.sent_at)
  then raise exception 'ACUERDO_CERRADO'; end if;
  if old.status in ('firmado','anulado') and new.status <> old.status then raise exception 'ACUERDO_CERRADO'; end if;
  if old.final_path is not null and (new.final_path, new.final_sha256) is distinct from (old.final_path, old.final_sha256)
  then raise exception 'ACUERDO_CERRADO'; end if;
  new.updated_at = now();
  return new;
end $$;
drop trigger if exists hub_agreements_guard on public.hub_agreements;
create trigger hub_agreements_guard before update or delete on public.hub_agreements
  for each row execute function public.hub_agreement_guard();

create or replace function public.hub_agreement_signer_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'ACUERDO_CERRADO'; end if;
  if old.signed_at is not null then raise exception 'ACUERDO_CERRADO'; end if;
  if (new.agreement_id, new.sort, new.party, new.name, new.role, new.doc, new.email, new.token_hash)
     is distinct from (old.agreement_id, old.sort, old.party, old.name, old.role, old.doc, old.email, old.token_hash)
  then raise exception 'ACUERDO_CERRADO'; end if;
  return new;
end $$;
drop trigger if exists hub_agreement_signers_guard on public.hub_agreement_signers;
create trigger hub_agreement_signers_guard before update or delete on public.hub_agreement_signers
  for each row execute function public.hub_agreement_signer_guard();

create or replace function public.hub_agreement_event_guard() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'REGISTRO_INMUTABLE'; end $$;
drop trigger if exists hub_agreement_events_guard on public.hub_agreement_events;
create trigger hub_agreement_events_guard before update or delete on public.hub_agreement_events
  for each row execute function public.hub_agreement_event_guard();

-- ---------------- Registro encadenado ----------------
-- Se llama siempre con el acuerdo bloqueado, así la cadena no se bifurca.
create or replace function public.hub_agreement_hash(p_prev text, p_id uuid, p_seq int, p_type text, p_detail jsonb, p_at timestamptz)
returns text language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|', p_prev, p_id, p_seq, p_type, p_detail::text,
    to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')), 'UTF8')), 'hex')
$$;

create or replace function public.hub_agreement_log(p_id uuid, p_type text, p_detail jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_seq int; v_prev text; v_at timestamptz := clock_timestamp();
begin
  select seq, hash into v_seq, v_prev from public.hub_agreement_events where agreement_id = p_id order by seq desc limit 1;
  v_seq := coalesce(v_seq, 0) + 1; v_prev := coalesce(v_prev, '');
  insert into public.hub_agreement_events (agreement_id, seq, type, detail, at, prev_hash, hash)
  values (p_id, v_seq, p_type, p_detail, v_at, v_prev, public.hub_agreement_hash(v_prev, p_id, v_seq, p_type, p_detail, v_at));
end $$;

/* Verdadero si nadie alteró el registro del acuerdo. */
create or replace function public.hub_agreement_verify(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(e.hash = public.hub_agreement_hash(e.prev_hash, e.agreement_id, e.seq, e.type, e.detail, e.at)
                       and e.prev_hash = e.anterior and e.seq = e.n), false)
  from (select x.*, coalesce(lag(x.hash) over (order by x.seq), '') as anterior, row_number() over (order by x.seq) as n
        from public.hub_agreement_events x where x.agreement_id = p_id) e
$$;

-- ---------------- Lado RUN ----------------
create or replace function public.hub_agreement_create(p_space uuid, p_title text, p_fields jsonb, p_actor text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.hub_agreements (space_id, title, fields, created_by) values (p_space, p_title, p_fields, p_actor) returning id into v_id;
  return v_id;
end $$;

create or replace function public.hub_agreement_save(p_id uuid, p_space uuid, p_rev int, p_title text, p_fields jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.hub_agreements;
begin
  select * into a from public.hub_agreements where id = p_id and space_id = p_space for update;
  if not found then return 'no_existe'; end if;
  if a.status <> 'borrador' then return 'cerrado'; end if;
  if a.rev <> p_rev then return 'desactualizado'; end if;
  update public.hub_agreements set title = p_title, fields = p_fields, rev = rev + 1 where id = p_id;
  return 'ok';
end $$;

create or replace function public.hub_agreement_delete(p_id uuid, p_space uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  select status into v_status from public.hub_agreements where id = p_id and space_id = p_space for update;
  if not found then return 'no_existe'; end if;
  if v_status <> 'borrador' then return 'cerrado'; end if;
  delete from public.hub_agreements where id = p_id;
  return 'ok';
end $$;

-- Congela el texto y el PDF y crea los firmantes con su link, todo junto o nada.
create or replace function public.hub_agreement_send(p_id uuid, p_space uuid, p_rev int, p_snapshot jsonb, p_path text, p_sha text, p_signers jsonb, p_actor text)
returns text language plpgsql security definer set search_path = '' as $$
declare a public.hub_agreements;
begin
  select * into a from public.hub_agreements where id = p_id and space_id = p_space for update;
  if not found then return 'no_existe'; end if;
  if a.status <> 'borrador' then return 'cerrado'; end if;
  if a.rev <> p_rev then return 'desactualizado'; end if;
  if jsonb_array_length(p_signers) < 2 or p_sha !~ '^[0-9a-f]{64}$' then raise exception 'DATOS_INVALIDOS'; end if;
  insert into public.hub_agreement_signers (agreement_id, sort, party, name, role, doc, email, token_hash, token_enc)
  select p_id, s.sort, s.party, s.name, s.role, s.doc, lower(s.email), s.token_hash, s.token_enc
  from jsonb_to_recordset(p_signers) as s(sort int, party text, name text, role text, doc text, email text, token_hash text, token_enc text);
  update public.hub_agreements set status = 'enviado', snapshot = p_snapshot, doc_path = p_path, doc_sha256 = p_sha, sent_at = now() where id = p_id;
  perform public.hub_agreement_log(p_id, 'enviado', jsonb_build_object('por', p_actor, 'documento_sha256', p_sha,
    'firmantes', (select jsonb_agg(jsonb_build_object('nombre', name, 'documento', doc, 'email', email) order by sort)
                  from public.hub_agreement_signers where agreement_id = p_id)));
  return 'ok';
end $$;

create or replace function public.hub_agreement_void(p_id uuid, p_space uuid, p_reason text, p_actor text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_status text;
begin
  select status into v_status from public.hub_agreements where id = p_id and space_id = p_space for update;
  if not found then return 'no_existe'; end if;
  if v_status <> 'enviado' then return 'cerrado'; end if;
  update public.hub_agreements set status = 'anulado', void_reason = p_reason where id = p_id;
  perform public.hub_agreement_log(p_id, 'anulado', jsonb_build_object('por', p_actor, 'motivo', p_reason));
  return 'ok';
end $$;

-- Guarda el PDF final una sola vez.
create or replace function public.hub_agreement_finish(p_id uuid, p_path text, p_sha text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.hub_agreements;
begin
  select * into a from public.hub_agreements where id = p_id for update;
  if not found or a.status <> 'firmado' then return 'cerrado'; end if;
  if a.final_path is not null then return 'ya_estaba'; end if;
  update public.hub_agreements set final_path = p_path, final_sha256 = p_sha where id = p_id;
  perform public.hub_agreement_log(p_id, 'documento_final', jsonb_build_object('documento_sha256', p_sha));
  return 'ok';
end $$;

-- ---------------- Lado firmante (se entra solo con la huella del link personal) ----------------
-- Bloquea acuerdo y firmante, siempre en ese orden.
create or replace function public.hub_signature_opened(p_token_hash text, p_ip text, p_ua text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text; s public.hub_agreement_signers;
begin
  select agreement_id into v_id from public.hub_agreement_signers where token_hash = p_token_hash;
  if not found then return; end if;
  select status into v_status from public.hub_agreements where id = v_id for update;
  select * into s from public.hub_agreement_signers where token_hash = p_token_hash for update;
  if v_status <> 'enviado' or s.opened_at is not null or s.signed_at is not null then return; end if;
  update public.hub_agreement_signers set opened_at = now() where id = s.id;
  perform public.hub_agreement_log(v_id, 'abierto', jsonb_build_object('firmante', s.name, 'ip', p_ip, 'navegador', p_ua));
end $$;

create or replace function public.hub_signature_code(p_token_hash text, p_code_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_status text; s public.hub_agreement_signers;
begin
  select agreement_id into v_id from public.hub_agreement_signers where token_hash = p_token_hash;
  if not found then return 'no_existe'; end if;
  select status into v_status from public.hub_agreements where id = v_id for update;
  select * into s from public.hub_agreement_signers where token_hash = p_token_hash for update;
  if s.signed_at is not null then return 'ya_firmo'; end if;
  if v_status <> 'enviado' then return 'cerrado'; end if;
  if s.code_sent_at > now() - interval '45 seconds' then return 'esperar'; end if;
  -- Hasta 6 códigos por día: con 5 intentos cada uno, adivinar es inviable.
  if s.code_count >= 6 and s.code_sent_at > now() - interval '24 hours' then return 'demasiados'; end if;
  update public.hub_agreement_signers
     set code_hash = p_code_hash, code_expires = now() + interval '15 minutes', code_sent_at = now(), code_tries = 0,
         code_count = case when code_sent_at > now() - interval '24 hours' then code_count + 1 else 1 end
   where id = s.id;
  perform public.hub_agreement_log(v_id, 'codigo_enviado', jsonb_build_object('firmante', s.name, 'email', s.email));
  return 'ok';
end $$;

-- Firma: verifica código, documento y que el PDF sea el congelado. Una sola firma por persona aunque se repita.
create or replace function public.hub_signature_sign(p_token_hash text, p_code_hash text, p_doc text, p_sha text, p_signature text, p_consent text, p_ip text, p_ua text)
returns text language plpgsql security definer set search_path = '' as $$
declare a public.hub_agreements; s public.hub_agreement_signers; v_id uuid;
begin
  select agreement_id into v_id from public.hub_agreement_signers where token_hash = p_token_hash;
  if not found then return 'no_existe'; end if;
  select * into a from public.hub_agreements where id = v_id for update;
  select * into s from public.hub_agreement_signers where token_hash = p_token_hash for update;
  if s.signed_at is not null then return 'ya_firmo'; end if;
  if a.status <> 'enviado' then return 'cerrado'; end if;
  if a.doc_sha256 is distinct from p_sha then return 'otro_documento'; end if;
  if s.code_hash is null or s.code_expires < now() or s.code_tries >= 5 then return 'codigo_vencido'; end if;
  if s.code_hash is distinct from p_code_hash or s.doc is distinct from p_doc then
    update public.hub_agreement_signers set code_tries = code_tries + 1 where id = s.id;
    return case when s.doc is distinct from p_doc then 'documento_no_coincide' else 'codigo_incorrecto' end;
  end if;
  update public.hub_agreement_signers
     set signed_at = now(), signature = p_signature, ip = p_ip, user_agent = p_ua, code_hash = null, code_expires = null
   where id = s.id;
  perform public.hub_agreement_log(v_id, 'firmado', jsonb_build_object(
    'firmante', s.name, 'documento', s.doc, 'email_verificado', s.email, 'ip', p_ip, 'navegador', p_ua,
    'documento_sha256', a.doc_sha256, 'firma_sha256', case when p_signature is null then null else encode(sha256(convert_to(p_signature, 'UTF8')), 'hex') end,
    'conformidad', p_consent));
  if not exists (select 1 from public.hub_agreement_signers where agreement_id = v_id and signed_at is null) then
    update public.hub_agreements set status = 'firmado', signed_at = now() where id = v_id;
    perform public.hub_agreement_log(v_id, 'completo', jsonb_build_object('documento_sha256', a.doc_sha256));
    return 'completo';
  end if;
  return 'ok';
end $$;

-- Solo el servidor ejecuta estas funciones.
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'hub\_agreement\_%' or p.proname like 'hub\_signature\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('hub_agreement_create','hub_agreement_save','hub_agreement_delete','hub_agreement_send',
             'hub_agreement_void','hub_agreement_finish','hub_agreement_verify','hub_signature_opened','hub_signature_code','hub_signature_sign') loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
