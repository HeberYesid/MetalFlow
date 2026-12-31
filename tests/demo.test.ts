import { afterEach, expect, it, vi } from "vitest";
import { replay, type State } from "../src/domain";
import { seedDemo } from "../src/demo/seed";
import { demoFetch, resetDemo, sessionStore } from "../src/demo/transport";

function storage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("creates a dated catalog, customers, quotes, delivery notes and chats", () => {
  const rows = seedDemo(new Date("2026-12-31T18:00:00Z"));
  const s = replay(
    rows.map((row) => ({ ...row, changes: JSON.parse(row.changes) })),
  );
  expect(s.products).toHaveLength(100);
  expect(s.customers).toHaveLength(15);
  expect(s.notes).toHaveLength(10);
  expect(s.chats).toHaveLength(6);
  expect(s.quotes.filter((q) => q.expiry < "2026-12-31")).toHaveLength(3);
  expect(
    s.quotes.filter(
      (q) => q.status === "Pendiente" && q.expiry >= "2026-12-31",
    ),
  ).toHaveLength(5);
  expect(s.quotes.filter((q) => q.status === "Aprobada")).toHaveLength(8);
  expect(s.customers.every((c) => c.email.endsWith("@example.com"))).toBe(true);
});

it("isolates demo data by storage and rejects writes from before reset", async () => {
  const tab = storage();
  const beforeReset = sessionStore(tab);
  const seeded = await beforeReset.read();
  const anotherTab = sessionStore(storage());
  resetDemo(true, tab);
  await expect(
    beforeReset.insert({ ...seeded[0], revision: 1 }),
  ).rejects.toThrow("Revisión");
  expect(await sessionStore(tab).read()).toEqual([]);
  expect(await anotherTab.read()).toHaveLength(seeded.length);
  resetDemo(false, tab);
  expect(await sessionStore(tab).read()).toHaveLength(seeded.length);
});

it("serves reads, writes and issued documents without network calls", async () => {
  const tab = storage();
  const network = vi.fn();
  vi.stubEnv("MODE", "test");
  vi.stubGlobal("window", {
    location: { origin: "https://demo.example.com" },
    sessionStorage: tab,
  });
  vi.stubGlobal("fetch", network);

  const state = async () =>
    (await (await demoFetch("/api/state")).json()) as State;
  const seeded = await state();
  const expired = seeded.quotes.filter((q) => q.status === "Vencida");
  expect(expired).toHaveLength(3);
  expect(new Set(expired.map((q) => q.date.slice(0, 7))).size).toBe(3);
  expect(seeded.quotes.filter((q) => q.status === "Aprobada")).toHaveLength(8);
  const approved = seeded.quotes.find((q) => q.status === "Aprobada")!;
  const doc = await demoFetch("/api/documents/C-" + approved.id);
  expect(doc.status).toBe(200);
  expect(await doc.json()).toMatchObject({
    sale: { id: approved.id, status: "Aprobada" },
  });

  const post = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify({
      revision: seeded.revision,
      data: { ...seeded.customers[0], name: "Cliente modificado" },
    }),
  };
  expect((await demoFetch("/api/customers", post)).status).toBe(200);
  expect((await demoFetch("/api/customers", post)).status).toBe(200);
  expect((await state()).revision).toBe(seeded.revision + 1);
  expect(
    (await state()).customers.some((c) => c.name === "Cliente modificado"),
  ).toBe(true);
  await expect(
    demoFetch("https://other.example.com/api/state"),
  ).rejects.toThrow();
  resetDemo(true);
  expect(await state()).toMatchObject({
    revision: 0,
    products: [],
    quotes: [],
  });
  expect(network).not.toHaveBeenCalled();
});

it("uses the existing endpoint in localdb mode", async () => {
  const response = Response.json({ revision: 1 });
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubEnv("MODE", "localdb");
  vi.stubGlobal("fetch", fetchMock);
  const init = { cache: "no-store" } as const;
  await expect(demoFetch("/api/state", init)).resolves.toBe(response);
  expect(fetchMock).toHaveBeenCalledWith("/api/state", init);
});
