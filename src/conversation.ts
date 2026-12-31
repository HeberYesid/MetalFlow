import {
  interpret,
  answer,
  type Interpretation,
  type Model,
} from "./assistant";
import { check, decide, type State, type Change } from "./domain";
// El adaptador debe reservar una llamada antes de transmitir datos y persistir el cambio
// solo si la revisión sigue vigente. Nunca se autoriza un envío desde esta función.
export async function handleTurn(
  state: State,
  phone: string,
  at: string,
  model: Model,
  reserve: (id: string, year: string) => Promise<boolean>,
): Promise<Change> {
  const chat = state.chats.find((c) => c.phone === phone);
  const last = chat?.messages.at(-1);
  const age = Date.parse(at) - (chat?.last ?? 0);
  check(
    state.settings.enabled &&
      chat &&
      !chat.paused &&
      age >= 0 &&
      age < 86400000 &&
      last?.from === "Texto",
    "Intervención pendiente",
  );
  const fallback = { chat: { ...chat, paused: true } };
  if (!(await reserve(last.id, at.slice(0, 4)))) return fallback;
  try {
    const turn = await interpret(
      last.body,
      chat.order ?? [],
      state.products,
      model,
    );
    const result = answer(turn, state.products, state.settings.name);
    const next = {
      ...chat,
      paused: result.paused,
      order: chat.order,
      messages: [
        ...chat.messages,
        {
          at,
          from: "Asistente simulado",
          id: crypto.randomUUID(),
          body: result.body,
        },
      ],
    };
    if (turn.intent === "cancelar") next.order = [];
    if (["cotizar", "modificar"].includes(turn.intent) && !result.paused)
      next.order = turn.items;
    if (turn.intent !== "confirmar" || turn.discount) return { chat: next };
    const customer = state.customers.filter((c) => c.phone === phone);
    if (
      customer.length !== 1 ||
      !chat.order?.length ||
      !sameOrder(chat.order, turn.items)
    )
      return fallback;
    const items = chat.order.map((i) => {
      const p = state.products.find((p) => p.active && p.code === i.code);
      check(
        p && i.qty && i.specs && i.specs === p.specs && !i.ambiguous,
        "Producto por confirmar",
      );
      return { code: p.code, qty: i.qty };
    });
    // Incluso con una confirmación interpretada, el gerente debe revisar el borrador.
    const draft = decide(
      state,
      "quotes",
      { nit: customer[0].nit, items, confirmed: false, draft: true },
      at,
      [],
    );
    return { ...draft, chat: { ...next, paused: true, order: [] } };
  } catch {
    return fallback;
  }
}
function sameOrder(a: Interpretation["items"], b: Interpretation["items"]) {
  return (
    a.length === b.length &&
    a.every(
      (x, i) =>
        x.code === b[i].code &&
        x.qty === b[i].qty &&
        x.specs === b[i].specs &&
        !x.ambiguous &&
        !b[i].ambiguous,
    )
  );
}
export async function reserveCall(
  db: D1Database,
  id: string,
  year: string,
  limit = 400,
) {
  const max = Math.min(400, Math.max(0, Math.floor(limit)));
  const result = await db
    .prepare(
      "INSERT INTO ai_calls (message_id,year) SELECT ?,? WHERE (SELECT COUNT(*) FROM ai_calls WHERE year=?) < ? ON CONFLICT DO NOTHING",
    )
    .bind(id, year, year, max)
    .run();
  return result.meta.changes === 1;
}
