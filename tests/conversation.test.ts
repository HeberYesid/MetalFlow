import { it, expect } from "vitest";
import { decide, initial } from "../src/domain";
import { handleTurn } from "../src/conversation";
it("conserva dos líneas, aísla el teléfono y solo prepara borrador", async () => {
  const s = initial(),
    at = new Date().toISOString();
  s.settings.enabled = true;
  s.customers = [
    {
      name: "Empresa",
      nit: "1",
      phone: "555",
      address: "Calle",
      email: "test@example.com",
      contact: "Ana",
    },
  ];
  s.products = ["R3", "R4"].map((code) => ({
    code,
    active: true,
    external: false,
    auto: true,
    unit: "und",
    price: 1000,
    updated: at,
    description: "",
    specs: "60 cm",
    category: "Prueba",
    name: "Rodillo " + code,
  }));
  function receive(phone: string, body: string) {
    const chat = decide(
      s,
      "simulate",
      { phone, body, id: crypto.randomUUID(), kind: "Texto" },
      at,
      [],
    ).chat!;
    s.chats = [...s.chats.filter((c) => c.phone !== phone), chat];
  }
  const items = s.products.map((p, i) => ({
    code: p.code,
    qty: i ? 5 : 10,
    specs: "60 cm",
    ambiguous: false,
  }));
  const turn = (intent: string) =>
    handleTurn(
      s,
      "555",
      at,
      async () => ({ intent, items, discount: false }),
      async () => true,
    );
  receive("555", "Necesito diez de 3 y cinco de 4, todos de 60 cm");
  s.chats = [(await turn("cotizar")).chat!];
  receive("777", "Otro cliente");
  receive("555", "Los primeros mejor que sean 15");
  items[0].qty = 15;
  const change = await turn("modificar");
  expect(change.chat?.order?.map((x) => x.qty)).toEqual([15, 5]);
  expect(s.chats.find((c) => c.phone === "777")?.order).toBeUndefined();
  s.chats = [change.chat!];
  receive("555", "Confirmo ambos");
  const draft = await turn("confirmar");
  expect(draft.quote?.status).toBe("Borrador");
  expect(draft.quote?.total).toBe(20000);
  expect(draft.chat?.paused).toBe(true);
  const blocked = await handleTurn(
    s,
    "555",
    at,
    async () => {
      throw Error("No debe invocarse");
    },
    async () => false,
  );
  expect(blocked.quote).toBeUndefined();
  expect(blocked.chat?.paused).toBe(true);
});
