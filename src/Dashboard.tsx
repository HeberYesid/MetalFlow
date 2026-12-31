import type { Quote, State } from "./domain";
import { cop } from "./ui";

type DashboardProps = {
  state: State;
  demo: boolean;
  navigate: (page: string) => void;
  startQuote: () => void;
  showQuote: (id: number) => void;
};

const dateFormat = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
});
const monthFormat = new Intl.DateTimeFormat("es-CO", {
  month: "short",
  timeZone: "UTC",
});
const dayLabel = (date: string) =>
  dateFormat.format(new Date(date.slice(0, 10) + "T12:00:00"));

export function Dashboard({
  state,
  demo,
  navigate,
  startQuote,
  showQuote,
}: DashboardProps) {
  const { quotes, notes, customers } = state;
  const pending = quotes.filter((quote) => quote.status === "Pendiente");
  const issued = quotes.filter(
    (quote) => quote.total !== null && quote.status !== "Borrador",
  );
  const total = issued.reduce((sum, quote) => sum + (quote.total ?? 0), 0);
  const latest = [...quotes].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
  );
  const monthly = new Map<string, { amount: number; count: number }>();
  const productTotals = new Map<string, number>();
  for (const quote of issued) {
    const month = quote.date.slice(0, 7);
    const entry = monthly.get(month) ?? { amount: 0, count: 0 };
    monthly.set(month, {
      amount: entry.amount + (quote.total ?? 0),
      count: entry.count + 1,
    });
    for (const line of quote.lines) {
      productTotals.set(
        line.code,
        (productTotals.get(line.code) ?? 0) + line.qty,
      );
    }
  }
  const latestMonth = [...monthly.keys()].sort().at(-1);
  const chartMonths = latestMonth
    ? Array.from({ length: 6 }, (_, index) => {
        const date = new Date(latestMonth + "-01T00:00:00Z");
        date.setUTCMonth(date.getUTCMonth() + index - 5);
        const key = date.toISOString().slice(0, 7);
        return {
          key,
          name: monthFormat.format(date),
          amount: monthly.get(key)?.amount ?? 0,
        };
      })
    : [];
  const maxAmount = Math.max(1, ...chartMonths.map((month) => month.amount));
  const productNames = new Map(
    state.products.map((product) => [product.code, product.name]),
  );
  const top = [...productTotals].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const approved = latest.find((quote) =>
    state.audit.some(
      (event) => event.action === "quotes/" + quote.id + "/approve",
    ),
  );
  const accepted = latest.find((quote) => quote.status === "Aceptada");
  const openExample = (quote: Quote | undefined, fallback: string) => {
    if (quote) showQuote(quote.id);
    else navigate(fallback);
  };
  const steps = [
    {
      title: "Registra un cliente",
      detail: "Guarda su NIT y datos de contacto.",
      action: () => navigate("Clientes"),
    },
    {
      title: "Agrega productos",
      detail: "Elige referencias y cantidades.",
      action: startQuote,
    },
    {
      title: "Aprueba la cotización",
      detail: "Revisa precios y confirma el total.",
      action: () => openExample(pending[0], "Cotizaciones"),
    },
    {
      title: "Descarga PDF o Word",
      detail: "Abre una cotización aprobada.",
      action: () => openExample(approved, "Cotizaciones"),
    },
    {
      title: "Registra una entrega parcial",
      detail: "Crea una remisión con las cantidades entregadas.",
      action: () => openExample(accepted, "Remisiones"),
    },
  ];
  const metrics = [
    {
      label: "Valor cotizado",
      value: cop(total),
      detail: issued.length + " cotizaciones con total",
      icon: "$",
    },
    {
      label: "Cotizaciones",
      value: quotes.length,
      detail: pending.length + " pendientes de aprobación",
      icon: "▤",
    },
    {
      label: "Clientes",
      value: customers.length,
      detail: "Empresas registradas",
      icon: "◎",
    },
    {
      label: "Remisiones",
      value: notes.length,
      detail: "Entregas registradas",
      icon: "↗",
    },
  ];
  return (
    <>
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div>
          <h2 id="dashboard-title">Panel de operaciones</h2>
          <p>Consulta tus cotizaciones, clientes y entregas.</p>
        </div>
        <button className="hero-action" onClick={startQuote}>
          <span aria-hidden="true">＋</span> Nueva cotización
        </button>
      </section>
      <div className="metric-grid">
        {metrics.map((metric) => (
          <section className="dashboard-card metric-card" key={metric.label}>
            <div className="metric-heading">
              <h2>{metric.label}</h2>
              <span className="metric-icon" aria-hidden="true">
                {metric.icon}
              </span>
            </div>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </section>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="dashboard-card">
          <h2>Evolución mensual</h2>
          <p>Valor cotizado · 6 meses</p>
          {chartMonths.length ? (
            <ul
              className="chart"
              aria-label="Valor en pesos colombianos por mes"
            >
              {chartMonths.map((month) => (
                <li key={month.key}>
                  <span className="chart-value">
                    {month.amount
                      ? new Intl.NumberFormat("es-CO", {
                          notation: "compact",
                          maximumFractionDigits: 1,
                        }).format(month.amount)
                      : "0"}
                  </span>
                  <div className="chart-track" title={cop(month.amount)}>
                    <div
                      className="chart-bar"
                      style={{
                        height: (month.amount / maxAmount) * 100 + "%",
                      }}
                    />
                  </div>
                  <span className="chart-month">{month.name}</span>
                  <span className="visually-hidden">
                    {" "}
                    {month.key} · {cop(month.amount)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-panel">
              Las cotizaciones con total aparecerán aquí.
            </p>
          )}
        </section>
        <section className="dashboard-card">
          <h2>Productos más cotizados</h2>
          <p>Referencias por unidades cotizadas.</p>
          {top.length ? (
            <ul className="dashboard-list">
              {top.map(([code, units]) => (
                <li key={code}>
                  <div>
                    <b>{productNames.get(code) ?? code}</b>
                    {productNames.has(code) && <small>{code}</small>}
                  </div>
                  <small>{units.toLocaleString("es-CO")} uds.</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-panel">
              Agrega productos a una cotización para ver el ranking.
            </p>
          )}
        </section>
        <section className="dashboard-card">
          <h2>Actividad reciente</h2>
          {latest.length ? (
            <ul className="dashboard-list">
              {latest.slice(0, 4).map((quote) => (
                <li key={quote.id}>
                  <button
                    className="activity-link"
                    onClick={() => showQuote(quote.id)}
                  >
                    <b>{quote.customer.name}</b>
                    <small>
                      #{quote.id} · {quote.status} · {dayLabel(quote.date)}
                    </small>
                  </button>
                  <strong className="activity-amount">
                    {cop(quote.total)}
                  </strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-panel">
              Las cotizaciones recientes aparecerán aquí.
            </p>
          )}
        </section>
        {demo && (
          <section className="dashboard-card">
            <h2>Recorrido guiado</h2>
            <ol className="workflow">
              {steps.map((step) => (
                <li key={step.title}>
                  <button onClick={step.action}>
                    <b>{step.title}</b>
                    <small>{step.detail}</small>
                    <span aria-hidden="true">↗</span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}
