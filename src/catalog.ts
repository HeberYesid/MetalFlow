import { z } from "zod";
export const text = z.string().trim().min(1).max(250);
export const code = text
  .max(40)
  .regex(/^[a-zA-Z0-9._-]+$/)
  .transform((s) => s.toUpperCase());
export const price = z.number().int().positive().max(999999999999);
export const product = z
  .strictObject({
    code,
    name: text,
    category: text,
    description: z.string().max(500).default(""),
    specs: z.string().max(500).default(""),
    unit: text,
    price: price.nullable(),
    external: z.boolean(),
    active: z.boolean(),
    auto: z.boolean(),
  })
  .refine(
    (p) => (p.external ? p.price === null && !p.auto : p.price !== null),
    "Revise precio y modalidad. Un producto externo debe quedar sin precio y sin automatización.",
  );
export type Product = z.infer<typeof product> & { updated: string };
export function normalize(v: string) {
  return v
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
export function search(products: Product[], query: string) {
  return products.filter((p) =>
    normalize(
      [p.code, p.name, p.category, p.specs, p.description].join(" "),
    ).includes(normalize(query)),
  );
}
export function preview(current: Product[], data: unknown, at: string) {
  const rows = z.array(z.unknown()).min(1).max(500).parse(data);
  const errors: string[] = [],
    seen = new Set<string>();
  const map = new Map(current.map((p) => [p.code, p]));
  const changes: { before?: Product; after: Product; status: string }[] = [];
  rows.forEach((r, i) => {
    const parsed = product.safeParse(r);
    if (!parsed.success) {
      errors.push(
        "Fila " +
          (i + 2) +
          " · " +
          parsed.error.issues
            .map((x) => x.path.join(".") + " " + x.message)
            .join(", "),
      );
      return;
    }
    const p = parsed.data;
    if (seen.has(p.code)) {
      errors.push("Código duplicado " + p.code);
      return;
    }
    seen.add(p.code);
    const before = map.get(p.code);
    if (
      before &&
      JSON.stringify(product.parse(stripDate(before))) === JSON.stringify(p)
    )
      return;
    const after = { ...p, updated: at };
    changes.push({
      before,
      after,
      status: !p.active ? "Inactivo" : before ? "Modificado" : "Nuevo",
    });
    map.set(p.code, after);
  });
  return {
    errors,
    changes,
    products: [...map.values()],
    absent: current.filter((p) => !seen.has(p.code)).map((p) => p.code),
  };
}
export function stripDate(p: Product) {
  const { updated, ...row } = p;
  void updated;
  return row;
}
