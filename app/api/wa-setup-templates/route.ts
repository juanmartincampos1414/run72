import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Setup one-off: crea (y manda a aprobar) las plantillas de WhatsApp que RUN usa,
 * en la WABA que el número tiene asignada AHORA (se autodetecta desde el phone_id).
 * Útil cuando se reconecta el número a una WABA nueva/vacía. Protegido por
 * TEMPLATE_SETUP_KEY (header x-setup-key); se quita la key cuando termina.
 */

const GRAPH = "https://graph.facebook.com/v23.0";

type Tpl = { name: string; language: string; category: string; components: unknown[] };

const BTNS = {
  type: "BUTTONS",
  buttons: [
    { type: "QUICK_REPLY", text: "Confirmar" },
    { type: "QUICK_REPLY", text: "Reprogramar" },
  ],
};

const TEMPLATES: Tpl[] = [
  {
    name: "confirmacion_reserva",
    language: "es",
    category: "UTILITY",
    components: [
      {
        type: "BODY",
        text: "Hola {{1}}, confirmamos tu reunión. Te esperamos el {{2}}. Si necesitás reprogramarla o cancelarla, avisanos por este medio.",
        example: { body_text: [["Juan", "martes 2/12 a las 15:00"]] },
      },
      BTNS,
    ],
  },
  {
    name: "recordatorio_meet",
    language: "es",
    category: "UTILITY",
    components: [
      {
        type: "BODY",
        text: "Hola {{1}}, te recordamos tu reunión: {{2}}. Si necesitás reprogramarla o cancelarla, avisanos por este medio.",
        example: { body_text: [["Juan", "hoy a las 15:00"]] },
      },
      BTNS,
    ],
  },
];

export async function POST(req: Request) {
  const key = process.env.TEMPLATE_SETUP_KEY;
  if (!key || req.headers.get("x-setup-key") !== key) {
    return new NextResponse("unauthorized", { status: 401 });
  }
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  if (!token || !phoneId) {
    return NextResponse.json({ error: "faltan WHATSAPP_TOKEN / WHATSAPP_PHONE_ID" }, { status: 503 });
  }

  const auth = { Authorization: `Bearer ${token}` };

  // 0) Override explícito: ?waba=<ID> (lo más confiable).
  const override = new URL(req.url).searchParams.get("waba")?.trim();
  if (override) {
    const info = (await (await fetch(`${GRAPH}/${override}?fields=name`, { headers: auth })).json().catch(() => ({}))) as {
      name?: string;
      error?: { message?: string; error_user_msg?: string };
    };
    if (info.error) {
      return NextResponse.json({ error: "no pude acceder a esa WABA", detail: info.error.error_user_msg || info.error.message }, { status: 502 });
    }
    return await crear(override, info.name, token);
  }

  // 1) Candidatas: WABAs a las que el token tiene acceso (granular_scopes del debug_token).
  const dbg = (await (await fetch(`${GRAPH}/debug_token?input_token=${token}&access_token=${token}`)).json().catch(() => ({}))) as {
    data?: { granular_scopes?: { scope?: string; target_ids?: string[] }[] };
  };
  const candidatas = Array.from(
    new Set(
      (dbg.data?.granular_scopes ?? [])
        .filter((s) => /whatsapp_business_(management|messaging)/.test(s.scope ?? ""))
        .flatMap((s) => s.target_ids ?? []),
    ),
  );

  // 2) Elegir la WABA que contiene el número (match por phone_id); si hay una sola, usarla.
  let wabaId: string | undefined;
  let wabaName: string | undefined;
  const debugWabas: unknown[] = [];
  for (const cand of candidatas) {
    const info = (await (await fetch(`${GRAPH}/${cand}?fields=name,phone_numbers{id,display_phone_number}`, { headers: auth })).json().catch(() => ({}))) as {
      name?: string;
      phone_numbers?: { data?: { id?: string }[] };
    };
    const nums = info.phone_numbers?.data ?? [];
    debugWabas.push({ id: cand, name: info.name, phones: nums.map((n) => n.id) });
    if (nums.some((n) => n.id === phoneId)) {
      wabaId = cand;
      wabaName = info.name;
      break;
    }
  }
  if (!wabaId && candidatas.length === 1) wabaId = candidatas[0];
  if (!wabaId) {
    return NextResponse.json(
      { error: "no pude identificar la WABA del número", candidatas, debugWabas, scopes: dbg.data?.granular_scopes },
      { status: 502 },
    );
  }

  return await crear(wabaId, wabaName, token);
}

/** Crea las plantillas en la WABA dada y devuelve el resultado por plantilla. */
async function crear(wabaId: string, wabaName: string | undefined, token: string) {
  const results: unknown[] = [];
  for (const t of TEMPLATES) {
    const r = await fetch(`${GRAPH}/${wabaId}/message_templates`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(t),
    });
    const j = (await r.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
      category?: string;
      error?: { message?: string; error_user_msg?: string };
    };
    results.push({
      name: t.name,
      ok: r.ok,
      id: j.id,
      status: j.status,
      category: j.category,
      error: j.error?.error_user_msg || j.error?.message,
    });
  }
  return NextResponse.json({ wabaId, wabaName, results });
}
