import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import { BUCKET } from "./storage";
import { decrypt, encrypt } from "./crypto";
import { sendEmail } from "./email";
import { pdfFirmado, type Evento, type FirmaFinal } from "./legal/acuerdo-pdf";
import { CONFORMIDAD, type Contenido, type Datos } from "./legal/acuerdo";

/** Acuerdos con firma electrónica. Solo servidor (service role). Las reglas viven en supabase/migration_hub_acuerdos.sql. */

export const sha256 = (v: string | Uint8Array) => crypto.createHash("sha256").update(v).digest("hex");
const sitio = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.run72.app").replace(/\/$/, "");
export const linkFirma = (token: string) => `${sitio()}/firmar/${token}`;

/** Link personal: 256 bits al azar. En la base queda su huella (para entrar) y cifrado (para volver a copiarlo). */
export function nuevoToken(): { token_hash: string; token_enc: string } | null {
  const token = crypto.randomBytes(32).toString("base64url");
  const token_enc = encrypt(token);
  return token_enc ? { token_hash: sha256(token), token_enc } : null;
}
export const abrirToken = (enc: string) => decrypt(enc) || null;

export const nuevoCodigo = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
/** El código se guarda mezclado con el link, que la base no conoce: leyendo la base no se puede adivinar. */
export const huellaCodigo = (token: string, codigo: string) => sha256(`${token}:${codigo}`);

export type Firmante = {
  id: string; sort: number; party: "prestador" | "cliente"; name: string; role: string | null; doc: string; email: string;
  token_enc: string; opened_at: string | null; code_sent_at: string | null; signed_at: string | null; signature: string | null; ip: string | null; user_agent: string | null;
};
export type Acuerdo = {
  id: string; space_id: string; title: string; fields: Datos; rev: number; status: "borrador" | "enviado" | "firmado" | "anulado";
  snapshot: Contenido | null; doc_path: string | null; doc_sha256: string | null; final_path: string | null; final_sha256: string | null;
  sent_at: string | null; signed_at: string | null; void_reason: string | null; created_at: string; updated_at: string;
};
const COLS = "id, space_id, title, fields, rev, status, snapshot, doc_path, doc_sha256, final_path, final_sha256, sent_at, signed_at, void_reason, created_at, updated_at";
const FIRMA_COLS = "id, agreement_id, sort, party, name, role, doc, email, token_enc, opened_at, code_sent_at, signed_at, signature, ip, user_agent";

function seguro<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

export async function rpc(admin: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<string> {
  return seguro(await admin.rpc(fn, args)) as string;
}

export async function acuerdosDe(admin: SupabaseClient, spaceId: string) {
  const lista = seguro(await admin.from("hub_agreements").select(COLS).eq("space_id", spaceId).order("created_at", { ascending: false })) as Acuerdo[];
  if (!lista.length) return [];
  const ids = lista.map((a) => a.id);
  const [f, e] = await Promise.all([
    admin.from("hub_agreement_signers").select(FIRMA_COLS).in("agreement_id", ids).order("sort"),
    admin.from("hub_agreement_events").select("agreement_id, seq, type, at, detail, hash").in("agreement_id", ids).order("seq"),
  ]);
  const firmantes = seguro(f) as (Firmante & { agreement_id: string })[];
  const eventos = seguro(e) as (Evento & { agreement_id: string })[];
  return lista.map((a) => ({ a, firmantes: firmantes.filter((x) => x.agreement_id === a.id), eventos: eventos.filter((x) => x.agreement_id === a.id) }));
}

export async function acuerdoPorToken(admin: SupabaseClient, token: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const yo = seguro(await admin.from("hub_agreement_signers").select("id, agreement_id").eq("token_hash", sha256(token)).maybeSingle()) as { id: string; agreement_id: string } | null;
  if (!yo) return null;
  const a = seguro(await admin.from("hub_agreements").select(COLS).eq("id", yo.agreement_id).single()) as Acuerdo;
  const firmantes = seguro(await admin.from("hub_agreement_signers").select(FIRMA_COLS).eq("agreement_id", a.id).order("sort")) as Firmante[];
  return { a, firmantes, yo: firmantes.find((f) => f.id === yo.id)! };
}

export async function guardarPdf(admin: SupabaseClient, path: string, bytes: Uint8Array): Promise<void> {
  const { error } = await admin.storage.from(BUCKET).upload(path, bytes, { contentType: "application/pdf", upsert: false });
  if (error) throw new Error("No se pudo guardar el PDF.");
}

async function leerPdf(admin: SupabaseClient, path: string): Promise<Uint8Array> {
  const { data, error } = await admin.storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("No se pudo leer el PDF.");
  return new Uint8Array(await data.arrayBuffer());
}

/** Devuelve el PDF comprobando que sea, byte a byte, el que se registró. */
export async function pdfVerificado(admin: SupabaseClient, path: string, sha: string): Promise<Uint8Array> {
  const bytes = await leerPdf(admin, path);
  if (sha256(bytes) !== sha) throw new Error("El PDF guardado no coincide con su huella.");
  return bytes;
}

/**
 * PDF con las firmas. Se arma una sola vez, cuando firmaron todos; si algo se cortó en el medio,
 * la próxima descarga lo completa. Devuelve `nuevo` para avisar por mail una sola vez.
 */
export async function asegurarFinal(admin: SupabaseClient, id: string): Promise<{ bytes: Uint8Array; nuevo: boolean }> {
  const leer = async () => seguro(await admin.from("hub_agreements").select(COLS).eq("id", id).single()) as Acuerdo;
  const a = await leer();
  if (a.status !== "firmado") throw new Error("Todavía faltan firmas.");
  if (a.final_path) return { bytes: await pdfVerificado(admin, a.final_path, a.final_sha256!), nuevo: false };

  const original = await pdfVerificado(admin, a.doc_path!, a.doc_sha256!);
  const firmas = seguro(await admin.from("hub_agreement_signers").select(FIRMA_COLS).eq("agreement_id", id).order("sort")) as FirmaFinal[];
  const eventos = seguro(await admin.from("hub_agreement_events").select("seq, type, at, detail, hash").eq("agreement_id", id).order("seq")) as Evento[];
  const bytes = await pdfFirmado(original, { id, sha: a.doc_sha256!, firmas, eventos, conformidad: CONFORMIDAD });
  // Nombre propio por intento: si dos descargas lo arman a la vez, queda registrada una sola.
  const path = `acuerdos/${a.space_id}/${id}/firmado-${crypto.randomUUID()}.pdf`;
  await guardarPdf(admin, path, bytes);
  if ((await rpc(admin, "hub_agreement_finish", { p_id: id, p_path: path, p_sha: sha256(bytes) })) === "ok") return { bytes, nuevo: true };
  const b = await leer();
  return { bytes: await pdfVerificado(admin, b.final_path!, b.final_sha256!), nuevo: false };
}

/** Firma dibujada: PNG chico y que el PDF pueda incrustar. Se prueba antes de firmar, no después. */
export async function firmaDibujada(v: unknown): Promise<{ ok: true; png: string | null } | { ok: false }> {
  if (v == null || v === "") return { ok: true, png: null };
  if (typeof v !== "string" || v.length > 300_000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(v)) return { ok: false };
  const buf = Buffer.from(v.slice(22), "base64");
  if (buf.length < 33 || buf.readUInt32BE(16) > 2000 || buf.readUInt32BE(20) > 1000) return { ok: false };
  try {
    const img = await (await PDFDocument.create()).embedPng(buf);
    await img.embed();
    return { ok: true, png: v };
  } catch {
    return { ok: false };
  }
}

// ---------------- Mails ----------------
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const marco = (cuerpo: string) => `<div style="font-family:system-ui,-apple-system,sans-serif;color:#16181d;max-width:520px;margin:auto;padding:24px;line-height:1.55;font-size:15px">${cuerpo}<p style="color:#7a808c;font-size:12px;margin-top:28px">RUN · Flips SRL · run72.app</p></div>`;

export function mailCodigo(f: { name: string; email: string }, codigo: string, titulo: string) {
  return sendEmail({
    to: f.email,
    subject: `${codigo} es tu código para firmar`,
    html: marco(`<p>Hola ${esc(f.name)}:</p><p>Tu código para firmar <strong>${esc(titulo)}</strong> es:</p><p style="font-size:30px;font-weight:600;letter-spacing:6px;margin:16px 0">${codigo}</p><p>Vence en 15 minutos. No se lo pases a nadie: con este código se firma a tu nombre. Si no estabas por firmar nada, ignorá este mail.</p>`),
    text: `Tu código para firmar "${titulo}" es ${codigo}. Vence en 15 minutos. No se lo pases a nadie.`,
  });
}

export function mailLink(f: { name: string; email: string }, titulo: string, link: string) {
  return sendEmail({
    to: f.email,
    subject: `Para firmar: ${titulo}`,
    html: marco(`<p>Hola ${esc(f.name)}:</p><p>Ya podés leer y firmar <strong>${esc(titulo)}</strong>. Se firma desde el celular o la computadora, en un par de minutos.</p><p style="margin:24px 0"><a href="${esc(link)}" style="background:#16181d;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">Leer y firmar</a></p><p>Este enlace es personal: no lo reenvíes.</p>`),
    text: `Para leer y firmar "${titulo}": ${link}\nEste enlace es personal, no lo reenvíes.`,
  });
}

export function mailFirmado(f: { name: string; email: string }, titulo: string, pdf: Uint8Array, sha: string) {
  return sendEmail({
    to: f.email,
    subject: `Firmado: ${titulo}`,
    html: marco(`<p>Hola ${esc(f.name)}:</p><p>Ya firmaron todos. Te adjuntamos tu ejemplar de <strong>${esc(titulo)}</strong> con el registro de firmas. Guardalo.</p><p style="color:#7a808c;font-size:12px;word-break:break-all">Huella del archivo (SHA-256): ${sha}</p>`),
    text: `Ya firmaron todos. Te adjuntamos tu ejemplar de "${titulo}". Huella SHA-256: ${sha}`,
    attachments: [{ filename: "Acuerdo-firmado.pdf", content: Buffer.from(pdf).toString("base64") }],
  });
}

export function respuestaPdf(bytes: Uint8Array, nombre: string): Response {
  return new Response(Buffer.from(bytes), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${nombre}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
