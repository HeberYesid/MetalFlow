import type { Quote, Note } from "./domain.ts";
const units =
  "cero un dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiún veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve".split(
    " ",
  );
export function words(n: number): string {
  if (n < 30) return units[n];
  if (n === 100) return "cien";
  const r = n % 10;
  if (n < 100)
    return (
      [
        "",
        "",
        "",
        "treinta",
        "cuarenta",
        "cincuenta",
        "sesenta",
        "setenta",
        "ochenta",
        "noventa",
      ][Math.floor(n / 10)] + (r ? " y " + words(r) : "")
    );
  const base = n < 1000 ? 100 : n < 1000000 ? 1000 : 1000000;
  const count = Math.floor(n / base);
  const prefix =
    base === 100
      ? [
          "",
          "ciento",
          "doscientos",
          "trescientos",
          "cuatrocientos",
          "quinientos",
          "seiscientos",
          "setecientos",
          "ochocientos",
          "novecientos",
        ][count]
      : base === 1000
        ? count === 1
          ? "mil"
          : words(count) + " mil"
        : count === 1
          ? "un millón"
          : words(count) + " millones";
  return prefix + (n % base ? " " + words(n % base) : "");
}
type Sale = Quote | Note;
const money = (n: number) => "$ " + n.toLocaleString("es-CO");
export function content(s: Sale) {
  if (
    !s.total ||
    ("status" in s && !["Aprobada", "Enviada", "Aceptada"].includes(s.status))
  )
    throw Error("Documento pendiente de aprobación");
  const c = s.customer,
    b = s.company;
  return {
    title: ("expiry" in s ? "Cotización" : "Remisión") + " N.º " + s.id,
    info: [
      b.name + "   /   NIT " + b.nit,
      b.city +
        "   ·   " +
        s.date +
        ("expiry" in s ? "   ·   Válida hasta " + s.expiry : "   ·   Entrega"),
      c.name + "   /   NIT " + c.nit,
      c.address,
      c.contact + "   ·   " + c.phone + "   ·   " + c.email,
      ...("destination" in s
        ? [
            "Entregar en " + s.address + " · " + s.destination,
            "Orden de compra " + (s.purchase || "N/A"),
          ]
        : []),
    ],
    headers: ["Descripción", "Cant.", "Unitario", "Importe"],
    rows: s.lines.map((l) => [
      [l.code, l.name, l.description, l.specs, l.unit]
        .filter(Boolean)
        .join(" · "),
      String(l.qty),
      money((l.manual ?? l.price)!),
      money(l.subtotal!),
    ]),
    end: [
      "Total COP   " + money(s.total),
      words(s.total) +
        (s.total % 1000000 === 0 ? " de" : "") +
        (s.total === 1 ? " peso colombiano" : " pesos colombianos"),
      "Sin IVA. Transporte incluido.",
      "Gerencia · " + b.manager,
      ...("destination" in s
        ? [
            "Entrega · " + s.responsible,
            "",
            "Recibido y firma ____________________________________",
          ]
        : []),
    ],
    foot: "DEMOSTRACIÓN   /   " + b.contact,
  };
}
