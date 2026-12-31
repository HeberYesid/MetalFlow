import { it, expect } from "vitest";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { PDFDocument } from "pdf-lib";
import { preview, stripDate } from "../src/catalog";
import { readWorkbook, convert } from "../src/excel";
import { decide, replay, day, remaining, type Event } from "../src/domain";
import { words } from "../src/template";
import { pdf, word } from "../src/documents";
import { api, params, sql, type Row } from "../src/api";
import worker from "../src/worker";
const at = "2026-12-31T23:35:00Z";
const client = {
  name: "Aceros del Norte",
  contact: "Ana López",
  nit: "100",
  phone: "555",
  email: "ana@example.com",
  address: "Calle de prueba",
};
const book = readWorkbook(
  new Uint8Array(readFileSync("examples/catalogo.xlsx")).buffer,
);
const rows = convert(book.rows, book.mapping);
const base = { nit: "100", items: [{ code: "R001", qty: 2 }], confirmed: true };
function fixture() {
  const history: Event[] = [];
  const state = () => replay(history);
  function run(action: string, data: unknown = {}) {
    const changes = decide(state(), action, data, at, history);
    history.push({ revision: history.length + 1, action, changes, at });
    return changes;
  }
  run("imports/confirm", rows);
  run("customers", client);
  return { history, state, run };
}
it("importa 100, conserva ausentes, restaura y mantiene importes históricos", () => {
  const { run, state } = fixture();
  expect(state().products).toHaveLength(100);
  run("quotes", base);
  run(
    "imports/confirm",
    rows.slice(0, 99).map((r) => ({ ...r, price: 19000 })),
  );
  expect(state().products).toHaveLength(100);
  expect(state().products[0].price).toBe(19000);
  expect(state().quotes[0].total).toBe(90000);
  run("imports/restore", { revision: 1 });
  expect(state().products[0].price).toBe(45000);
  expect(state().imports).toHaveLength(3);
  expect(preview(state().products, rows, at).changes).toHaveLength(0);
  expect(() => run("imports/confirm", [rows[0], rows[0]])).toThrow();
  expect(() => run("imports/confirm", [{ ...rows[0], price: 0 }])).toThrow();
  expect(day("2027-01-01T04:59:00Z", 7)).toBe("2027-01-07");
});
it("exige confirmación, precio externo y aprobación humana", () => {
  const { run, state } = fixture();
  for (const qty of [-1, 0, 1.5, NaN, Infinity])
    expect(() =>
      run("quotes", { ...base, items: [{ code: "R001", qty }] }),
    ).toThrow();
  expect(
    run("quotes", { ...base, items: [{ code: "R100", qty: 1 }] }).quote?.status,
  ).toBe("Precio externo");
  expect(() => run("quotes/1/approve")).toThrow();
  run("quotes/1", { ...base, items: [{ code: "R100", qty: 1, manual: 4500 }] });
  expect(state().quotes[0].eligible).toBe(false);
  expect(() => run("quotes/1/send")).toThrow();
  run("quotes/1/approve");
  expect(() => run("quotes/1", base)).toThrow();
  expect(() => run("quotes/1/send")).toThrow();
});
it("aplica el límite al total y excluye descuentos, cambios y permisos faltantes", () => {
  const { run, state } = fixture();
  for (const price of [99999, 100000, 100001]) {
    run("imports/confirm", [
      { ...stripDate(state().products[0]), price, auto: true },
    ]);
    const item = { code: "R001", qty: 1 };
    expect(run("quotes", { ...base, items: [item] }).quote?.eligible).toBe(
      price <= 100000,
    );
    for (const b of [
      { items: [item, { code: "R002", qty: 1 }] },
      { items: [{ ...item, manual: 1 }] },
      { items: [item], confirmed: false },
      { items: [item], discount: true },
    ])
      expect(run("quotes", { ...base, ...b }).quote?.eligible).toBe(false);
  }
});
it("pausa, aísla clientes, bloquea duplicados y descuenta entregas parciales", () => {
  const { run, state } = fixture();
  run("quotes", base);
  run("quotes/1/approve");
  const msg = { kind: "Texto", body: "Hola", phone: "555", id: "one" };
  run("simulate", { ...msg, phone: "556" });
  expect(() => run("quotes/1/send")).toThrow();
  run("simulate", msg);
  expect(() => run("simulate", msg)).toThrow();
  run("simulate", { ...msg, id: "two", kind: "Gerencia" });
  expect(() => run("quotes/1/send")).toThrow();
  run("conversations/pause", { phone: "555", paused: false });
  run("quotes/1/send");
  expect(() => run("quotes/1/send")).toThrow();
  run("quotes/1/accept");
  const note = {
    ...base,
    quote: 1,
    items: [{ code: "R001", qty: 1 }],
    address: "Calle",
    destination: "Planta",
    purchase: "",
    responsible: "Ana",
  };
  run("delivery-notes", note);
  const q = state().quotes[0];
  expect(remaining(state(), q, q.lines[0])).toBe(1);
  run("delivery-notes", note);
  expect(() => run("delivery-notes", note)).toThrow();
  expect(run("delivery-notes", { ...note, quote: undefined }).note?.id).toBe(3);
  expect(state().quotes[0].total).toBe(90000);
});
it("serializa escrituras y restaura una copia de SQLite", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/0001.sql", "utf8"));
  const store = {
    async read() {
      return db
        .prepare("SELECT * FROM events ORDER BY revision")
        .all() as Row[];
    },
    async insert(r: Row) {
      db.prepare(sql).run(...params(r));
    },
  };
  const key = crypto.randomUUID();
  const create = (id: string) =>
    api(
      new Request("https://local/api/customers", {
        method: "POST",
        headers: {
          origin: "https://local",
          "content-type": "application/json",
          "idempotency-key": id,
        },
        body: JSON.stringify({ revision: 0, data: client }),
      }),
      store,
    );
  const result = await Promise.all([create(key), create(crypto.randomUUID())]);
  expect(result.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await create(key)).status).toBe(200);

  const copy = new DatabaseSync(":memory:");
  copy.exec(readFileSync("migrations/0001.sql", "utf8"));
  for (const row of await store.read()) copy.prepare(sql).run(...params(row));
  expect(copy.prepare("SELECT * FROM events").all()).toEqual(
    await store.read(),
  );
  db.close();
  copy.close();
  for (const path of ["/", "/api/state", "/webhooks/ycloud"])
    expect(
      (
        await worker.fetch(
          new Request("https://local" + path),
          {} as Parameters<typeof worker.fetch>[1],
        )
      ).status,
    ).toBe(403);
});
it.each([1, 5, 30])(
  "exporta %i productos con encabezado repetido",
  async (n) => {
    const { run } = fixture();
    const draft = run("quotes", {
      ...base,
      items: rows.slice(0, n).map((r) => ({ code: r.code, qty: 1 })),
    }).quote!;
    const logo = readFileSync("public/metalflow.png");
    await expect(pdf(draft, logo)).rejects.toThrow();
    const sale = run("quotes/1/approve").quote!;
    const bytes = await pdf(sale, logo),
      doc = await word(sale, logo);
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(
      n === 30 ? 2 : 1,
    );
    expect(doc.slice(0, 2)).toEqual(new Uint8Array([80, 75]));
    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/muestra-" + n + ".pdf", bytes);
    writeFileSync("test-results/muestra-" + n + ".docx", doc);
    expect(words(125000)).toBe("ciento veinticinco mil");
  },
);
