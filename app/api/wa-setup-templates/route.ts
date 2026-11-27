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

  // 1) Autodetectar la WABA del número actual.
  const waRes = await fetch(`${GRAPH}/${phoneId}?fields=whatsapp_business_account{id,name}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const waJson = (await waRes.json().catch(() => ({}))) as {
    whatsapp_business_account?: { id?: string; name?: string };
    error?: { message?: string; error_user_msg?: string };
  };
  const wabaId = waJson.whatsapp_business_account?.id;
  const wabaName = waJson.whatsapp_business_account?.name;
  if (!wabaId) {
    return NextResponse.json(
      { error: "no pude detectar la WABA del número", detail: waJson.error?.error_user_msg || waJson.error?.message || waJson },
      { status: 502 },
    );
  }

  // 2) Crear cada plantilla. Si ya existe, Meta devuelve error y lo reportamos.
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
