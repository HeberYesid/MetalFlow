import { useState } from "react";
import { search } from "./catalog";
import { remaining, type Quote, type Note } from "./domain";
import { cop, Lines, request, type Props } from "./ui";
type Item = { code: string; qty: number; manual?: number };
export function Editor({
  s,
  save,
  report,
  edit,
  source,
  note,
  close,
}: Props & { edit?: Quote; source?: Quote; note: boolean; close: () => void }) {
  const [step, setStep] = useState(1),
    [nit, setNit] = useState(source?.customer.nit ?? edit?.customer.nit ?? ""),
    [items, setItems] = useState<Item[]>(
      edit?.lines.map(({ code, qty, manual }) => ({ code, qty, manual })) ?? [],
    ),
    [query, setQuery] = useState(""),
    [review, setReview] = useState<Quote | Note>(),
    [confirmed, setConfirmed] = useState(false);
  const [delivery, setDelivery] = useState({
    address: source?.customer.address ?? "",
    destination: "",
    purchase: "",
    responsible: "",
  });
  const customer = source?.customer ?? s.customers.find((c) => c.nit === nit);
  const products = source?.lines ?? s.products.filter((p) => p.active);
  const path = note ? "delivery-notes" : edit ? "quotes/" + edit.id : "quotes";
  const data = {
    nit,
    items,
    confirmed: true,
    ...(note
      ? { ...delivery, quote: source?.id }
      : { discount: edit?.discount ?? false }),
  };
  async function next() {
    try {
      if (step === 2) {
        const result = await request("review", s.revision, { path, data });
        setReview(result.quote ?? result.note);
      }
      setConfirmed(false);
      setStep(step + 1);
    } catch (e) {
      report(String(e));
    }
  }
  async function finish(draft = false) {
    if (
      await save(
        path,
        draft ? { ...data, draft: true, confirmed: false } : data,
      )
    )
      close();
  }
  return (
    <>
      <div className="steps">
        {["Cliente", "Productos", "Revisar"].map((v, i) => (
          <span key={v} aria-current={step === i + 1 ? "step" : undefined}>
            {i + 1}　{v}
          </span>
        ))}
      </div>
      {step === 1 && (
        <>
          <h2>
            {note
              ? "Nueva remisión"
              : edit
                ? "Editar cotización"
                : "Nueva cotización"}
          </h2>
          <label>
            Empresa
            <select
              disabled={!!source}
              value={nit}
              onChange={(e) => setNit(e.target.value)}
            >
              <option value="">Seleccione un cliente</option>
              {s.customers.map((c) => (
                <option key={c.nit} value={c.nit}>
                  {c.name} · {c.nit}
                </option>
              ))}
            </select>
          </label>
          {!s.customers.length && (
            <p>Registre una empresa en Clientes para empezar.</p>
          )}
          {customer && (
            <p>
              {customer.contact} · {customer.phone}
              <br />
              {customer.address}
            </p>
          )}
          {note && (
            <section className="grid">
              {Object.entries({
                address: "Dirección de entrega",
                destination: "Destino",
                purchase: "Orden de compra (opcional)",
                responsible: "Responsable",
              }).map(([k, v]) => (
                <label key={k}>
                  {v}
                  <input
                    value={delivery[k as keyof typeof delivery]}
                    onChange={(e) =>
                      setDelivery({ ...delivery, [k]: e.target.value })
                    }
                  />
                </label>
              ))}
            </section>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <h2>Productos de {customer?.name}</h2>
          {items.map((item, i) => {
            const p = products.find((p) => p.code === item.code);
            const update = (change: Partial<Item>) =>
              setItems(
                items.map((v, j) => (i === j ? { ...v, ...change } : v)),
              );
            return (
              <article key={item.code}>
                <span>
                  {p?.name ?? item.code}
                  <small>{cop(p?.price ?? null)}</small>
                </span>
                <label>
                  Cantidad
                  <input
                    type="number"
                    min="1"
                    value={item.qty || ""}
                    onChange={(e) => update({ qty: Number(e.target.value) })}
                  />
                </label>
                {!source && (
                  <label>
                    {p?.external
                      ? "Precio externo"
                      : "Precio manual (opcional)"}
                    <input
                      type="number"
                      min="1"
                      value={item.manual ?? ""}
                      onChange={(e) =>
                        update({
                          manual: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        })
                      }
                    />
                  </label>
                )}
                <button
                  className="secondary"
                  onClick={() => setItems(items.filter((x) => x !== item))}
                >
                  Quitar
                </button>
              </article>
            );
          })}
          <input
            placeholder="Buscar producto"
            aria-label="Buscar producto"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="scroll">
            {search(products, query)
              .filter((p) => !items.some((i) => i.code === p.code))
              .map((p) => {
                const left = source
                  ? remaining(
                      s,
                      source,
                      source.lines.find((l) => l.code === p.code)!,
                    )
                  : undefined;
                return (
                  <article key={p.code}>
                    <span>
                      {p.code} · {p.name}
                      <small>
                        {p.specs} · {cop(p.price)}{" "}
                        {left !== undefined ? " · Pendientes " + left : ""}
                      </small>
                    </span>
                    <button
                      disabled={left === 0}
                      className="secondary"
                      onClick={() =>
                        setItems([...items, { code: p.code, qty: 1 }])
                      }
                    >
                      Agregar
                    </button>
                  </article>
                );
              })}
          </div>
        </>
      )}
      {step === 3 && review && (
        <>
          <h2>{review.customer.name}</h2>
          <p>
            {note ? "Remisión" : "Cotización"} #{review.id}{" "}
            {"expiry" in review
              ? "· Válida hasta " + review.expiry
              : "· " + review.destination}
          </p>
          <Lines sale={review} />
          <p>
            {review.total === null
              ? "Falta el precio externo."
              : note
                ? "Verifique las cantidades entregadas."
                : review.total > 100000
                  ? "Supera $ 100.000 y requiere tu aprobación."
                  : "Requiere aprobación en modo supervisado."}
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            Confirmo los datos y las cantidades
          </label>
        </>
      )}
      <footer>
        <button
          className="secondary"
          onClick={() => (step === 1 ? close() : setStep(step - 1))}
        >
          {step === 1 ? "Cancelar" : "Atrás"}
        </button>
        {step === 2 && !note && (
          <button
            disabled={!items.length}
            className="secondary"
            onClick={() => finish(true)}
          >
            Guardar borrador
          </button>
        )}
        {step < 3 ? (
          <button
            disabled={!customer || (step === 2 && !items.length)}
            onClick={next}
          >
            Continuar
          </button>
        ) : (
          <button disabled={!confirmed} onClick={() => finish()}>
            {note ? "Emitir remisión" : "Guardar cotización"}
          </button>
        )}
      </footer>
    </>
  );
}
