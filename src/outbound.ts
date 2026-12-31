import { z } from "zod";
import type { State } from "./domain.ts";
import { day, check } from "./domain.ts";
type Status =
  "preparando" | "enviando" | "enviada" | "entregada" | "fallida" | "revisar";
export function queue(db: D1Database) {
  return {
    async claim(version: string) {
      const r = await db
        .prepare(
          "INSERT INTO outbox(version,status) VALUES (?,'preparando') ON CONFLICT DO NOTHING",
        )
        .bind(version)
        .run();
      return r.meta.changes === 1;
    },
    async update(version: string, from: Status, to: Status, id?: string) {
      const r = await db
        .prepare(
          "UPDATE outbox SET status=?,provider_id=COALESCE(?,provider_id),updated_at=CURRENT_TIMESTAMP WHERE version=? AND status=?",
        )
        .bind(to, id ?? null, version, from)
        .run();
      check(r.meta.changes === 1, "Revisar estado de envío");
    },
  };
}
export type Queue = ReturnType<typeof queue>;
function allowed(state: State, id: number, now: number) {
  const q = state.quotes.find((q) => q.id === id);
  const chat = state.chats.find((c) => c.phone === q?.customer.phone);
  check(
    q &&
      q.status === "Aprobada" &&
      q.total &&
      q.expiry >= day(new Date(now).toISOString()),
    "Aprobación no vigente",
  );
  check(
    chat &&
      !chat.paused &&
      chat.last > 0 &&
      now >= chat.last &&
      now - chat.last < 86400000,
    "Ventana cerrada",
  );
  return z
    .string()
    .regex(/^\+\d{7,15}$/)
    .parse(q.customer.phone);
}
// Sin conexión desde el panel. El servicio autorizado debe obtener los bytes del archivo privado.
export async function deliver(
  id: number,
  read: () => Promise<State>,
  load: () => Promise<Uint8Array>,
  outbox: Queue,
  transport: typeof fetch,
  from: string,
  key: string,
) {
  check(/^\+\d{7,15}$/.test(from) && key, "Canal sin configurar");
  const to = allowed(await read(), id, Date.now());
  const version = "C-" + id;
  const bytes = await load();
  check(
    bytes.length > 512 &&
      new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-",
    "PDF inválido",
  );
  check(await outbox.claim(version), "Entrega registrada");
  const headers = { "X-API-Key": key };
  const root = "https://api.ycloud.com/v2/whatsapp/";
  let stage: "preparando" | "enviando" = "preparando";
  try {
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
      version + ".pdf",
    );
    let media: string | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await transport(
        root + "media/" + encodeURIComponent(from) + "/upload",
        {
          method: "POST",
          headers,
          body: form,
          signal: AbortSignal.timeout(12000),
        },
      );
      if (response.ok) {
        media = z
          .object({ id: z.string().min(1) })
          .parse(await response.json()).id;
        break;
      }
      if (response.status < 500) break;
    }
    check(media, "No se pudo cargar el archivo privado");
    check(allowed(await read(), id, Date.now()) === to, "Cambió el destino");
    await outbox.update(version, stage, "enviando");
    stage = "enviando";
    // Un timeout de envío puede significar que el proveedor ya aceptó el mensaje.
    // No repetirlo automáticamente.
    const response = await transport(root + "messages/sendDirectly", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        externalId: version,
        type: "document",
        document: { id: media, filename: version + ".pdf" },
      }),
      signal: AbortSignal.timeout(12000),
    });
    check(response.ok, "Revisar resultado con el proveedor");
    const sent = z
      .object({ id: z.string().min(1) })
      .parse(await response.json());
    await outbox.update(version, stage, "enviada", sent.id);
  } catch {
    await outbox.update(
      version,
      stage,
      stage === "enviando" ? "revisar" : "fallida",
    );
    throw Error("Entrega pendiente de revisión manual");
  }
}
