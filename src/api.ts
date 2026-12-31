import { z } from "zod";
import { content } from "./template.ts";
import { preview } from "./catalog.ts";
import { check, day, decide, replay, type Event } from "./domain.ts";
export type Row = Omit<Event, "changes"> & {
  changes: string;
  request_id: string;
  digest: string;
};
export interface Store {
  read(): Promise<Row[]>;
  insert(row: Row): Promise<void>;
}
export const sql =
  "INSERT INTO events (revision, request_id, digest, at, action, changes) VALUES (?,?,?,?,?,?)";
export function params(r: Row) {
  return [
    r.revision,
    r.request_id,
    r.digest,
    r.at,
    r.action,
    r.changes,
  ] as const;
}
function reply(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
type ApiRequest = Pick<Request, "method" | "url" | "headers" | "text">;

export async function api(req: ApiRequest, store: Store, local = false) {
  const url = new URL(req.url),
    path = url.pathname.slice(5),
    at = new Date().toISOString();
  try {
    if (
      req.method !== "GET" &&
      (req.method !== "POST" ||
        req.headers.get("origin") !== url.origin ||
        req.headers.get("content-type") !== "application/json")
    )
      return reply({ error: "Solicitud no permitida" }, 403);
    const rows = await store.read();
    const history: Event[] = rows.map(({ revision, at, action, changes }) => ({
      revision,
      at,
      action,
      changes: JSON.parse(changes),
    }));
    const state = replay(history);
    if (req.method === "GET") {
      const quotes = state.quotes.map((q) =>
        q.expiry < day(at) &&
        ["Enviada", "Pendiente", "Aprobada"].includes(q.status)
          ? { ...q, status: "Vencida" }
          : q,
      );
      const doc = /^documents\/([CR])-(\d+)$/.exec(path);
      if (doc) {
        const issued = history.find(({ changes }) =>
          doc[1] === "C"
            ? changes.quote?.id === Number(doc[2]) &&
              changes.quote.status === "Aprobada"
            : changes.note?.id === Number(doc[2]),
        );
        if (!issued) return reply({ error: "Documento sin emitir" }, 404);
        const sale = (issued.changes.quote ?? issued.changes.note)!;
        return reply({
          version: doc[1] + "-" + sale.id + "-v" + issued.revision,
          sale,
          data: content(sale),
        });
      }
      const views: Record<string, unknown> = {
        state: { ...state, quotes },
        products: state.products,
        customers: state.customers,
        quotes,
        "delivery-notes": state.notes,
        conversations: state.chats,
        settings: state.settings,
        imports: state.imports,
      };
      return Object.hasOwn(views, path)
        ? reply(views[path])
        : reply({ error: "Ruta desconocida" }, 404);
    }
    if (
      !local &&
      (path.startsWith("simulate") ||
        path.endsWith("/send") ||
        path === "conversations/pause")
    )
      return reply({ error: "Canal no habilitado" }, 403);
    const raw = await req.text();
    check(raw.length < 800000, "Archivo demasiado grande");
    const { revision, data } = z
      .strictObject({ revision: z.number().int(), data: z.unknown() })
      .parse(JSON.parse(raw));
    const key = z.uuid().parse(req.headers.get("idempotency-key"));
    const digest = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(path + "\n" + raw),
        ),
      ),
    ).join("-");
    const existing = rows.find((r) => r.request_id === key);
    if (existing) {
      check(existing.digest === digest, "Clave reutilizada");
      return reply({ revision: existing.revision });
    }
    if (revision !== state.revision)
      return reply(
        { error: "Hay cambios recientes. Actualice antes de continuar." },
        409,
      );
    if (path === "review") {
      const b = z
        .object({
          path: z.string().regex(/^(quotes(\/\d+)?|delivery-notes)$/),
          data: z.unknown(),
        })
        .parse(data);
      return reply(decide(state, b.path, b.data, at, history));
    }
    if (path === "imports/preview")
      return reply(preview(state.products, data, at));
    const changes = JSON.stringify(decide(state, path, data, at, history));
    check(
      new TextEncoder().encode(changes).length < 1500000,
      "Registro demasiado grande",
    );
    try {
      await store.insert({
        revision: revision + 1,
        action: path,
        at,
        request_id: key,
        digest,
        changes,
      });
    } catch {
      const other = (await store.read()).find(
        (r) => r.request_id === key && r.digest === digest,
      );
      return other
        ? reply({ revision: other.revision })
        : reply(
            { error: "No se pudo guardar. Revise la versión actual." },
            409,
          );
    }
    return reply({ revision: revision + 1 });
  } catch (e) {
    if (e instanceof z.ZodError)
      return reply(
        {
          error:
            "Revise los campos " +
            e.issues.map((i) => i.path.join(".")).join(", "),
        },
        400,
      );
    return reply(
      {
        error:
          e instanceof Error && !/SQL|database|D1|JSON/i.test(e.message)
            ? e.message
            : "No se pudo procesar la solicitud",
      },
      400,
    );
  }
}
