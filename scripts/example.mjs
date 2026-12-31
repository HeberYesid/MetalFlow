import * as x from "@e965/xlsx";
const book = x.utils.book_new();
const rows = Array.from({ length: 100 }, (_, i) => ({
  Código: "R" + String(i + 1).padStart(3, "0"),
  Nombre: i === 1 ? "Eje de acero" : "Rodillo " + (i + 3) + " pulgadas",
  Categoría: i === 1 ? "Ejes" : "Rodillos",
  Descripción: "Acero al carbono",
  Especificaciones: "Longitud 60 cm",
  Unidad: "und",
  "Precio de venta": i === 99 ? "" : i === 1 ? 35000 : 45000 + i * 500,
  Modalidad: i === 99 ? "Externa" : "Fijo",
  Estado: "Activo",
  "Envío automático": "No",
}));
x.utils.book_append_sheet(book, x.utils.json_to_sheet(rows), "Productos");
import { writeFileSync } from "node:fs";
writeFileSync(
  "examples/catalogo.xlsx",
  x.write(book, { type: "buffer", bookType: "xlsx" }),
);
