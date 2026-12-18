/**
 * Acuerdo de desarrollo de RUN: datos que se completan en el Hub y texto que sale de ellos.
 * Puro (sin servidor): lo usan la pantalla de RUN, la de firma y el generador del PDF.
 */
import { RUN_LEGAL } from "./run";

export type Datos = Record<string, string>;
type Tipo = "texto" | "largo" | "entero" | "pesos" | "email" | "fecha" | "opcion" | "dni" | "cuit";
export type CampoDef = {
  k: string;
  label: string;
  grupo: string;
  tipo: Tipo;
  ayuda?: string;
  opcional?: boolean;
  opciones?: [string, string][];
  min?: number;
  max?: number;
  /** Solo se pide si este otro campo vale esto. */
  si?: [string, string];
};

const dos: [string, string] = ["dos_firmantes", "si"];
export const CAMPOS: CampoDef[] = [
  { k: "f1_nombre", label: "Nombre y apellido", grupo: "Cliente", tipo: "texto" },
  { k: "f1_doc", label: "DNI o CUIT", grupo: "Cliente", tipo: "dni", ayuda: "Lo escribe de nuevo al firmar" },
  { k: "f1_email", label: "Email", grupo: "Cliente", tipo: "email", ayuda: "Ahí le llega el código para firmar" },
  { k: "f1_rol", label: "En qué carácter firma", grupo: "Cliente", tipo: "texto", opcional: true, ayuda: "Ej: titular de la empresa" },
  { k: "empresa", label: "Empresa o negocio", grupo: "Cliente", tipo: "texto" },
  { k: "domicilio", label: "Domicilio", grupo: "Cliente", tipo: "texto" },
  { k: "dos_firmantes", label: "¿Firma otra persona del cliente?", grupo: "Cliente", tipo: "opcion", opciones: [["no", "No"], ["si", "Sí"]] },
  { k: "f2_nombre", label: "Nombre y apellido", grupo: "Segunda persona del cliente", tipo: "texto", si: dos },
  { k: "f2_doc", label: "DNI o CUIT", grupo: "Segunda persona del cliente", tipo: "dni", si: dos },
  { k: "f2_email", label: "Email", grupo: "Segunda persona del cliente", tipo: "email", si: dos, ayuda: "Tiene que ser distinto del de la otra persona" },
  { k: "f2_rol", label: "En qué carácter firma", grupo: "Segunda persona del cliente", tipo: "texto", opcional: true, si: dos },
  { k: "run_firmante", label: "Quién firma", grupo: "RUN (Flips SRL)", tipo: "texto" },
  { k: "run_cargo", label: "Cargo", grupo: "RUN (Flips SRL)", tipo: "texto", ayuda: "Ej: socio gerente" },
  { k: "run_doc", label: "DNI o CUIT", grupo: "RUN (Flips SRL)", tipo: "dni" },
  { k: "run_email", label: "Email", grupo: "RUN (Flips SRL)", tipo: "email" },
  { k: "web", label: "¿Incluye un sitio web?", grupo: "Trabajo", tipo: "opcion", opciones: [["no", "No"], ["si", "Sí"]] },
  { k: "objeto", label: "Qué se desarrolla", grupo: "Trabajo", tipo: "largo", max: 1500 },
  { k: "alcance", label: "Alcance", grupo: "Trabajo", tipo: "largo", max: 4000 },
  { k: "precio", label: "Precio total en pesos", grupo: "Precio y plazos", tipo: "pesos", min: 1, max: 999_999_999_999 },
  { k: "iva", label: "IVA", grupo: "Precio y plazos", tipo: "opcion", opciones: [["sin_iva", "Sin IVA"], ["mas_iva", "Más IVA"], ["incluido", "IVA incluido"]] },
  { k: "anticipo_pct", label: "Anticipo (%)", grupo: "Precio y plazos", tipo: "entero", min: 1, max: 99 },
  { k: "anticipo_fecha", label: "Anticipo pagado el", grupo: "Precio y plazos", tipo: "fecha", opcional: true, ayuda: "Vacío si todavía no se pagó" },
  { k: "semanas", label: "Plazo de entrega en semanas", grupo: "Precio y plazos", tipo: "entero", min: 1, max: 104 },
  { k: "garantia", label: "Garantía en meses", grupo: "Precio y plazos", tipo: "entero", min: 1, max: 24 },
];
const DEF = new Map(CAMPOS.map((c) => [c.k, c]));
export const GRUPOS = [...new Set(CAMPOS.map((c) => c.grupo))];

/** Valores con los que arranca un acuerdo nuevo. Lo que no se sabe queda vacío, nunca inventado. */
export function datosIniciales(empresa: string | null): Datos {
  return {
    empresa: limpiar(empresa ?? "").slice(0, 200),
    dos_firmantes: "no",
    web: "no",
    iva: "mas_iva",
    anticipo_pct: "50",
    garantia: "2",
    run_firmante: RUN_LEGAL.firmante,
    run_email: "",
  };
}

// Caracteres que el PDF puede escribir con sus fuentes estándar (español completo).
const PERMITIDOS = /^[\x20-\x7e\u00a1-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026\u20ac]*$/;
/** Una sola línea y sin las marcas que usa el propio documento para la negrita y los huecos. */
export const limpiar = (v: string) => v.replace(/[\u00a0\u202f\s]+/g, " ").replace(/[*⟦⟧]/g, "").trim();
export const soloNumeros = (v: string) => v.replace(/\D/g, "");

export function cuitValido(d: string): boolean {
  if (!/^\d{11}$/.test(d)) return false;
  const suma = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((n, p, i) => n + p * Number(d[i]), 0);
  const v = (11 - (suma % 11)) % 11;
  return v !== 10 && v === Number(d[10]);
}

/** Deja solo campos conocidos, recortados y sin formato. Lo inválido se conserva para poder corregirlo. */
export function normalizar(entrada: unknown): Datos {
  const src = (entrada && typeof entrada === "object" ? entrada : {}) as Record<string, unknown>;
  const out: Datos = {};
  for (const c of CAMPOS) {
    const crudo = src[c.k];
    if (typeof crudo !== "string") continue;
    let v = limpiar(crudo).slice(0, c.tipo === "largo" ? c.max : 200);
    if (c.tipo === "pesos" || c.tipo === "dni") v = soloNumeros(v).slice(0, 15);
    if (c.tipo === "email") v = v.toLowerCase();
    out[c.k] = v;
  }
  return out;
}

export const seUsa = (c: CampoDef, d: Datos) => !c.si || d[c.si[0]] === c.si[1];

/** Motivo por el que un campo no está bien, o null. */
export function errorDe(c: CampoDef, d: Datos): string | null {
  if (!seUsa(c, d)) return null;
  const v = d[c.k] ?? "";
  if (!v) return c.opcional ? null : "Falta completar";
  if (!PERMITIDOS.test(v)) return "Tiene un símbolo que el PDF no puede mostrar";
  if (c.tipo === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Email inválido";
  if (c.tipo === "opcion" && !c.opciones!.some(([o]) => o === v)) return "Opción inválida";
  if (c.tipo === "dni" && !(v.length === 7 || v.length === 8 || cuitValido(v))) return v.length === 11 ? "Ese CUIT no existe, revisá los números" : "Tiene que ser un DNI (7 u 8 números) o un CUIT (11)";
  if (c.tipo === "entero" || c.tipo === "pesos") {
    const n = Number(v);
    if (!/^\d+$/.test(v) || n < c.min! || n > c.max!) return `Tiene que ser un número entre ${c.min} y ${c.max!.toLocaleString("es-AR")}`;
  }
  if (c.tipo === "fecha" && !fechaCorta(v)) return "Fecha inválida";
  if (c.k === "f2_email" && v === d.f1_email) return "Cada persona necesita su propio email";
  if ((c.k === "f2_doc") && v === d.f1_doc) return "Es el mismo documento que el de la otra persona";
  if (c.k === "run_email" && (v === d.f1_email || (d.dos_firmantes === "si" && v === d.f2_email))) return "Es el mismo email que el del cliente";
  return null;
}

export type Faltante = { k: string; label: string; grupo: string; motivo: string };
/** Todo lo que falta o está mal. Con la lista vacía, el acuerdo se puede mandar a firmar. */
export function faltantes(d: Datos): Faltante[] {
  return CAMPOS.flatMap((c) => {
    const motivo = errorDe(c, d);
    return motivo ? [{ k: c.k, label: c.label, grupo: c.grupo, motivo }] : [];
  });
}

// ---------------- Formatos ----------------

export function fechaCorta(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const f = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return f.getUTCMonth() === +m[2] - 1 && f.getUTCDate() === +m[3] && +m[1] > 2000 ? `${m[3]}/${m[2]}/${m[1]}` : null;
}

export function documento(d: string): string {
  return d.length === 11 ? `CUIT ${d.slice(0, 2)}-${d.slice(2, 10)}-${d[10]}` : `DNI ${d.replace(/\B(?=(\d{3})+$)/g, ".")}`;
}

export const pesos = (n: number) => `$${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;

const U = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const D10 = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const C100 = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];
function hasta999(n: number): string {
  if (n === 100) return "cien";
  const r = n % 100;
  const dec = r < 30 ? U[r] : D10[Math.floor(r / 10)] + (r % 10 ? ` y ${U[r % 10]}` : "");
  return [C100[Math.floor(n / 100)], dec].filter(Boolean).join(" ");
}
// "uno" se acorta delante de mil, millones y del sustantivo: veintiún mil, un millón, treinta y un pesos.
const apocope = (s: string) => s.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
function hasta999999(n: number): string {
  const m = Math.floor(n / 1000);
  return [m === 0 ? "" : m === 1 ? "mil" : `${apocope(hasta999(m))} mil`, hasta999(n % 1000)].filter(Boolean).join(" ");
}
/** Entero en letras, hasta 999.999.999.999. */
export function enLetras(n: number): string {
  const mill = Math.floor(n / 1_000_000);
  return apocope([mill === 0 ? "" : mill === 1 ? "un millón" : `${apocope(hasta999999(mill))} millones`, hasta999999(n % 1_000_000)].filter(Boolean).join(" "));
}

// ---------------- Texto ----------------

/** Tramo de texto: `b` en negrita; `falta` es un dato sin completar (guarda el campo, para ir directo a él). */
export type Tramo = { t: string; b?: true; falta?: string };
export type Bloque = { tipo: "titulo"; t: string } | { tipo: "parrafo"; tramos: Tramo[] } | { tipo: "tabla"; filas: string[][] };
export type Firmante = { party: "prestador" | "cliente"; name: string; role: string | null; doc: string; email: string };
export type Contenido = { titulo: string; subtitulo: string; bloques: Bloque[]; firmantes: { party: Firmante["party"]; linea1: string; linea2: string }[] };

function tramos(s: string): Tramo[] {
  return s.split("**").flatMap((parte, i) =>
    parte.split(/(⟦[^⟧]+⟧)/).filter(Boolean).map((x): Tramo => {
      const b = i % 2 === 1 ? ({ b: true } as const) : {};
      if (!x.startsWith("⟦")) return { t: x, ...b };
      const k = x.slice(1, -1);
      const c = DEF.get(k);
      return { t: `[${c?.label ?? "Fecha"}]`, falta: k, ...b };
    }),
  );
}

export function firmantesDe(d: Datos): Firmante[] {
  const uno = (party: Firmante["party"], p: string, role: string | undefined): Firmante => ({ party, name: d[`${p}nombre`] ?? "", role: role || null, doc: d[`${p}doc`] ?? "", email: d[`${p}email`] ?? "" });
  return [
    { party: "prestador", name: d.run_firmante ?? "", role: d.run_cargo || null, doc: d.run_doc ?? "", email: d.run_email ?? "" },
    uno("cliente", "f1_", d.f1_rol),
    ...(d.dos_firmantes === "si" ? [uno("cliente", "f2_", d.f2_rol)] : []),
  ];
}

/** Arma el acuerdo. Lo que falta queda marcado en su lugar. `fecha` la pone el servidor al enviarlo a firmar. */
export function armarAcuerdo(d: Datos, fecha?: string): Contenido {
  // Un dato mal cargado se marca igual que uno vacío: nunca sale en el texto.
  const ok = (k: string) => Boolean(d[k]) && !errorDe(DEF.get(k)!, d);
  const v = (k: string, f: (x: string) => string = (x) => x) => (ok(k) ? f(d[k]) : `⟦${k}⟧`);
  const num = (k: string) => (ok(k) ? Number(d[k]) : null);
  const cant = (k: string, uno: string, varios: string) => {
    const n = num(k);
    return n === null ? `⟦${k}⟧ ${varios}` : `${n === 1 && uno === "semana" ? "una" : enLetras(n)} (${n}) ${n === 1 ? uno : varios}`;
  };

  const precio = num("precio");
  const pct = num("anticipo_pct");
  const anticipo = precio !== null && pct !== null ? Math.round((precio * pct) / 100) : null;
  const pagado = ok("anticipo_fecha") ? fechaCorta(d.anticipo_fecha) : null;
  const iva = { sin_iva: "sin IVA", mas_iva: "más IVA", incluido: "con IVA incluido" }[d.iva] ?? "⟦iva⟧";
  const rolDe = (k: string) => (ok(k) ? `, ${d[k]}` : "");
  const web = d.web === "si";
  const dosFirman = d.dos_firmantes === "si";
  const persona = (p: string) => `${v(`${p}_nombre`)}, ${v(`${p}_doc`, documento)}${rolDe(`${p}_rol`)}`;

  const b: Bloque[] = [];
  const ORD = ["PRIMERA", "SEGUNDA", "TERCERA", "CUARTA", "QUINTA", "SEXTA", "SÉPTIMA", "OCTAVA", "NOVENA", "DÉCIMA", "DÉCIMA PRIMERA", "DÉCIMA SEGUNDA", "DÉCIMA TERCERA"];
  let n = 0;
  const h = (t: string) => b.push({ tipo: "titulo", t: `${ORD[n++]} — ${t}` });
  const p = (t: string) => b.push({ tipo: "parrafo", tramos: tramos(t) });

  p(`En la Ciudad Autónoma de Buenos Aires, República Argentina, el ${fecha ?? "⟦fecha⟧"}, entre las partes que a continuación se detallan, se celebra el presente Acuerdo de Desarrollo de Software${web ? " y Sitio Web" : ""} (en adelante, el “Acuerdo”), sujeto a las siguientes cláusulas y condiciones:`);
  p(`**El Prestador:** ${RUN_LEGAL.titular}, CUIT ${RUN_LEGAL.cuit}, con domicilio en ${RUN_LEGAL.domicilio}, representada por ${v("run_firmante")}, ${v("run_doc", documento)}, en su carácter de ${v("run_cargo")} (en adelante, el “Prestador” o “RUN”).`);
  p(`**El Cliente:** ${persona("f1")}${dosFirman ? `, y ${persona("f2")}, ambos` : ","} con domicilio en ${v("domicilio")}, por ${v("empresa")} (en adelante, ${dosFirman ? "en conjunto, " : ""}el “Cliente”).`);
  h("Objeto");
  p(`El Cliente encomienda al Prestador, y éste acepta, el diseño y desarrollo de: ${v("objeto", sinPunto)}. El alcance funcional detallado es el acordado en la propuesta aprobada por el Cliente, que forma parte integrante de este Acuerdo.`);
  h("Alcance");
  p(`${v("alcance", (x) => sinPunto(x[0].toUpperCase() + x.slice(1)))}. Todo cambio de alcance significativo respecto de la propuesta aprobada se acordará por escrito y podrá implicar un ajuste de precio y/o plazo.`);
  h("Precio y forma de pago");
  p(`El precio total y final por los trabajos descriptos asciende a ${precio === null ? "⟦precio⟧" : `**PESOS ARGENTINOS ${enLetras(precio).toUpperCase()} (${pesos(precio)})**`}, ${iva}. El pago se realiza en dos (2) partes:`);
  const monto = (x: number | null) => (x === null ? "[Precio y anticipo]" : pesos(x));
  b.push({
    tipo: "tabla",
    filas: [
      ["Concepto", "Monto", "Estado / condición"],
      [`Anticipo (${pct ?? "…"}%)`, monto(anticipo), pagado ? `Pagado el ${pagado}` : "Al firmar el presente Acuerdo"],
      [`Saldo (${pct === null ? "…" : 100 - pct}%)`, monto(anticipo === null ? null : precio! - anticipo), "Contra entrega del trabajo"],
    ],
  });
  p(`${pagado ? "El Prestador deja constancia de la recepción del anticipo. " : ""}El saldo se abonará contra la entrega del trabajo conforme a la cláusula CUARTA.`);
  h("Plazo de entrega");
  p(`El Prestador se compromete a entregar el trabajo en un plazo estimado de ${cant("semanas", "semana", "semanas")} a contar desde el pago del anticipo, sujeto a la entrega en tiempo y forma por parte del Cliente de la información y los materiales necesarios (listados, precios, datos del negocio, etc.). Se considerará entregado el trabajo cuando esté disponible y operativo para el Cliente conforme al alcance acordado.`);
  h("Propiedad intelectual y datos");
  p(`Una vez abonado el precio total, el Prestador cede al Cliente la titularidad del software desarrollado a medida y de su código fuente${web ? ", así como de los contenidos del sitio web" : ""}. Los datos cargados y generados en el sistema son de exclusiva propiedad del Cliente. El Prestador podrá reutilizar componentes, librerías y conocimientos generales no exclusivos del Cliente.`);
  h("Garantía");
  p(`El Prestador garantiza el correcto funcionamiento del trabajo entregado por un plazo de **${cant("garantia", "mes", "meses")}** a partir de la entrega, corrigiendo sin cargo los errores o defectos atribuibles al desarrollo. Quedan excluidos de la garantía los pedidos de nuevas funcionalidades, cambios de alcance y los problemas derivados de un uso indebido o de servicios de terceros.`);
  h("Soporte y mantenimiento");
  p("Finalizada la garantía, el Cliente podrá contratar un servicio de soporte y mantenimiento mensual, cuyo alcance y valor se acordarán por separado. El alojamiento (hosting), dominio y servicios de terceros que requiera la operación podrán facturarse adicionalmente según su costo.");
  h("Cierre definitivo y ausencia de reclamos (cláusula esencial)");
  p("**8.1. Cierre.** Abonado el saldo final y vencido el plazo de garantía de la cláusula SEXTA, el trabajo se tendrá por aceptado de manera definitiva y este Acuerdo por íntegramente cumplido y terminado. Desde ese momento, **el Prestador no tendrá ninguna otra obligación frente al Cliente, y el Cliente no podrá reclamarle, pedirle ni exigirle nada**, por ningún concepto vinculado con este Acuerdo o con el trabajo entregado. Esto incluye correcciones, cambios, nuevas funcionalidades, soporte, mantenimiento, actualizaciones, alojamiento, dominio, servicios de terceros, devoluciones de dinero y daños y perjuicios. El Cliente renuncia expresamente a esos reclamos.");
  p("**8.2. Única excepción.** Solo será exigible lo que las partes hayan acordado expresamente, por escrito y en otro acuerdo, como una suscripción de soporte y mantenimiento. Ese servicio se regirá exclusivamente por ese otro acuerdo, sin extender la garantía ni reabrir el presente.");
  p("**8.3. Defectos informados a tiempo.** Los defectos cubiertos por la garantía deben informarse por escrito antes de su vencimiento. Los informados en término se corregirán conforme a la cláusula SEXTA y, una vez corregidos, quedarán también alcanzados por este cierre.");
  p("**8.4. Alcance.** Este cierre no modifica la titularidad prevista en la cláusula QUINTA ni la confidencialidad de la cláusula DÉCIMA, y rige con el máximo alcance que permita la ley. El Cliente declara haber leído y comprendido esta cláusula, que es condición esencial para el Prestador, quien no habría celebrado el Acuerdo sin ella.");
  h("Obligaciones del Cliente");
  p("El Cliente se obliga a brindar la información, los accesos y los materiales necesarios para el desarrollo, a designar un referente para consultas y aprobaciones, y a abonar el saldo en los términos pactados.");
  h("Confidencialidad");
  p("Las partes se obligan a mantener la confidencialidad de la información a la que accedan con motivo de este Acuerdo, y a no divulgarla ni utilizarla para fines ajenos al mismo.");
  h("Rescisión");
  p("El incumplimiento de las obligaciones esenciales por cualquiera de las partes facultará a la otra a rescindir el Acuerdo. En caso de rescisión por el Cliente sin causa una vez iniciado el trabajo, el anticipo abonado no será reintegrable en concepto de tareas ya realizadas.");
  h("Domicilios y jurisdicción");
  p("Para todos los efectos legales, las partes constituyen domicilio en los indicados en el encabezado y se someten a la jurisdicción de los tribunales ordinarios competentes de la República Argentina, renunciando a cualquier otro fuero.");
  h("Firma electrónica");
  p("Las partes acuerdan firmar este Acuerdo por medios electrónicos (Ley 25.506, artículo 5), con un enlace personal y un código enviado al email que cada firmante declara propio y de uso exclusivo. Reconocen esa firma como propia, se obligan a no desconocerla por el solo hecho de ser electrónica y aceptan como prueba el registro de firma que acompaña al documento. Cada parte recibe un ejemplar completo.");

  return {
    titulo: `ACUERDO DE DESARROLLO DE SOFTWARE${web ? " Y SITIO WEB" : ""}`,
    subtitulo: ok("empresa") ? d.empresa : "",
    bloques: b,
    firmantes: firmantesDe(d).map((f) => ({
      party: f.party,
      linea1: f.name || "[Nombre y apellido]",
      linea2: f.party === "prestador" ? `Por ${RUN_LEGAL.titular} (Prestador)` : "Cliente",
    })),
  };
}

const sinPunto = (s: string) => s.replace(/[.\s]+$/, "");

/** Lo que el firmante declara al firmar. Queda textual en el registro. */
export const CONFORMIDAD = "Leí el acuerdo completo, estoy de acuerdo con todas sus cláusulas, incluida la octava (cierre definitivo y ausencia de reclamos), y lo firmo electrónicamente.";
