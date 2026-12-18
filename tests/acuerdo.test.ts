import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Lo que resuelve Next y node solo no: importar sin extensión ("./run") y los nombres de pdf-lib (CommonJS).
const PDF_LIB = new URL("./pdf-lib.mjs", import.meta.url).href;
registerHooks({
  resolve: (s, c, next) => (s === "pdf-lib" && c.parentURL !== PDF_LIB ? { url: PDF_LIB, shortCircuit: true } : next(c.parentURL?.includes("/lib/legal/") && s.startsWith(".") ? `${s}.ts` : s, c)),
});
const A = await import("../lib/legal/acuerdo.ts");
const P = await import("../lib/legal/acuerdo-pdf.ts");

const COMPLETO = {
  f1_nombre: "Ana Ñandú", f1_doc: "20.123.456", f1_email: "Ana@ejemplo.test", f1_rol: "titular", empresa: "Ferretería Ñu", domicilio: "Calle 1", dos_firmantes: "no",
  run_firmante: "Persona de RUN", run_cargo: "socio gerente", run_doc: "20123457", run_email: "run@ejemplo.test", web: "si",
  objeto: "un sistema de gestión.", alcance: "ventas y stock.", precio: "3450000", iva: "sin_iva", anticipo_pct: "50", anticipo_fecha: "2026-12-16", semanas: "1", garantia: "2",
};
const texto = (c: ReturnType<typeof A.armarAcuerdo>) => c.bloques.map((b) => (b.tipo === "parrafo" ? b.tramos.map((t) => t.t).join("") : b.tipo === "titulo" ? b.t : b.filas.flat().join(" "))).join("\n");

test("números en letras", () => {
  const casos: [number, string][] = [
    [1, "un"], [16, "dieciséis"], [21, "veintiún"], [31, "treinta y un"], [100, "cien"], [101, "ciento un"], [1000, "mil"], [21000, "veintiún mil"],
    [1_000_000, "un millón"], [3_450_000, "tres millones cuatrocientos cincuenta mil"], [21_500_100, "veintiún millones quinientos mil cien"], [1_000_000_000, "mil millones"],
  ];
  for (const [n, t] of casos) assert.equal(A.enLetras(n), t);
});

test("un acuerdo nuevo dice todo lo que falta y lo marca en el texto", () => {
  const d = A.datosIniciales("Ferretería Ñu");
  const f = A.faltantes(d).map((x) => x.k);
  for (const k of ["f1_nombre", "f1_doc", "f1_email", "domicilio", "run_firmante", "precio", "semanas", "objeto"]) assert.ok(f.includes(k), k);
  assert.ok(!f.includes("f2_nombre"), "no pide la segunda persona si no firma");
  const marcados = new Set(A.armarAcuerdo(d).bloques.flatMap((b) => (b.tipo === "parrafo" ? b.tramos.flatMap((t) => t.falta ?? []) : [])));
  for (const k of ["f1_nombre", "f1_doc", "domicilio", "run_firmante", "precio", "semanas", "objeto", "alcance"]) assert.ok(marcados.has(k), k);
});

test("completo: sin huecos, con los importes, RUN es Flips SRL y la cláusula de cierre", () => {
  const d = A.normalizar(COMPLETO);
  assert.deepEqual(A.faltantes(d), []);
  const c = A.armarAcuerdo(d, "18 de diciembre de 2026");
  const t = texto(c);
  assert.ok(!/[⟦⟧[\]*]/.test(t), "sin marcas ni corchetes");
  for (const x of ["Flips SRL, CUIT 30-71915647-5, con domicilio en Húsares 2248", "TRES MILLONES CUATROCIENTOS CINCUENTA MIL ($3.450.000), sin IVA", "Anticipo (50%) $1.725.000 Pagado el 16/12/2026", "Saldo (50%) $1.725.000", "una (1) semana", "dos (2) meses", "DNI 20.123.456", "OCTAVA — Cierre definitivo", "no podrá reclamarle, pedirle ni exigirle nada", "DÉCIMA TERCERA — Firma electrónica"]) assert.ok(t.includes(x), x);
  assert.ok(!/contrato/i.test(t) && !/\.\./.test(t));
  assert.equal(c.titulo, "ACUERDO DE DESARROLLO DE SOFTWARE Y SITIO WEB");
});

test("las cláusulas citadas son las correctas", () => {
  const titulos = A.armarAcuerdo(A.normalizar(COMPLETO)).bloques.flatMap((b) => (b.tipo === "titulo" ? [b.t] : []));
  for (const x of ["CUARTA — Plazo", "QUINTA — Propiedad", "SEXTA — Garantía", "OCTAVA — Cierre", "DÉCIMA — Confidencialidad"]) assert.ok(titulos.some((t) => t.startsWith(x)), x);
});

test("anticipo y saldo suman siempre el total", () => {
  for (const [precio, pct] of [["1000001", "33"], ["7", "50"], ["999999999999", "1"]]) {
    const b = A.armarAcuerdo({ ...A.normalizar(COMPLETO), precio, anticipo_pct: pct }).bloques.find((x) => x.tipo === "tabla");
    const n = (b as { filas: string[][] }).filas.slice(1).map((f) => Number(f[1].replace(/\D/g, "")));
    assert.equal(n[0] + n[1], Number(precio));
  }
});

test("rechaza datos mal cargados", () => {
  const mal = (x: Record<string, string>) => A.faltantes(A.normalizar({ ...COMPLETO, ...x })).map((f) => f.k);
  assert.deepEqual(mal({ f1_doc: "30-71915647-6" }), ["f1_doc"]);
  assert.deepEqual(mal({ f1_doc: "30-71915647-5" }), []);
  assert.deepEqual(mal({ f1_email: "ana@" }), ["f1_email"]);
  assert.deepEqual(mal({ run_email: "ana@ejemplo.test" }), ["run_email"]);
  assert.deepEqual(mal({ precio: "0" }), ["precio"]);
  assert.deepEqual(mal({ anticipo_fecha: "2026-02-30" }), ["anticipo_fecha"]);
  assert.deepEqual(mal({ domicilio: "Calle 😀" }), ["domicilio"]);
  assert.deepEqual(mal({ dos_firmantes: "si" }), ["f2_nombre", "f2_doc", "f2_email"]);
  assert.deepEqual(mal({ dos_firmantes: "si", f2_nombre: "B", f2_doc: "20123456", f2_email: "ana@ejemplo.test" }), ["f2_doc", "f2_email"]);
});

test("un dato no puede imitar el formato del documento", () => {
  const t = texto(A.armarAcuerdo(A.normalizar({ ...COMPLETO, empresa: "**X** ⟦precio⟧\nY", otro: "z" })));
  assert.ok(t.includes("por X precio Y (en"));
});

test("el PDF se arma con textos largos y con huecos", async () => {
  const largo = { ...A.normalizar(COMPLETO), alcance: "palabra ".repeat(450).trim(), domicilio: "x".repeat(180) };
  for (const d of [largo, A.datosIniciales(null)]) {
    const b = await P.pdfAcuerdo(A.armarAcuerdo(d), "prueba");
    assert.equal(Buffer.from(b.slice(0, 5)).toString(), "%PDF-");
  }
});
