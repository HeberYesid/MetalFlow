import { demoFetch } from "./demo/transport";
import { useState, type ReactNode } from "react";
import type { State, Quote, Note } from "./domain";
import { search, type preview } from "./catalog";
import type { readWorkbook } from "./excel";
import { fields } from "./fields";
export type Props = {
  s: State;
  save: (path: string, data: unknown) => Promise<boolean>;
  report: (m: string) => void;
};
export const cop = (n: number | null) =>
  n === null ? "Por definir" : "$ " + n.toLocaleString("es-CO");
export function request(path: "state"): Promise<State>;
export function request(
  path: "review",
  revision: number,
  data: unknown,
): Promise<{ quote?: Quote; note?: Note }>;
export function request(
  path: "imports/preview",
  revision: number,
  data: unknown,
): Promise<ReturnType<typeof preview>>;
export function request(
  path: string,
  revision: number,
  data: unknown,
): Promise<unknown>;
export async function request(path: string, revision?: number, data?: unknown) {
  const r = await demoFetch(
    "/api/" + path,
    revision === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": crypto.randomUUID(),
          },
          body: JSON.stringify({ revision, data }),
        },
  );
  const body = await r.json();
  if (!r.ok) throw Error((body as { error: string }).error);
  return body;
}
export function Catalog({ s, save, report }: Props) {
  const [book, setBook] = useState<ReturnType<typeof readWorkbook>>(),
    [view, setView] = useState<ReturnType<typeof preview>>(),
    [query, setQuery] = useState("");
  async function run(apply = false) {
    if (!book) return;
    try {
      const { convert } = await import("./excel");
      const data = convert(book.rows, book.mapping);
      if (!apply) setView(await request("imports/preview", s.revision, data));
      else if (await save("imports/confirm", data)) {
        setBook(undefined);
        setView(undefined);
      }
    } catch (e) {
      report(String(e));
    }
  }
  return (
    <>
      <h2>Importar catálogo</h2>
      <p>Primera hoja del Excel · Se conservan los productos ausentes.</p>
      <label>
        Archivo de productos
        <input
          type="file"
          accept=".xlsx"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            setBook(undefined);
            setView(undefined);
            if (file)
              try {
                const { readWorkbook } = await import("./excel");
                setBook(readWorkbook(await file.arrayBuffer()));
              } catch (err) {
                report(String(err));
              }
          }}
        />
      </label>
      {book && (
        <>
          <section className="grid">
            {Object.entries(fields).map(([k, label]) => (
              <label key={k}>
                {label}
                <select
                  value={book.mapping[k]}
                  onChange={(e) => {
                    setView(undefined);
                    setBook({
                      ...book,
                      mapping: { ...book.mapping, [k]: Number(e.target.value) },
                    });
                  }}
                >
                  <option value={-1}>Elegir</option>
                  {book.names.map((n, i) => (
                    <option key={i} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </section>
          <button onClick={() => run()}>Vista previa</button>
        </>
      )}
      {view && (
        <>
          <h3>
            {view.changes.length} cambios · {view.absent.length} ausentes
          </h3>
          {view.errors.map((e, i) => (
            <p role="alert" key={i}>
              {e}
            </p>
          ))}
          <div className="scroll">
            {view.changes.map((c) => (
              <article key={c.after.code}>
                <span>
                  {c.after.code} · {c.after.name}
                  <small>
                    {c.status} · {c.after.specs} ·{" "}
                    {c.after.auto ? "Automático" : "Manual"}
                  </small>
                </span>
                {cop(c.before?.price ?? null)} → {cop(c.after.price)}
              </article>
            ))}
          </div>
          <button
            disabled={!!view.errors.length || !view.changes.length}
            onClick={() => run(true)}
          >
            Confirmar importación
          </button>
        </>
      )}
      <details>
        <summary>Historial de importaciones ({s.imports.length})</summary>
        {s.imports.map((v) => (
          <article key={v.revision}>
            Versión {v.revision} · {v.count} productos · {v.at.slice(0, 10)}
            <button
              className="secondary"
              onClick={() =>
                confirm(
                  "¿Restaurar esta versión completa y conservar el historial?",
                ) && save("imports/restore", { revision: v.revision })
              }
            >
              Restaurar
            </button>
          </article>
        ))}
      </details>
      <h2>Catálogo · {s.products.length}</h2>
      <input
        aria-label="Buscar productos"
        placeholder="Código, nombre o especificaciones"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {search(s.products, query).map((p) => (
        <article key={p.code}>
          <span>
            {p.name}
            <small>
              {p.code} · {p.specs} · {p.active ? "Activo" : "Inactivo"}
            </small>
          </span>
          <b>{cop(p.price)}</b>
        </article>
      ))}
    </>
  );
}
export function Lines({ sale }: { sale: Quote | Note }) {
  return (
    <>
      <div className="lines">
        <b>Producto</b>
        <b>Cant.</b>
        <b>Unitario</b>
        <b>Subtotal</b>
        {sale.lines.map((l) => (
          <div className="line" key={l.code}>
            <span>
              {l.name}
              <small>{l.specs}</small>
            </span>
            <span>{l.qty}</span>
            <span>{cop(l.manual ?? l.price)}</span>
            <span>{cop(l.subtotal)}</span>
          </div>
        ))}
      </div>
      <article>
        Total COP · Sin IVA<strong>{cop(sale.total)}</strong>
      </article>
    </>
  );
}
export function Downloads({
  sale,
  report,
}: {
  sale: Quote | Note;
  report: Props["report"];
}) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      {(["pdf", "docx"] as const).map((format) => (
        <button
          disabled={busy}
          className="secondary"
          key={format}
          onClick={async () => {
            setBusy(true);
            try {
              const doc = await demoFetch(
                "/api/documents/" + ("expiry" in sale ? "C-" : "R-") + sale.id,
                { cache: "no-store" },
              );
              if (!doc.ok) throw Error("Documento sin emitir");
              const issued = (await doc.json()) as { sale: Quote | Note };
              await (await import("./documents")).download(issued.sale, format);
            } catch (e) {
              report(String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {format === "pdf" ? "Descargar PDF" : "Word"}
        </button>
      ))}
    </>
  );
}
export function Form({
  fields,
  defaults = {},
  submit,
  children,
  title,
}: {
  fields: Record<string, string>;
  defaults?: Record<string, unknown>;
  submit: (v: Record<string, string>) => Promise<boolean>;
  children?: ReactNode;
  title: string;
}) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.currentTarget;
        if (
          await submit(
            Object.fromEntries(new FormData(f)) as Record<string, string>,
          )
        )
          f.reset();
      }}
    >
      <section className="grid">
        {Object.entries(fields).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              name={k}
              required
              type={k === "email" ? "email" : "text"}
              defaultValue={String(defaults[k] ?? "")}
            />
          </label>
        ))}
        {children}
      </section>
      <button>{title}</button>
    </form>
  );
}
