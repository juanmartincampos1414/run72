import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import pdfLib from "pdf-lib";

const { PDFDocument } = pdfLib;

const { PRUEBA_SUPABASE_URL: SB, PRUEBA_SERVICE_KEY: SK, PRUEBA_ANON_KEY: AK, PRUEBA_APP_URL: APP, CORREO_FALSO } = process.env;
for (const u of [SB, APP]) if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(u ?? "")) throw new Error("Solo se prueba contra una base y una app locales.");

const admin = createClient(SB, SK, { auth: { persistSession: false } });
const sufijo = randomUUID().slice(0, 8);
const CLAVE = randomUUID();
const mail = (n) => `${n}-${sufijo}@ejemplo.test`;
const A = randomUUID(), B = randomUUID();
const sesion = {};
const sha = (x) => createHash("sha256").update(x).digest("hex");
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

async function entrar(email) {
  const galletas = new Map();
  const c = createServerClient(SB, AK, { cookies: { getAll: () => [...galletas].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((x) => galletas.set(x.name, x.value)) } });
  const { error } = await c.auth.signInWithPassword({ email, password: CLAVE });
  assert.equal(error, null);
  return [...galletas].map(([k, v]) => `${k}=${v}`).join("; ");
}
const pedir = async (path, { cookie, body, ip = "10.0.0." + Math.ceil(Math.random() * 250) } = {}) => {
  const r = await fetch(APP + path, { method: body ? "POST" : "GET", headers: { ...(cookie ? { cookie } : {}), "x-forwarded-for": ip, "content-type": "application/json", "user-agent": "Prueba/1.0 \x93raro\x94" }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  const pdf = r.headers.get("content-type")?.includes("pdf");
  return { status: r.status, j: pdf ? null : await r.json().catch(() => null), pdf: pdf ? Buffer.from(await r.arrayBuffer()) : null };
};
const run = (body, espacio = A) => pedir(`/api/admin/hub/${espacio}/agreements`, { cookie: sesion.run, body });
const correos = (to) => readFileSync(CORREO_FALSO, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((m) => m.to === to);
const codigoDe = (to) => correos(to).filter((m) => /código/.test(m.subject)).at(-1).subject.slice(0, 6);

const datos = {
  f1_nombre: "Ana Ñandú", f1_doc: "20123456", f1_email: mail("ana"), empresa: "Empresa A", domicilio: "Calle 1", dos_firmantes: "si", f2_nombre: "Beto Díaz", f2_doc: "20123457", f2_email: mail("beto"),
  run_firmante: "Persona de RUN", run_cargo: "socio gerente", run_doc: "20123458", run_email: mail("firmarun"), web: "si", objeto: "un sistema", alcance: "ventas", precio: "3450000", iva: "sin_iva", anticipo_pct: "50", semanas: "8", garantia: "2",
};
async function enviado(cambios = {}) {
  const { j } = await run({ action: "create" });
  assert.equal((await run({ action: "save", id: j.id, rev: 1, title: "Acuerdo de prueba", fields: { ...datos, ...cambios } })).status, 200);
  const r = await run({ action: "send", id: j.id, rev: 2 });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const ac = r.j.acuerdos.find((x) => x.id === j.id);
  const links = {};
  for (const f of ac.firmantes) links[f.name] = `/api/firma/${(await run({ action: "link", id: j.id, signer: f.id })).j.link.split("/firmar/")[1]}`;
  return { id: j.id, ac, links, sha: ac.sha };
}
const firma = (x, documento, codigo, mas = {}) => ({ action: "firmar", documento, codigo, acepto: true, sha: x.sha, firma: PNG, ...mas });

before(async () => {
  await admin.storage.createBucket("lead-files", { public: false });
  const { error } = await admin.from("hub_profiles").insert([{ user_id: A, company_name: "Empresa A", subscription_status: "active" }, { user_id: B, company_name: "Empresa B", subscription_status: "active" }]);
  assert.equal(error, null);
  for (const [k, email, espacio] of [["run", "hola@run72.app"], ["ana", mail("ana"), A], ["otro", mail("otro"), B]]) {
    let { data } = await admin.auth.admin.createUser({ email, password: CLAVE, email_confirm: true });
    if (!data.user) {
      const u = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.find((x) => x.email === email);
      await admin.auth.admin.updateUserById(u.id, { password: CLAVE });
      data = { user: u };
    }
    if (espacio) assert.equal((await admin.from("hub_members").insert({ user_id: data.user.id, space_id: espacio, email })).error, null);
    sesion[k] = await entrar(email);
  }
});

test("sin sesión de RUN no se puede ver ni tocar nada", async () => {
  for (const cookie of [undefined, sesion.ana]) {
    assert.equal((await pedir(`/api/admin/hub/${A}/agreements`, { cookie })).status, 401);
    assert.equal((await pedir(`/api/admin/hub/${A}/agreements`, { cookie, body: { action: "create" } })).status, 401);
    assert.equal((await pedir(`/api/admin/hub/${A}/agreements/pdf?id=${A}`, { cookie })).status, 401);
  }
  assert.equal((await pedir("/api/hub/agreements")).status, 401);
});

test("con datos faltantes no se manda, y dice cuáles", async () => {
  const { j } = await run({ action: "create" });
  const r = await run({ action: "send", id: j.id, rev: 1 });
  assert.equal(r.status, 400);
  assert.match(r.j.error, /Domicilio/);
  assert.ok((await pedir(`/api/admin/hub/${A}/agreements/pdf?id=${j.id}`, { cookie: sesion.run })).pdf, "el borrador se puede ver en PDF");
  assert.ok(!(await pedir("/api/hub/agreements", { cookie: sesion.ana })).j.acuerdos.some((x) => x.id === j.id), "el cliente no ve borradores");
  assert.equal((await run({ action: "save", id: j.id, rev: 1, title: "x", fields: {} }, B)).status, 404, "no se llega desde otra empresa");
  assert.equal((await run({ action: "save", id: j.id, rev: 9, title: "x", fields: {} })).status, 409, "no pisa otra pestaña");
  assert.equal((await run({ action: "delete", id: j.id })).status, 200);
});

test("recorrido completo: firman tres, queda el registro y no se puede tocar", async () => {
  const x = await enviado();
  const ana = x.links["Ana Ñandú"], beto = x.links["Beto Díaz"], deRun = x.links["Persona de RUN"];

  // Cerrado: no se edita ni se borra.
  assert.equal((await run({ action: "save", id: x.id, rev: 2, title: "otro", fields: datos })).status, 409);
  assert.equal((await run({ action: "delete", id: x.id })).status, 409);
  assert.equal((await run({ action: "send", id: x.id, rev: 2 })).status, 409);

  const ver = await pedir(ana);
  assert.equal(ver.status, 200);
  assert.ok(!JSON.stringify(ver.j).includes(mail("ana")) && !JSON.stringify(ver.j).includes(mail("beto")), "no muestra emails completos");
  assert.equal(sha((await pedir(`${ana}/pdf`)).pdf), x.sha, "el PDF es el de la huella");
  await pedir(ana, { body: { action: "abrir" } });
  await pedir(ana, { body: { action: "abrir" } });

  // El cliente lo ve en su Hub, con su link; la otra empresa no.
  const hub = (await pedir("/api/hub/agreements", { cookie: sesion.ana })).j.acuerdos.find((a) => a.id === x.id);
  assert.ok(hub.firmar.endsWith(ana.split("/").at(-1)));
  assert.deepEqual((await pedir("/api/hub/agreements", { cookie: sesion.otro })).j.acuerdos, []);
  assert.equal((await pedir(`/api/hub/agreements/pdf?id=${x.id}`, { cookie: sesion.otro })).status, 404);
  assert.ok((await pedir(`/api/hub/agreements/pdf?id=${x.id}`, { cookie: sesion.ana })).pdf);

  // Sin código no se firma; y el código es de cada uno.
  assert.equal((await pedir(ana, { body: firma(x, "20123456", "123456") })).j.motivo, "codigo_vencido");
  assert.equal((await pedir(ana, { body: { action: "codigo" } })).status, 200);
  assert.equal((await pedir(ana, { body: { action: "codigo" } })).status, 429);
  const cod = codigoDe(mail("ana"));
  assert.equal((await pedir(beto, { body: firma(x, "20123457", cod) })).status, 400, "el código de Ana no sirve para Beto");
  assert.equal((await pedir(ana, { body: firma(x, "20123456", cod, { acepto: false }) })).status, 400);
  assert.equal((await pedir(ana, { body: firma(x, "20123456", cod, { sha: "0".repeat(64) }) })).j.motivo, "otro_documento");
  assert.equal((await pedir(ana, { body: firma(x, "99999999", cod) })).j.motivo, "documento_no_coincide");
  assert.equal((await pedir(ana, { body: firma(x, "20123456", cod, { firma: "data:image/png;base64,AAAA" }) })).status, 400);

  // Diez envíos a la vez: una sola firma.
  const rs = await Promise.all(Array.from({ length: 10 }, () => pedir(ana, { body: firma(x, "20.123.456", cod) })));
  assert.equal(rs.filter((r) => r.status === 200).length, 1);
  assert.ok(rs.filter((r) => r.status !== 200).every((r) => r.j.motivo === "ya_firmo"));

  for (const [l, doc, m, f] of [[beto, "20123457", "beto", null], [deRun, "20123458", "firmarun", PNG]]) {
    assert.equal((await pedir(l, { body: { action: "codigo" } })).status, 200);
    const r = await pedir(l, { body: firma(x, doc, codigoDe(mail(m)), { firma: f }) });
    assert.equal(r.status, 200, JSON.stringify(r.j));
    assert.equal(r.j.completo, m === "firmarun");
  }

  const fin = (await pedir(`/api/admin/hub/${A}/agreements`, { cookie: sesion.run })).j.acuerdos.find((a) => a.id === x.id);
  assert.equal(fin.status, "firmado");
  assert.deepEqual(fin.eventos.map((e) => e.type), ["enviado", "abierto", "codigo_enviado", "firmado", "codigo_enviado", "firmado", "codigo_enviado", "firmado", "completo", "documento_final"]);
  for (const m of ["ana", "beto", "firmarun"]) assert.equal(correos(mail(m)).filter((c) => /^Firmado/.test(c.subject) && c.adjuntos.length === 1).length, 1, "un ejemplar por persona");
  const bajadas = await Promise.all([pedir(`${beto}/pdf`), pedir(`/api/hub/agreements/pdf?id=${x.id}`, { cookie: sesion.ana }), pedir(`/api/admin/hub/${A}/agreements/pdf?id=${x.id}`, { cookie: sesion.run })]);
  assert.equal(new Set(bajadas.map((b) => sha(b.pdf))).size, 1, "todos bajan el mismo archivo");
  const { data: fila } = await admin.from("hub_agreements").select("final_sha256").eq("id", x.id).single();
  assert.equal(sha(bajadas[0].pdf), fila.final_sha256);
  assert.ok((await PDFDocument.load(bajadas[0].pdf)).getPageCount() >= 3);
  if (process.env.GUARDAR_PDF) (await import("node:fs")).writeFileSync(process.env.GUARDAR_PDF, bajadas[0].pdf);

  assert.equal((await admin.rpc("hub_agreement_verify", { p_id: x.id })).data, true);
  assert.equal((await run({ action: "void", id: x.id, reason: "x" })).status, 409, "lo firmado no se anula");
  assert.equal((await pedir(ana, { body: { action: "codigo" } })).j.motivo, "ya_firmo");
  // Ni siquiera el servidor puede escribir directo en las tablas.
  for (const [t, v] of [["hub_agreements", { title: "x" }], ["hub_agreement_signers", { name: "x" }], ["hub_agreement_events", { type: "x" }]]) {
    assert.equal((await admin.from(t).update(v).eq(t === "hub_agreements" ? "id" : "agreement_id", x.id)).error?.code, "42501");
    assert.equal((await admin.from(t).delete().eq(t === "hub_agreements" ? "id" : "agreement_id", x.id)).error?.code, "42501");
  }
  const anon = createClient(SB, AK);
  assert.ok((await anon.from("hub_agreements").select("id")).error);
  assert.ok((await anon.rpc("hub_signature_code", { p_token_hash: "x", p_code_hash: "x" })).error);
  const del = await fetch(`${APP}/api/admin/hub`, { method: "DELETE", headers: { cookie: sesion.run, "content-type": "application/json" }, body: JSON.stringify({ userId: A, confirm: "Empresa A" }) });
  assert.equal(del.status, 409, "una empresa con acuerdos firmados no se borra");
});

test("cinco intentos fallidos gastan el código", async () => {
  const x = await enviado();
  const ana = x.links["Ana Ñandú"];
  await pedir(ana, { body: { action: "codigo" } });
  const cod = codigoDe(mail("ana"));
  const malo = cod === "000000" ? "000001" : "000000";
  const rs = await Promise.all(Array.from({ length: 8 }, () => pedir(ana, { body: firma(x, "20123456", malo) })));
  assert.equal(rs.filter((r) => r.j.motivo === "codigo_incorrecto").length, 5);
  assert.equal((await pedir(ana, { body: firma(x, "20123456", cod) })).j.motivo, "codigo_vencido", "ni con el correcto");
});

test("anulado: el link deja de servir y la copia arranca en borrador", async () => {
  const x = await enviado();
  const ana = x.links["Ana Ñandú"];
  await pedir(ana, { body: { action: "codigo" } });
  assert.equal((await run({ action: "void", id: x.id, reason: "Cambió el precio" })).status, 200);
  assert.equal((await pedir(ana, { body: firma(x, "20123456", codigoDe(mail("ana"))) })).j.motivo, "cerrado");
  assert.equal((await pedir(`${ana}/pdf`)).status, 404);
  assert.ok(!(await pedir("/api/hub/agreements", { cookie: sesion.ana })).j.acuerdos.some((a) => a.id === x.id));
  const c = await run({ action: "create", id: x.id });
  const copia = c.j.acuerdos.find((a) => a.id === c.j.id);
  assert.equal(copia.status, "borrador");
  assert.equal(copia.fields.precio, "3450000");
});

test("un link inventado no abre nada", async () => {
  for (const t of ["x", "A".repeat(43), "..%2f"]) assert.equal((await pedir(`/api/firma/${t}`)).status, 404);
});
