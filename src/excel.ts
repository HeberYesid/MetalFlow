import * as x from "@e965/xlsx";
import { normalize } from "./catalog";
import { fields } from "./fields";
export function readWorkbook(bytes: ArrayBuffer) {
  if (bytes.byteLength > 5_000_000 || new Uint8Array(bytes)[0] !== 80)
    throw Error("Seleccione un archivo XLSX de hasta 5 MB.");
  const book = x.read(bytes, { sheetRows: 502, sheets: 0 });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet || (sheet["!fullref"] && sheet["!fullref"] !== sheet["!ref"]))
    throw Error("Revise la hoja. Máximo 500 productos.");
  const [headers, ...rows] = x.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    blankrows: false,
  });
  if (!headers || !rows.length || rows.length > 500)
    throw Error("Se requieren de 1 a 500 productos.");
  const names = headers.map(String);
  const mapping = Object.fromEntries(
    Object.entries(fields).map(([k, label]) => [
      k,
      names.findIndex((n) =>
        [normalize(label), k, k === "price" ? "precio" : "__"].includes(
          normalize(n),
        ),
      ),
    ]),
  );
  return { names, rows, mapping };
}
export function convert(rows: unknown[][], mapping: Record<string, number>) {
  const columns = Object.keys(fields).map((k) => mapping[k]);
  if (
    columns.some((i) => !Number.isInteger(i) || i < 0) ||
    new Set(columns).size !== columns.length
  )
    throw Error("Asocie cada campo a una columna diferente.");
  return rows.map((row) => {
    const result: Record<string, unknown> = {};
    for (const k of Object.keys(fields)) {
      const raw = String(row[mapping[k]] ?? "").trim(),
        s = normalize(raw);
      const values: Record<string, string[]> = {
        external: ["fijo", "externa", "cotizacion externa"],
        active: ["inactivo", "activo"],
        auto: ["no", "si"],
      };
      if (values[k]) {
        const i = values[k].indexOf(s);
        result[k] = i < 0 ? raw : i > 0;
      } else if (k === "price")
        result[k] = !raw ? null : /^\d+$/.test(raw) ? Number(raw) : raw;
      else result[k] = raw;
    }
    return result;
  });
}
