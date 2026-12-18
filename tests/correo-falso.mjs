// Solo para pruebas: los mails se anotan en un archivo en vez de salir a internet.
import { appendFileSync } from "node:fs";
const real = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  if (String(u?.url ?? u).startsWith("https://api.resend.com/")) {
    const b = JSON.parse(o.body);
    appendFileSync(process.env.CORREO_FALSO, JSON.stringify({ to: b.to, subject: b.subject, text: b.text, adjuntos: (b.attachments ?? []).map((a) => a.content.length) }) + "\n");
    return new Response("{}", { status: 200 });
  }
  return real(u, o);
};
