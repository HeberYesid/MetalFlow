import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import type { State, Quote } from "./domain";
import { Catalog, Form, Lines, Downloads, cop, request } from "./ui";
import { Editor } from "./editor";
import { Dashboard } from "./Dashboard";
import { resetDemo } from "./demo/transport";
import "./style.css";
const demo = import.meta.env.MODE !== "localdb";
const navIcons = ["▦", "▤", "◇", "◎", "↗", "◫", "⚙"];
const sections = [
  "Inicio",
  "Cotizaciones",
  "Productos",
  "Clientes",
  "Remisiones",
  "Conversaciones",
  "Configuración",
];
function App() {
  const [s, set] = useState<State>(),
    [page, go] = useState("Inicio"),
    [notice, report] = useState(""),
    [query, filter] = useState(""),
    [busy, lock] = useState(false),
    [editor, open] = useState<{
      note: boolean;
      source?: Quote;
      edit?: Quote;
    }>(),
    [selected, select] = useState<number>();
  const heading = useRef<HTMLHeadingElement>(null);
  async function refresh() {
    set(await request("state"));
  }
  useEffect(() => {
    refresh().catch(() => report("No se pudo cargar la información."));
  }, []);
  useEffect(() => {
    heading.current?.focus();
  }, [page, editor, selected]);
  function nav(p: string) {
    go(p);
    open(undefined);
    select(undefined);
    filter("");
    report("");
  }
  function restore(empty: boolean) {
    if (
      busy ||
      !window.confirm(
        "Se borrarán los cambios de esta demo en este navegador. ¿Continuar?",
      )
    )
      return;
    try {
      resetDemo(empty);
      location.reload();
    } catch (error) {
      report(String(error));
    }
  }
  async function save(path: string, data: unknown) {
    if (!s || busy) return false;
    lock(true);
    report("");
    try {
      await request(path, s.revision, data);
      await refresh();
      report("Cambios guardados");
      return true;
    } catch (e) {
      report(String(e));
      return false;
    } finally {
      lock(false);
    }
  }
  if (!s)
    return (
      <main>
        {notice || "Cargando…"}
        {notice && (
          <button onClick={() => location.reload()}>Reintentar</button>
        )}
      </main>
    );
  const props = { s, save, report },
    q = s.quotes.find((x) => x.id === selected);
  const search = (
    <input
      aria-label="Buscar"
      placeholder="Buscar"
      value={query}
      onChange={(e) => filter(e.target.value)}
    />
  );
  const matches = (...values: unknown[]) =>
    values.join(" ").toLowerCase().includes(query.toLowerCase());
  const list = (rows: Quote[]) =>
    rows.length ? (
      [...rows].reverse().map((x) => (
        <button
          className="row"
          key={x.id}
          onClick={() => {
            nav("Cotizaciones");
            select(x.id);
          }}
        >
          <span>
            {x.customer.name}
            <small>
              #{x.id} · {x.status} · {x.date}
            </small>
          </span>
          <b>{cop(x.total)}　›</b>
        </button>
      ))
    ) : (
      <p>Sin cotizaciones para mostrar.</p>
    );
  const action = (v: string, label: string) => (
    <button onClick={() => save("quotes/" + q!.id + "/" + v, {})}>
      {label}
    </button>
  );
  return (
    <>
      <a className="skip-link" href="#main-content">
        Ir al contenido
      </a>
      <aside className="sidebar">
        <div className="brand">
          <img src="./metalflow.png" width="40" height="40" alt="" />
          <strong>MetalFlow</strong>
        </div>
        <nav aria-label="Navegación principal">
          {sections.map((p, index) => (
            <button
              key={p}
              aria-current={page === p ? "page" : undefined}
              onClick={() => nav(p)}
            >
              <span className="nav-icon" aria-hidden="true">
                {navIcons[index]}
              </span>
              {p}
            </button>
          ))}
        </nav>
      </aside>
      <main id="main-content">
        {demo && (
          <section
            className="demo-banner"
            aria-label="Control de la demostración"
          >
            <div>
              <b>Demo de portafolio · Datos ficticios</b>
              <small>
                Usa solo datos ficticios. Los cambios se guardan durante la
                sesión de esta pestaña.
              </small>
            </div>
            <div className="demo-actions">
              <button className="secondary" onClick={() => restore(false)}>
                Restaurar demo
              </button>
              <button className="secondary" onClick={() => restore(true)}>
                Empezar en blanco
              </button>
            </div>
          </section>
        )}
        <h1 ref={heading} tabIndex={-1}>
          {page}
        </h1>
        <div role="status">{busy ? "Guardando…" : notice}</div>
        <fieldset disabled={busy}>
          {editor ? (
            <Editor
              {...props}
              {...editor}
              close={() => {
                open(undefined);
                select(undefined);
              }}
            />
          ) : (
            <>
              {page === "Inicio" && (
                <Dashboard
                  state={s}
                  demo={demo}
                  navigate={nav}
                  startQuote={() => {
                    nav("Cotizaciones");
                    open({ note: false });
                  }}
                  showQuote={(id) => {
                    nav("Cotizaciones");
                    select(id);
                  }}
                />
              )}
              {page === "Productos" && <Catalog {...props} />}
              {page === "Clientes" && (
                <>
                  <h2>Registrar o actualizar por NIT</h2>
                  <Form
                    fields={{
                      name: "Empresa",
                      nit: "NIT",
                      address: "Dirección",
                      contact: "Persona de contacto",
                      phone: "Teléfono",
                      email: "Correo",
                    }}
                    title="Guardar cliente"
                    submit={(data) => save("customers", data)}
                  />
                  {search}
                  {s.customers
                    .filter((c) => matches(c.name, c.nit, c.phone))
                    .map((c) => (
                      <details key={c.nit}>
                        <summary>
                          {c.name} · {c.nit}
                        </summary>
                        <p>
                          {c.contact} · {c.phone} · {c.email} · {c.address}
                        </p>
                        {list(s.quotes.filter((q) => q.customer.nit === c.nit))}
                      </details>
                    ))}
                </>
              )}
              {page === "Cotizaciones" &&
                (q ? (
                  <>
                    <button
                      className="secondary"
                      onClick={() => select(undefined)}
                    >
                      ‹ Volver a solicitudes
                    </button>
                    <h2>{q.customer.name}</h2>
                    <p>
                      #{q.id} · {q.status} · Válida hasta {q.expiry}
                    </p>
                    <Lines sale={q} />
                    {q.total !== null && q.total > 100000 && (
                      <p>Supera $ 100.000 y requiere aprobación humana.</p>
                    )}
                    <footer>
                      {[
                        "Borrador",
                        "Precio externo",
                        "Incompleta",
                        "Pendiente",
                      ].includes(q.status) && (
                        <button
                          className="secondary"
                          onClick={() => open({ note: false, edit: q })}
                        >
                          Editar
                        </button>
                      )}
                      {q.status === "Pendiente" &&
                        s.settings.mode === "Simulación" && (
                          <>
                            <button
                              className="secondary"
                              onClick={async () => {
                                try {
                                  const { pdf, word } =
                                    await import("./documents");
                                  const logo = new Uint8Array(
                                    await (
                                      await fetch("./metalflow.png")
                                    ).arrayBuffer(),
                                  );
                                  const sample = { ...q, status: "Aprobada" };
                                  const files = await Promise.all([
                                    pdf(sample, logo),
                                    word(sample, logo),
                                  ]);
                                  if (files.every((f) => f.byteLength > 0))
                                    await save("quotes/" + q.id + "/simulate", {
                                      document: true,
                                    });
                                } catch (e) {
                                  report(String(e));
                                }
                              }}
                            >
                              Evaluar simulación
                            </button>
                            {q.simulation !== undefined && (
                              <span>
                                {q.simulation
                                  ? "Habría enviado"
                                  : "Revisión manual"}
                              </span>
                            )}
                          </>
                        )}
                      {q.status === "Pendiente" && (
                        <>
                          {action("reject", "Rechazar")}
                          {action("approve", "Aprobar cotización")}
                        </>
                      )}
                      {[
                        "Aprobada",
                        "Enviada",
                        "Aceptada",
                        "Rechazada por cliente",
                        "Vencida",
                      ].includes(q.status) &&
                        s.audit.some(
                          (a) => a.action === "quotes/" + q.id + "/approve",
                        ) && <Downloads sale={q} report={report} />}
                      {q.status === "Aprobada" &&
                        action("send", "Simular envío")}
                      {q.status === "Enviada" && (
                        <>
                          {action("accept", "Registrar aceptación")}
                          {action("decline", "Rechazada por cliente")}
                        </>
                      )}
                      {q.status === "Aceptada" && (
                        <button
                          onClick={() => {
                            nav("Remisiones");
                            open({ note: true, source: q });
                          }}
                        >
                          Crear remisión
                        </button>
                      )}
                    </footer>
                  </>
                ) : (
                  <>
                    <button onClick={() => open({ note: false })}>
                      Nueva cotización
                    </button>
                    {search}
                    {list(
                      s.quotes.filter((q) =>
                        matches(q.customer.name, q.status, q.id),
                      ),
                    )}
                  </>
                ))}
              {page === "Remisiones" && (
                <>
                  <button onClick={() => open({ note: true })}>
                    Nueva remisión
                  </button>
                  <p>Para despachar un pedido, abra su cotización aceptada.</p>
                  {search}
                  {[...s.notes]
                    .reverse()
                    .filter((n) =>
                      matches(n.customer.name, n.id, n.destination),
                    )
                    .map((n) => (
                      <details key={n.id}>
                        <summary>
                          #{n.id} · {n.customer.name} · {n.destination}
                        </summary>
                        <Lines sale={n} />
                        <Downloads sale={n} report={report} />
                      </details>
                    ))}
                </>
              )}
              {page === "Conversaciones" && (
                <>
                  <h2>Simulador local</h2>
                  <Form
                    fields={{ phone: "Teléfono", body: "Mensaje" }}
                    submit={(data) =>
                      save("simulate", { ...data, id: crypto.randomUUID() })
                    }
                    title="Registrar mensaje"
                  >
                    <label>
                      Origen
                      <select name="kind">
                        <option>Texto</option>
                        <option>Archivo</option>
                        <option>Gerencia</option>
                      </select>
                    </label>
                  </Form>
                  {s.chats.map((c) => (
                    <details key={c.phone}>
                      <summary>
                        {c.phone} · {c.paused ? "Pausada" : "Activa"}
                      </summary>
                      {c.messages.map((m) => (
                        <p key={m.id}>
                          {m.from} · {m.body}
                        </p>
                      ))}
                      {!c.paused &&
                        s.settings.enabled &&
                        c.messages.at(-1)?.from === "Texto" && (
                          <Form
                            fields={{ code: "Código identificado" }}
                            title="Simular consulta de precio"
                            submit={async ({ code }) => {
                              const p = s.products.find(
                                (p) => p.code === code.toUpperCase(),
                              );
                              return save("simulate/answer", {
                                phone: c.phone,
                                interpretation: {
                                  intent: "precio",
                                  discount: false,
                                  items: [
                                    {
                                      code,
                                      qty: null,
                                      specs: p?.specs || null,
                                      ambiguous: !p,
                                    },
                                  ],
                                },
                              });
                            }}
                          />
                        )}
                      <button
                        onClick={() =>
                          save("conversations/pause", {
                            phone: c.phone,
                            paused: !c.paused,
                          })
                        }
                      >
                        {c.paused ? "Reactivar" : "Pausar"}
                      </button>
                    </details>
                  ))}
                </>
              )}
              {page === "Configuración" && (
                <>
                  <Form
                    key={s.revision}
                    title="Guardar configuración"
                    defaults={s.settings}
                    fields={{
                      name: "Razón social",
                      nit: "NIT",
                      city: "Ciudad",
                      manager: "Gerente",
                      contact: "Contacto",
                      firstQuote: "Primer número de cotización",
                      firstNote: "Primer número de remisión",
                    }}
                    submit={(v) =>
                      save("settings", {
                        ...v,
                        enabled: v.enabled === "on",
                        firstQuote: Number(v.firstQuote),
                        firstNote: Number(v.firstNote),
                      })
                    }
                  >
                    <label>
                      Modo
                      <select name="mode" defaultValue={s.settings.mode}>
                        <option>Supervisado</option>
                        <option>Simulación</option>
                      </select>
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        name="enabled"
                        defaultChecked={s.settings.enabled}
                      />
                      Permitir respuestas simuladas
                    </label>
                  </Form>
                  <p>
                    Los envíos reales están bloqueados. Los consecutivos
                    iniciales se fijan al crear el primer registro de cada tipo.
                  </p>
                  <details>
                    <summary>Historial completo</summary>
                    {[...s.audit].reverse().map((a) => (
                      <p key={a.revision}>
                        {a.at} · {a.action} {a.detail}
                      </p>
                    ))}
                  </details>
                </>
              )}
            </>
          )}
        </fieldset>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
