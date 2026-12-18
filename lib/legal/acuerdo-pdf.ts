import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { documento, type Contenido, type Tramo } from "./acuerdo";

const A4: [number, number] = [595.28, 841.89];
const X = 62;
const ANCHO = A4[0] - X * 2;
const ARRIBA = A4[1] - 54;
const ABAJO = 58;
const NEGRO = rgb(0.07, 0.07, 0.07);
const GRIS = rgb(0.4, 0.4, 0.4);
const LINEA = rgb(0.73, 0.73, 0.73);

/**
 * Ancho con el que el texto se dibuja de verdad. pdf-lib mide descontando el espaciado fino entre pares ("TA", "AV"),
 * pero después no lo aplica al dibujar: medido de corrido, las palabras quedarían pegadas.
 */
const medir = (f: PDFFont, t: string, size: number) => [...t].reduce((n, c) => n + f.widthOfTextAtSize(c, size), 0);

type Pal = { t: string; b: boolean; pegada: boolean };

/** Escribe de arriba hacia abajo y abre páginas cuando hace falta. */
class Hoja {
  page!: PDFPage;
  y = 0;
  readonly doc: PDFDocument;
  readonly n: PDFFont;
  readonly b: PDFFont;
  constructor(doc: PDFDocument, n: PDFFont, b: PDFFont) {
    this.doc = doc;
    this.n = n;
    this.b = b;
    this.nueva();
  }
  nueva() { this.page = this.doc.addPage(A4); this.y = ARRIBA; }
  lugar(alto: number) { if (this.y - alto < ABAJO) this.nueva(); }

  /** Renglones de palabras con su tipografía; corta una palabra más ancha que el renglón (mails, navegador). */
  private renglones(tramos: Tramo[], size: number, ancho: number): { pal: Pal[]; w: number }[] {
    const pals: Pal[] = [];
    let espacio = true;
    for (const tr of tramos) {
      for (const x of tr.t.split(/( )/)) {
        if (x === " ") { espacio = true; continue; }
        if (!x) continue;
        let resto = x;
        const f = tr.b ? this.b : this.n;
        let pegada = !espacio;
        while (medir(f, resto, size) > ancho) {
          let k = resto.length - 1;
          while (k > 1 && medir(f, resto.slice(0, k), size) > ancho) k--;
          pals.push({ t: resto.slice(0, k), b: !!tr.b, pegada });
          resto = resto.slice(k);
          pegada = false;
        }
        pals.push({ t: resto, b: !!tr.b, pegada });
        espacio = false;
      }
    }
    // Lo que va pegado (una coma después de una negrita) no se separa de lo anterior.
    const grupos: Pal[][] = [];
    for (const p of pals) (p.pegada && grupos.length ? grupos[grupos.length - 1] : (grupos.push([]), grupos[grupos.length - 1])).push(p);
    const esp = medir(this.n, " ", size);
    const anchoDe = (g: Pal[]) => g.reduce((s, p) => s + medir((p.b ? this.b : this.n), p.t, size), 0);
    const out: { pal: Pal[]; w: number }[] = [];
    for (const g of grupos) {
      const w = anchoDe(g);
      const u = out[out.length - 1];
      if (u && u.w + esp + w <= ancho) { u.pal.push({ ...g[0], pegada: false }, ...g.slice(1)); u.w += esp + w; }
      else out.push({ pal: g, w });
    }
    return out;
  }

  texto(tramos: Tramo[], o: { size?: number; x?: number; ancho?: number; align?: "just" | "centro" | "izq"; color?: typeof NEGRO; alto?: number; despues?: number } = {}) {
    const { size = 9.6, x = X, ancho = ANCHO, align = "just", color = NEGRO, alto = size * 1.38, despues = 5 } = o;
    const rs = this.renglones(tramos, size, ancho);
    rs.forEach((r, i) => {
      // Sin renglones sueltos: los dos primeros y los dos últimos van juntos.
      if (i === 0 || i === rs.length - 2) this.lugar(alto * Math.min(2, rs.length - i));
      this.lugar(alto);
      const huecos = r.pal.filter((p, j) => j > 0 && !p.pegada).length;
      const esp = medir(this.n, " ", size);
      const extra = align === "just" && i < rs.length - 1 && huecos ? (ancho - r.w) / huecos : 0;
      let cx = align === "centro" ? x + (ancho - r.w) / 2 : x;
      r.pal.forEach((p, j) => {
        const f = p.b ? this.b : this.n;
        if (j > 0 && !p.pegada) cx += esp + extra;
        this.page.drawText(p.t, { x: cx, y: this.y - size, size, font: f, color });
        cx += medir(f, p.t, size);
      });
      this.y -= alto;
    });
    this.y -= despues;
  }

  titulo(t: string) {
    this.lugar(10.4 + 7 + 30);
    this.y -= 6;
    this.texto([{ t, b: true }], { size: 10.4, align: "izq", despues: 2.5 });
  }

  tabla(filas: string[][]) {
    const cols = [0.28, 0.22, 0.5].map((c) => c * ANCHO);
    const alto = 19;
    this.lugar(alto * filas.length + 8);
    this.y -= 2;
    filas.forEach((f, i) => {
      let x = X;
      f.forEach((t, j) => {
        this.page.drawRectangle({ x, y: this.y - alto, width: cols[j], height: alto, borderColor: LINEA, borderWidth: 0.6, color: i === 0 ? rgb(0.94, 0.94, 0.94) : undefined });
        this.page.drawText(t, { x: x + 6, y: this.y - 12.6, size: 9, font: i === 0 ? this.b : this.n, color: NEGRO });
        x += cols[j];
      });
      this.y -= alto;
    });
    this.y -= 8;
  }
}

function pie(doc: PDFDocument, f: PDFFont, desde: number, total: number, texto: string) {
  doc.getPages().forEach((p, i) => {
    if (i < desde) return;
    p.drawText(texto, { x: X, y: 30, size: 7, font: f, color: GRIS });
    const n = `${i + 1} / ${total}`;
    p.drawText(n, { x: A4[0] - X - medir(f, n, 7), y: 30, size: 7, font: f, color: GRIS });
  });
}

/** PDF que se firma: el acuerdo completo, con quiénes firman. */
export async function pdfAcuerdo(c: Contenido, id: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${c.titulo}${c.subtitulo ? ` — ${c.subtitulo}` : ""}`);
  doc.setAuthor("Flips SRL (RUN)");
  doc.setLanguage("es-AR");
  const h = new Hoja(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));
  h.texto([{ t: c.titulo, b: true }], { size: 13.5, align: "centro", despues: 2 });
  if (c.subtitulo) h.texto([{ t: c.subtitulo }], { size: 9.5, align: "centro", color: GRIS, despues: 8 });
  for (const b of c.bloques) {
    if (b.tipo === "titulo") h.titulo(b.t);
    else if (b.tipo === "tabla") h.tabla(b.filas);
    else h.texto(b.tramos);
  }
  const w = ANCHO / c.firmantes.length;
  h.lugar(54);
  h.y -= 12;
  const y = h.y;
  c.firmantes.forEach((f, i) => {
    h.y = y;
    const o = { x: X + w * i + 4, ancho: w - 8, align: "centro" as const, despues: 1 };
    h.texto([{ t: f.linea1, b: true }], { ...o, size: 9 });
    h.texto([{ t: f.linea2 }], { ...o, size: 8.5, color: GRIS });
    h.texto([{ t: "Firma electrónica: ver registro adjunto" }], { ...o, size: 7.5, color: GRIS });
  });
  pie(doc, h.n, 0, doc.getPageCount(), `Acuerdo ${id}`);
  return doc.save();
}

export type FirmaFinal = { name: string; role: string | null; doc: string; email: string; party: string; signed_at: string; signature: string | null; ip: string | null; user_agent: string | null };
export type Evento = { seq: number; type: string; at: string; detail: Record<string, unknown>; hash: string };

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Argentina/Buenos_Aires", hour12: false }).format(new Date(iso)).replace(/\s+/g, " ");
/** Texto ajeno (el navegador lo manda el firmante): lo que la fuente no sabe escribir se cambia por "?". */
const escribible = (s: string) => s.replace(/[^\x20-\x7e\u00a1-\u00ff]/g, "?").slice(0, 300);

export const EVENTO: Record<string, string> = {
  enviado: "Enviado a firmar",
  abierto: "Abrió el acuerdo",
  codigo_enviado: "Se le mandó el código por email",
  firmado: "Firmó",
  completo: "Firmaron todos",
  documento_final: "Se guardó el documento firmado",
  anulado: "Anulado",
};

/** Mismo PDF que se firmó + las firmas y el registro de cómo se firmó. */
export async function pdfFirmado(original: Uint8Array, d: { id: string; sha: string; firmas: FirmaFinal[]; eventos: Evento[]; conformidad: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.load(original);
  const previas = doc.getPageCount();
  const h = new Hoja(doc, await doc.embedFont(StandardFonts.Helvetica), await doc.embedFont(StandardFonts.HelveticaBold));
  h.texto([{ t: "REGISTRO DE FIRMA ELECTRÓNICA", b: true }], { size: 13, align: "centro", despues: 8 });
  h.texto([{ t: `Estas hojas acompañan al acuerdo ${d.id}, de ${previas} páginas. Cada persona firmó con un enlace personal y un código de un solo uso enviado a su email. Horas de Argentina.` }], { size: 9 });
  h.texto([{ t: "Huella del documento firmado (SHA-256): ", b: true }, { t: d.sha }], { size: 8.5, align: "izq", despues: 8 });

  for (const f of d.firmas) {
    h.lugar(140);
    const y0 = h.y;
    h.y -= 10;
    const o = { x: X + 10, ancho: ANCHO - 190, align: "izq" as const, size: 8.5, despues: 1 };
    h.texto([{ t: f.name, b: true }], { ...o, size: 10.5, despues: 2 });
    h.texto([{ t: `${f.party === "prestador" ? "Por Flips SRL (Prestador)" : "Cliente"}${f.role ? ` · ${f.role}` : ""}`.slice(0, 110) }], { ...o, color: GRIS });
    h.texto([{ t: documento(f.doc) }], o);
    h.texto([{ t: `Email verificado con código: ${f.email}` }], o);
    h.texto([{ t: `Firmó el ${fechaHora(f.signed_at)}` }], o);
    h.texto([{ t: `IP ${escribible(f.ip ?? "sin dato")}` }], o);
    h.texto([{ t: escribible(f.user_agent ?? "").slice(0, 130) }], { ...o, size: 6.5, color: GRIS });
    const alto = Math.max(98, y0 - h.y + 8);
    h.page.drawRectangle({ x: X, y: y0 - alto, width: ANCHO, height: alto, borderColor: LINEA, borderWidth: 0.6 });
    const cx = X + ANCHO - 170;
    if (f.signature) {
      const img = await doc.embedPng(f.signature);
      const e = img.scaleToFit(156, 66);
      h.page.drawImage(img, { x: cx + (160 - e.width) / 2, y: y0 - 80 + (66 - e.height) / 2, width: e.width, height: e.height });
    } else {
      const it = await doc.embedFont(StandardFonts.TimesRomanItalic);
      const size = Math.min(18, (156 / medir(it, f.name, 18)) * 18);
      h.page.drawText(f.name, { x: cx + (160 - medir(it, f.name, size)) / 2, y: y0 - 56, size, font: it, color: NEGRO });
    }
    h.page.drawLine({ start: { x: cx, y: y0 - 84 }, end: { x: cx + 160, y: y0 - 84 }, thickness: 0.6, color: GRIS });
    h.y = y0 - alto - 10;
  }

  h.texto([{ t: "Al firmar, cada persona declaró: ", b: true }, { t: `“${d.conformidad}”` }], { size: 8.5, despues: 4 });
  h.titulo("Historial");
  for (const e of d.eventos) {
    const quien = typeof e.detail.firmante === "string" ? ` · ${e.detail.firmante}` : "";
    h.texto([{ t: `${e.seq}. ${fechaHora(e.at)} · ${EVENTO[e.type] ?? e.type}${quien}` }], { size: 8.5, align: "izq", despues: 0 });
    h.texto([{ t: e.hash }], { size: 6.5, align: "izq", color: GRIS, despues: 3 });
  }
  h.texto([{ t: "Cada línea del historial incluye la huella de la anterior: si se cambiara una, dejarían de coincidir todas las que siguen." }], { size: 8, color: GRIS });
  pie(doc, h.n, previas, doc.getPageCount(), `Acuerdo ${d.id} · Registro de firma`);
  doc.setModificationDate(new Date());
  return doc.save();
}
