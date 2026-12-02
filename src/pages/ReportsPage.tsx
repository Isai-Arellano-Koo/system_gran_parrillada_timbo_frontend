import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useLiveReload } from "../context/LiveContext";
import { reportsApi } from "../api/services";
import { ApiError } from "../api/client";
import type {
  DishCostDetail,
  DishCostSummary,
  ReportStats,
} from "../types";
import { dishLabel } from "../types";
import { matchesQuery } from "../helpers/search";
import { usePagedRows } from "../helpers/pagination";
import { TablePager } from "../components/TablePager";

function money(value: number | string | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return `S/ ${Number(value).toFixed(2)}`;
}

function percent(value: number | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return `${Number(value).toFixed(1)} %`;
}

function sourceLabel(source: string) {
  if (source === "compras") return "Compras";
  if (source === "estimado") return "Estimado";
  return "Sin precio";
}

function priceUnitLabel(unit: string) {
  if (unit === "lt") return "L";
  if (unit === "unidad") return "u.";
  return "kg";
}

function BarChart({
  items,
  valueKey,
  labelKey,
  formatValue,
}: {
  items: Array<Record<string, string | number>>;
  valueKey: string;
  labelKey: string;
  formatValue: (value: number) => string;
}) {
  const max = Math.max(0, ...items.map((item) => Number(item[valueKey]) || 0));
  if (!items.length) {
    return <div className="empty">Aún no hay datos para graficar</div>;
  }
  return (
    <div className="chart-bars" role="img" aria-label="Gráfico de barras">
      {items.map((item, index) => {
        const value = Number(item[valueKey]) || 0;
        const width = max > 0 ? Math.max(4, (value / max) * 100) : 0;
        return (
          <div className="chart-row" key={`${item[labelKey]}-${index}`}>
            <span className="chart-label" title={String(item[labelKey])}>
              {item[labelKey]}
            </span>
            <div className="chart-track">
              <div className="chart-fill" style={{ width: `${width}%` }} />
            </div>
            <span className="chart-value">{formatValue(value)}</span>
          </div>
        );
      })}
    </div>
  );
}

export function ReportsPage() {
  const { token } = useAuth();
  const [tab, setTab] = useState<"costos" | "estadisticas">("costos");
  const [dishes, setDishes] = useState<DishCostSummary[]>([]);
  const [defaultMarkup, setDefaultMarkup] = useState("100");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [savingMarkup, setSavingMarkup] = useState(false);
  const [detail, setDetail] = useState<DishCostDetail | null>(null);
  const [detailMarkup, setDetailMarkup] = useState("");
  const [savingDetail, setSavingDetail] = useState(false);
  const [stats, setStats] = useState<ReportStats | null>(null);

  const loadCosts = async () => {
    if (!token) return;
    const data = await reportsApi.costs(token);
    setDishes(data.dishes);
    setDefaultMarkup(String(data.default_markup_percent));
  };

  const loadStats = async () => {
    if (!token) return;
    setStats(await reportsApi.stats(token));
  };

  const load = async () => {
    if (!token) return;
    await Promise.all([loadCosts(), loadStats()]);
  };

  useEffect(() => {
    load().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Error al cargar")
    );
  }, [token]);

  useLiveReload(["catalog", "inventory", "orders"], () => {
    load().catch(() => undefined);
  });

  const visible = useMemo(
    () =>
      dishes.filter((item) =>
        matchesQuery(
          query,
          item.name,
          item.presentation,
          item.sale_price,
          item.prep_cost,
          item.suggested_price
        )
      ),
    [dishes, query]
  );
  const paged = usePagedRows(visible, query);

  const saveDefaultMarkup = async (event: FormEvent) => {
    event.preventDefault();
    if (!token) return;
    setError("");
    setOk("");
    setSavingMarkup(true);
    try {
      const data = await reportsApi.setDefaultMarkup(token, Number(defaultMarkup));
      setDishes(data.dishes);
      setDefaultMarkup(String(data.default_markup_percent));
      setOk("Porcentaje de incremento actualizado. El precio de venta vigente no cambia.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar");
    } finally {
      setSavingMarkup(false);
    }
  };

  const openDetail = async (dishId: number) => {
    if (!token) return;
    setError("");
    try {
      const data = await reportsApi.costDetail(token, dishId);
      setDetail(data.dish);
      setDetailMarkup(String(data.dish.markup_percent));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo abrir el detalle");
    }
  };

  const saveDishMarkup = async (event: FormEvent) => {
    event.preventDefault();
    if (!token || !detail) return;
    setError("");
    setOk("");
    setSavingDetail(true);
    try {
      const data = await reportsApi.setDishMarkup(
        token,
        detail.dish_id,
        Number(detailMarkup)
      );
      setDetail(data.dish);
      setDetailMarkup(String(data.dish.markup_percent));
      await loadCosts();
      setOk("Precio sugerido actualizado. El precio de venta vigente no cambia.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar");
    } finally {
      setSavingDetail(false);
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Reportes</h1>
        </div>
      </div>

      <div className="page-tabs" role="tablist">
        <button
          type="button"
          className={`page-tab${tab === "costos" ? " active" : ""}`}
          onClick={() => setTab("costos")}
        >
          Costos de platos
        </button>
        <button
          type="button"
          className={`page-tab${tab === "estadisticas" ? " active" : ""}`}
          onClick={() => setTab("estadisticas")}
        >
          Estadísticas
        </button>
      </div>

      {error && !detail ? <div className="alert alert-error">{error}</div> : null}
      {ok && !detail ? <div className="alert alert-ok">{ok}</div> : null}

      {tab === "costos" ? (
        <>
          <section className="panel">
            <form className="filter-grid" onSubmit={saveDefaultMarkup}>
              <label>
                Incremento sobre el costo (%)
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={defaultMarkup}
                  onChange={(e) => setDefaultMarkup(e.target.value)}
                />
              </label>
              <div>
                <button className="btn btn-primary" type="submit" disabled={savingMarkup}>
                  {savingMarkup ? "Guardando..." : "Aplicar a platos sin porcentaje propio"}
                </button>
              </div>
            </form>
            <p className="hint">
              El sugerido es costo × (1 + incremento). No modifica el precio de venta ni las recetas.
            </p>
          </section>

          <section className="panel">
            <div className="list-head">
              <div>
                <h2>Costo de preparación</h2>
                <p>
                  {visible.length} {visible.length === 1 ? "plato" : "platos"}
                </p>
              </div>
              <div className="list-head-tools">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar plato…"
                  aria-label="Buscar plato"
                />
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Plato</th>
                    <th>Costo</th>
                    <th>Precio vigente</th>
                    <th>Ganancia</th>
                    <th>% sobre costo</th>
                    <th>Sugerido</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((item) => (
                    <tr key={item.dish_id}>
                      <td>
                        <strong>{dishLabel(item)}</strong>
                        {item.recipe_incomplete ? (
                          <div className="hint">Receta incompleta o sin precios</div>
                        ) : null}
                      </td>
                      <td>{money(item.prep_cost)}</td>
                      <td>{money(item.sale_price)}</td>
                      <td>{money(item.margin)}</td>
                      <td>{percent(item.margin_percent)}</td>
                      <td>{money(item.suggested_price)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() => void openDetail(item.dish_id)}
                        >
                          Ver detalle
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length ? (
                <div className="empty">Nada coincide con la búsqueda</div>
              ) : null}
            </div>
            <TablePager
              total={visible.length}
              page={paged.current}
              onPage={paged.setPage}
            />
          </section>
        </>
      ) : (
        <>
          <section className="ops-kpis">
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Ventas</span>
              </div>
              <strong>{money(stats?.totals.sales || 0)}</strong>
              <p>{stats?.totals.quantity || 0} platos cobrados</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Costo estimado</span>
              </div>
              <strong>{money(stats?.totals.prep_cost || 0)}</strong>
              <p>según recetas vigentes</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Ganancia estimada</span>
              </div>
              <strong>{money(stats?.totals.profit || 0)}</strong>
              <p>venta menos costo actual</p>
            </article>
          </section>

          <div className="ops-split">
            <section className="panel ops-panel">
              <h2>Ganancia por plato</h2>
              <BarChart
                items={(stats?.by_profit || []) as Array<Record<string, string | number>>}
                valueKey="profit"
                labelKey="name"
                formatValue={money}
              />
            </section>
            <section className="panel ops-panel">
              <h2>Platos más vendidos</h2>
              <BarChart
                items={(stats?.by_sold || []) as Array<Record<string, string | number>>}
                valueKey="quantity"
                labelKey="name"
                formatValue={(value) => String(value)}
              />
            </section>
          </div>

          <section className="panel">
            <h2>Mesas más usadas</h2>
            <BarChart
              items={(stats?.by_tables || []) as Array<Record<string, string | number>>}
              valueKey="orders"
              labelKey="label"
              formatValue={(value) => `${value} pedidos`}
            />
          </section>
        </>
      )}

      {detail ? (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={() => setDetail(null)}
        >
          <div
            className="dialog panel dialog-wide"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>{dishLabel(detail)}</h2>
            {error ? <div className="alert alert-error">{error}</div> : null}
            <p className="hint">
              Precio vigente {money(detail.sale_price)} · Costo {money(detail.prep_cost)} · Ganancia{" "}
              {money(detail.margin)} ({percent(detail.margin_percent)})
            </p>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ingrediente</th>
                    <th>Cantidad</th>
                    <th>Costo unitario</th>
                    <th>Costo</th>
                    <th>Origen</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.ingredients.map((line) => (
                    <tr key={line.ingredient_id}>
                      <td>
                        {line.name}
                        {line.warning ? <div className="hint">{line.warning}</div> : null}
                      </td>
                      <td>
                        {line.quantity} {line.unit}
                        {line.quantity_comparable != null ? (
                          <div className="hint">
                            {line.quantity_comparable} {priceUnitLabel(line.price_unit)}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        {money(line.unit_cost)} / {priceUnitLabel(line.price_unit)}
                      </td>
                      <td>{money(line.line_cost)}</td>
                      <td>{sourceLabel(line.source)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!detail.ingredients.length ? (
                <div className="empty">Este plato no tiene receta</div>
              ) : null}
            </div>
            <form className="form-grid" onSubmit={saveDishMarkup}>
              <label>
                Incremento de este plato (%)
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={detailMarkup}
                  onChange={(e) => setDetailMarkup(e.target.value)}
                />
              </label>
              <label>
                Precio sugerido
                <input value={money(detail.suggested_price)} readOnly />
              </label>
              <div className="form-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setDetail(null)}
                >
                  Cerrar
                </button>
                <button className="btn btn-primary" type="submit" disabled={savingDetail}>
                  {savingDetail ? "Guardando..." : "Actualizar sugerido"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
