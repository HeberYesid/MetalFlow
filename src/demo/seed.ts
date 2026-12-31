import type { Row } from "../api.ts";
import { decide, replay, type Event } from "../domain.ts";

const categories = [
  ["Tubo cuadrado", "mm", "barra"],
  ["Ángulo laminado", "mm", "barra"],
  ["Lámina galvanizada", "mm", "hoja"],
  ["Perfil estructural", "mm", "barra"],
  ["Malla electrosoldada", "cm", "panel"],
] as const;

const customerNames = [
  "Taller Horizonte",
  "Montajes Trébol",
  "Estructuras Mirador",
  "Obras Cobalto",
  "Soldaduras Andinas",
  "Proyectos Nébula",
  "Taller La Cantera",
  "Infraestructura Cumbre",
  "Diseños Roble",
  "Manufacturas Brisa",
  "Montajes Ámbar",
  "Construcciones Velero",
  "Taller Estación",
  "Estructuras Olivo",
  "Proyectos Granito",
];

export function seedDemo(now = new Date()): Row[] {
  const daysAgo = (days: number) =>
    new Date(now.getTime() - days * 86400000).toISOString();
  const history: Event[] = [];
  function add(action: string, input: unknown, at: string) {
    const changes = decide(replay(history), action, input, at, history);
    history.push({ revision: history.length + 1, at, action, changes });
    return changes;
  }

  add(
    "settings",
    {
      ...replay(history).settings,
      name: "MetalFlow",
      nit: "DEMO",
      manager: "Equipo de demostración",
      enabled: true,
    },
    daysAgo(105),
  );

  const products = Array.from({ length: 100 }, (_, index) => {
    const [category, measure, unit] = categories[Math.floor(index / 20)];
    const size = 20 + (index % 20) * 5;
    const external = index >= 95;
    return {
      code: "MF-" + String(index + 1).padStart(3, "0"),
      name: category + " " + size + " " + measure,
      category,
      specs: size + " " + measure + " · calibre " + (12 + (index % 6)),
      unit,
      price: external ? null : 9500 + index * 1250,
      external,
      active: index !== 94,
      auto: !external && index < 60,
    };
  });
  add("imports/confirm", products, daysAgo(105));

  const customers = customerNames.map((name, index) => {
    const number = index + 1;
    const customer = {
      name,
      nit: "DEMO-" + String(number).padStart(3, "0"),
      contact:
        ["Ana", "Mateo", "Lucía", "Diego", "Sofía"][index % 5] +
        " " +
        ["Arce", "Lagos", "Ríos"][Math.floor(index / 5)],
      phone: "+1 202-555-" + (100 + number).toString().padStart(4, "0"),
      email: "cliente" + number + "@example.com",
      address: "Bodega de demostración " + number,
    };
    add("customers", customer, daysAgo(105));
    return customer;
  });

  for (let index = 0; index < 16; index++) {
    const days =
      index < 3
        ? [96, 64, 33][index]
        : index < 11
          ? 5 - (index % 4)
          : index % 3;
    const at = daysAgo(days);
    const { quote } = add(
      "quotes",
      {
        nit: customers[index % customers.length].nit,
        confirmed: true,
        items: [
          { code: products[index * 4].code, qty: 2 + index },
          { code: products[index * 4 + 1].code, qty: 1 + (index % 4) },
        ],
      },
      at,
    );
    if (quote && index >= 3 && index < 11)
      add("quotes/" + quote.id + "/approve", {}, at);
  }

  for (let index = 0; index < 10; index++) {
    const customer = customers[index];
    add(
      "delivery-notes",
      {
        nit: customer.nit,
        confirmed: true,
        items: [{ code: products[index * 7].code, qty: 3 + index }],
        address: customer.address,
        destination: customer.name,
        responsible: customer.contact,
        purchase: "OC-DEMO-" + (index + 1),
      },
      daysAgo(index % 5),
    );
  }

  const inquiries = [
    "Hola, ¿tienen tubo cuadrado de 20 mm?",
    "Necesito cinco ángulos laminados para un montaje.",
    "¿Cuál es el precio de la lámina galvanizada?",
    "Les comparto el listado de materiales para la obra.",
    "¿Me pueden cotizar tres perfiles estructurales?",
    "Busco malla electrosoldada para un cerramiento.",
  ];
  for (const [index, body] of inquiries.entries()) {
    const { phone } = customers[index];
    add(
      "simulate",
      { phone, body, kind: "Texto", id: "demo-" + index },
      daysAgo(index < 4 ? 0 : index - 3),
    );
    if (index === 3)
      add(
        "simulate",
        {
          phone,
          body: "Lista de materiales.pdf",
          kind: "Archivo",
          id: "demo-archivo",
        },
        daysAgo(0),
      );
  }

  return history.map(({ revision, at, action, changes }) => ({
    revision,
    at,
    action,
    changes: JSON.stringify(changes),
    request_id: "demo-seed-" + revision,
    digest: "demo-seed",
  }));
}
