import { it, expect } from "vitest";
import { deliver, type Queue } from "../src/outbound";
import { decide, initial } from "../src/domain";
it("no repite un envío con respuesta incierta y no envía sin aprobación", async () => {
  const state = initial(),
    at = new Date().toISOString(),
    phone = "+570000000000";
  state.customers = [
    {
      phone,
      name: "Empresa",
      nit: "1",
      contact: "Ana",
      email: "test@example.com",
      address: "Calle",
    },
  ];
  state.products = [
    {
      code: "A",
      price: 100001,
      active: true,
      auto: true,
      external: false,
      name: "Rodillo",
      unit: "und",
      updated: at,
      specs: "60 cm",
      category: "Prueba",
      description: "",
    },
  ];
  state.quotes = [
    decide(
      state,
      "quotes",
      { items: [{ code: "A", qty: 1 }], nit: "1", confirmed: true },
      at,
      [],
    ).quote!,
  ];
  state.chats = [{ phone, paused: false, last: Date.now(), messages: [] }];
  let status = "",
    sent = 0;
  const queue: Queue = {
    async claim() {
      if (status) return false;
      status = "preparando";
      return true;
    },
    async update(_, from, to) {
      expect(status).toBe(from);
      status = to;
    },
  };
  const attempt = () =>
    deliver(
      1,
      async () => state,
      async () => new TextEncoder().encode("%PDF-" + ".".repeat(550)),
      queue,
      async (url) => {
        if (String(url).endsWith("upload"))
          return Response.json({ id: "media" });
        sent++;
        throw Error("timeout");
      },
      "+570000000001",
      "test",
    );
  await expect(attempt()).rejects.toThrow(/Aprobación/);
  expect(sent).toBe(0);
  state.quotes = [decide(state, "quotes/1/approve", {}, at, []).quote!];
  await expect(attempt()).rejects.toThrow(/revisión/);
  expect(status).toBe("revisar");
  await expect(attempt()).rejects.toThrow(/registrada/);
  expect(sent).toBe(1);
});
