import { answer, simulateDecision, type Interpretation } from "./assistant.ts";
import { z } from "zod";
import Decimal from "decimal.js";
import { code, price, text, preview, type Product } from "./catalog.ts";
export function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
const client = z.strictObject({
  name: text,
  nit: text,
  address: text,
  email: z.email(),
  phone: text,
  contact: text,
});
export type Customer = z.infer<typeof client>;
const item = z.strictObject({
  code,
  qty: z.number().int().positive().max(1000000),
  manual: price.optional(),
});
const order = z.strictObject({
  nit: text,
  items: z.array(item).min(1).max(100),
  confirmed: z.boolean(),
  discount: z.boolean().default(false),
  draft: z.boolean().default(false),
});
type Line = Product & { qty: number; manual?: number; subtotal: number | null };
type Sale = {
  id: number;
  customer: Customer;
  lines: Line[];
  total: number | null;
  date: string;
  company: Settings;
};
export type Quote = Sale & {
  expiry: string;
  status: string;
  simulation?: boolean;
  eligible: boolean;
  discount: boolean;
  confirmed: boolean;
};
export type Note = Sale & {
  quote?: number;
  address: string;
  destination: string;
  responsible: string;
  purchase: string;
};
const settings = z.strictObject({
  name: text,
  nit: text,
  city: text,
  manager: text,
  contact: text,
  mode: z.enum(["Supervisado", "Simulación"]),
  enabled: z.boolean(),
  firstQuote: z.number().int().min(1).max(99999999),
  firstNote: z.number().int().min(1).max(99999999),
});
type Settings = z.infer<typeof settings>;
export type Chat = {
  order?: Interpretation["items"];
  phone: string;
  paused: boolean;
  last: number;
  messages: { at: string; body: string; from: string; id: string }[];
};
export type Change = {
  products?: Product[];
  customer?: Customer;
  quote?: Quote;
  note?: Note;
  settings?: Settings;
  chat?: Chat;
};
export type Event = {
  revision: number;
  at: string;
  action: string;
  changes: Change;
};
export function initial() {
  return {
    revision: 0,
    products: [] as Product[],
    customers: [] as Customer[],
    quotes: [] as Quote[],
    notes: [] as Note[],
    chats: [] as Chat[],
    imports: [] as { revision: number; at: string; count: number }[],
    audit: [] as {
      revision: number;
      at: string;
      action: string;
      detail: string;
    }[],
    settings: settings.parse({
      name: "MetalFlow",
      nit: "Ficticio",
      city: "Ciudad Demo",
      manager: "Gerencia de prueba",
      contact: "ventas@example.com",
      mode: "Supervisado",
      enabled: false,
      firstQuote: 1,
      firstNote: 1,
    }),
  };
}
export type State = ReturnType<typeof initial>;
export function replay(events: Event[]) {
  const s = initial();
  for (const { changes: c, revision, at, action } of events) {
    check(revision === s.revision + 1, "Historial incompleto");
    s.revision = revision;
    if (c.products) {
      s.products = c.products;
      s.imports.push({ revision, at, count: c.products.length });
    }
    if (c.customer)
      s.customers = [
        ...s.customers.filter((x) => x.nit !== c.customer!.nit),
        c.customer,
      ];
    if (c.quote)
      s.quotes = [...s.quotes.filter((x) => x.id !== c.quote!.id), c.quote];
    if (c.note) s.notes.push(c.note);
    if (c.settings) s.settings = c.settings;
    if (c.chat)
      s.chats = [...s.chats.filter((x) => x.phone !== c.chat!.phone), c.chat];
    s.audit.push({
      revision,
      at,
      action,
      detail: c.quote
        ? "#" +
          c.quote.id +
          " · " +
          c.quote.status +
          (c.quote.company.mode === "Simulación" ||
          c.quote.simulation !== undefined
            ? " · " +
              (c.quote.simulation === undefined
                ? "Sin evaluar"
                : c.quote.simulation
                  ? "Habría enviado"
                  : "Manual")
            : "")
        : c.note
          ? "#" + c.note.id
          : "",
    });
  }
  return s;
}
export function day(at: string, offset = 0) {
  return new Date(Date.parse(at) - 5 * 3600000 + 86400000 * offset)
    .toISOString()
    .slice(0, 10);
}
function calculate(p: Product, qty: number, manual?: number): Line {
  const value = manual ?? p.price;
  const subtotal =
    value === null
      ? null
      : price.parse(new Decimal(value).times(qty).toNumber());
  return { ...p, qty, manual, subtotal };
}
function total(lines: Line[]) {
  if (lines.some((l) => l.subtotal === null)) return null;
  return price.parse(
    lines.reduce((sum, l) => sum.plus(l.subtotal!), new Decimal(0)).toNumber(),
  );
}
export function remaining(s: State, q: Quote, l: Line) {
  return (
    l.qty -
    s.notes
      .filter((n) => n.quote === q.id)
      .flatMap((n) => n.lines)
      .filter((i) => i.code === l.code)
      .reduce((sum, i) => sum + i.qty, 0)
  );
}
function unique(items: { code: string }[]) {
  check(
    new Set(items.map((i) => i.code)).size === items.length,
    "Agrupe las cantidades del mismo producto",
  );
}
function sale(s: State, body: z.infer<typeof order>, at: string) {
  const customer = s.customers.find((c) => c.nit === body.nit);
  check(customer, "Cliente desconocido");
  unique(body.items);
  const lines = body.items.map((i) => {
    const p = s.products.find((p) => p.code === i.code && p.active);
    check(p, "Producto desconocido o inactivo");
    return calculate(p, i.qty, i.manual);
  });
  return {
    customer,
    lines,
    total: total(lines),
    date: day(at),
    company: s.settings,
  };
}
export function decide(
  s: State,
  path: string,
  input: unknown,
  at: string,
  history: Event[],
): Change {
  if (path === "settings") {
    const next = settings.parse(input);
    check(
      !s.quotes.length || next.firstQuote === s.settings.firstQuote,
      "Consecutivo de cotización en uso",
    );
    check(
      !s.notes.length || next.firstNote === s.settings.firstNote,
      "Consecutivo de remisión en uso",
    );
    return { settings: next };
  }
  if (path === "customers") return { customer: client.parse(input) };
  if (path === "imports/confirm") {
    const p = preview(s.products, input, at);
    check(!p.errors.length, p.errors.join(" · "));
    check(p.changes.length, "Sin cambios");
    return { products: p.products };
  }
  if (path === "imports/restore") {
    const { revision } = z
      .strictObject({ revision: z.number().int() })
      .parse(input);
    const products = history.find((e) => e.revision === revision)?.changes
      .products;
    check(products, "Versión no disponible");
    return { products };
  }
  const match =
    /^quotes\/(\d+)(?:\/(approve|reject|send|accept|decline|simulate))?$/.exec(
      path,
    );
  const q = match ? s.quotes.find((q) => q.id === Number(match[1])) : undefined;
  if (match) check(q, "Cotización inexistente");
  if (path === "quotes" || (q && !match?.[2])) {
    check(
      !q ||
        ["Borrador", "Incompleta", "Precio externo", "Pendiente"].includes(
          q.status,
        ),
      "Documento cerrado",
    );
    const body = order.parse(input),
      data = sale(s, body, at);
    const status = body.draft
      ? "Borrador"
      : data.total === null
        ? "Precio externo"
        : !body.confirmed
          ? "Incompleta"
          : "Pendiente";
    const eligible =
      status === "Pendiente" &&
      !body.discount &&
      data.total !== null &&
      data.total <= 100000 &&
      data.lines.every(
        (l) => l.auto && !l.external && !l.manual && l.specs.trim(),
      );
    return {
      quote: {
        ...data,
        id: q?.id ?? s.settings.firstQuote + s.quotes.length,
        expiry: day(at, 7),
        status,
        eligible,
        discount: body.discount,
        confirmed: body.confirmed,
      },
    };
  }
  if (q && match) {
    if (match[2] === "simulate") {
      check(
        q.status === "Pendiente" &&
          s.settings.mode === "Simulación" &&
          q.expiry >= day(at),
        "Simulación no disponible",
      );
      const chat = s.chats.find((c) => c.phone === q.customer.phone);
      const valid = z.strictObject({ document: z.literal(true) }).parse(input);
      return {
        quote: {
          ...q,
          company: q.company,
          simulation:
            s.settings.enabled &&
            simulateDecision(
              q,
              chat,
              s.products,
              Date.parse(at),
              valid.document,
              false,
            ),
        },
      };
    }
    const transitions: Record<string, string[]> = {
      approve: ["Pendiente", "Aprobada"],
      reject: ["Pendiente", "Rechazada"],
      send: ["Aprobada", "Enviada"],
      accept: ["Enviada", "Aceptada"],
      decline: ["Enviada", "Rechazada por cliente"],
    };
    const [before, status] = transitions[match[2]];
    check(q.status === before, "Transición no permitida");
    check(q.expiry >= day(at), "Cotización vencida");
    if (status === "Enviada") {
      const chat = s.chats.find((c) => c.phone === q.customer.phone);
      check(
        chat &&
          !chat.paused &&
          chat.last > 0 &&
          Date.parse(at) - chat.last < 86400000,
        "Se requiere conversación activa dentro de las últimas 24 horas",
      );
      return {
        quote: { ...q, status },
        chat: {
          ...chat,
          messages: [
            ...chat.messages,
            {
              at,
              body: "Cotización #" + q.id + " (simulación)",
              from: "Gerencia",
              id: crypto.randomUUID(),
            },
          ],
        },
      };
    }
    return { quote: { ...q, status } };
  }
  if (path === "delivery-notes") {
    const b = z
      .strictObject({
        quote: z.number().int().positive().optional(),
        nit: text,
        items: z.array(item).min(1).max(100),
        address: text,
        destination: text,
        responsible: text,
        purchase: z.string().max(100),
        confirmed: z.literal(true),
      })
      .parse(input);
    unique(b.items);
    const { address, destination, responsible, purchase, quote } = b;
    const base = {
      address,
      destination,
      responsible,
      purchase,
      quote,
      id: s.settings.firstNote + s.notes.length,
    };
    if (!quote) {
      const data = sale(s, { ...b, discount: false, draft: false }, at);
      check(data.total !== null, "Falta precio");
      return { note: { ...base, ...data } };
    }
    const source = s.quotes.find(
      (x) =>
        x.id === quote && x.status === "Aceptada" && x.customer.nit === b.nit,
    );
    check(source, "Se requiere una cotización aceptada del cliente");
    const lines = b.items.map((i) => {
      const l = source.lines.find((x) => x.code === i.code);
      check(
        l && i.manual === undefined && i.qty <= remaining(s, source, l),
        "Cantidad o precio no permitido",
      );
      return calculate(l, i.qty, l.manual);
    });
    return {
      note: {
        ...base,
        date: day(at),
        company: s.settings,
        customer: source.customer,
        lines,
        total: total(lines),
      },
    };
  }
  if (path === "simulate/answer") {
    const { phone, interpretation } = z
      .strictObject({ phone: text, interpretation: z.unknown() })
      .parse(input);
    const chat = s.chats.find((c) => c.phone === phone);
    check(
      s.settings.enabled &&
        chat &&
        !chat.paused &&
        chat.last &&
        Date.parse(at) - chat.last < 86400000 &&
        chat.messages.at(-1)?.from === "Texto",
      "Revise la ventana, la pausa y el interruptor general",
    );
    const result = answer(interpretation, s.products, s.settings.name);
    return {
      chat: {
        ...chat,
        paused: result.paused,
        messages: [
          ...chat.messages,
          {
            at,
            from: "Asistente simulado",
            body: result.body,
            id: crypto.randomUUID(),
          },
        ],
      },
    };
  }
  if (path === "simulate" || path === "conversations/pause") {
    const { phone, body, kind, paused, id } = z
      .strictObject({
        phone: text,
        body: text.optional(),
        kind: z.enum(["Texto", "Archivo", "Gerencia"]).optional(),
        paused: z.boolean().optional(),
        id: text.optional(),
      })
      .parse(input);
    const chat = s.chats.find((c) => c.phone === phone) ?? {
      phone,
      last: 0,
      messages: [],
      paused: false,
    };
    if (path === "conversations/pause") {
      check(paused !== undefined, "Falta estado");
      return { chat: { ...chat, paused } };
    }
    check(
      body && kind && id && !chat.messages.some((m) => m.id === id),
      "Mensaje incompleto o duplicado",
    );
    return {
      chat: {
        ...chat,
        phone,
        last: kind === "Gerencia" ? chat.last : Date.parse(at),
        paused: chat.paused || kind !== "Texto",
        messages: [...chat.messages, { at, body, from: kind, id }],
      },
    };
  }
  throw Error("Acción desconocida");
}
