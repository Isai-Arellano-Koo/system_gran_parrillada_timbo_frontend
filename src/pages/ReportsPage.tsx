import { useEffect, useMemo, useState } from "react";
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
import {
  CategoryChart,
  DailySalesChart,
  HourChart,
  IngredientCostChart,
  MarginChart,
  ModalityChart,
  ProfitChart,
  SoldChart,
  TablesChart,
  WaiterChart,
} from "../components/ReportChart";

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

function costShare(item: { sale_price: number; prep_cost: number }) {
  const sale = Number(item.sale_price);
  if (sale <= 0) return null;
  return (Number(item.prep_cost) / sale) * 100;
}

type MarginKind = "incompleto" | "perdida" | "alto" | "ok";

function marginKind(item: DishCostSummary): MarginKind {
  if (item.recipe_incomplete) return "incompleto";
  if (Number(item.margin) < 0) return "perdida";
  const share = costShare(item);
  if (share != null && share >= 45) return "alto";
  return "ok";
}

function marginBadge(kind: MarginKind) {
  if (kind === "incompleto") return { className: "badge badge-warn", label: "Receta incompleta" };
  if (kind === "perdida") return { className: "badge badge-danger", label: "Pérdida" };
  if (kind === "alto") return { className: "badge badge-warn", label: "Costo alto" };
  return { className: "badge badge-ok", label: "En rango" };
}

export function ReportsPage() {
  const { token } = useAuth();
  const [tab, setTab] = useState<"costos" | "estadisticas">("costos");
  const [dishes, setDishes] = useState<DishCostSummary[]>([]);
  const [query, setQuery] = useState("");
  const [marginFilter, setMarginFilter] = useState<"all" | MarginKind>("all");
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<DishCostDetail | null>(null);
  const [stats, setStats] = useState<ReportStats | null>(null);

  const loadCosts = async () => {
    if (!token) return;
    const data = await reportsApi.costs(token);
    setDishes(data.dishes);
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

  const summary = useMemo(() => {
    const priced = dishes.filter((item) => !item.recipe_incomplete && item.sale_price > 0);
    const percents = priced
      .map((item) => item.margin_percent)
      .filter((value): value is number => value != null);
    const avgMargin =
      percents.length > 0
        ? percents.reduce((sum, value) => sum + value, 0) / percents.length
        : null;
    return {
      avgMargin,
      loss: dishes.filter((item) => marginKind(item) === "perdida").length,
      high: dishes.filter((item) => marginKind(item) === "alto").length,
      incomplete: dishes.filter((item) => item.recipe_incomplete).length,
    };
  }, [dishes]);

  const visible = useMemo(
    () =>
      dishes.filter((item) => {
        if (marginFilter !== "all" && marginKind(item) !== marginFilter) return false;
        return matchesQuery(
          query,
          item.name,
          item.presentation,
          item.sale_price,
          item.prep_cost,
          item.margin,
          marginBadge(marginKind(item)).label
        );
      }),
    [dishes, query, marginFilter]
  );
  const paged = usePagedRows(visible, `${query}|${marginFilter}`);

  const openDetail = async (dishId: number) => {
    if (!token) return;
    setError("");
    try {
      const data = await reportsApi.costDetail(token, dishId);
      setDetail(data.dish);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo abrir el detalle");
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

      {tab === "costos" ? (
        <>
          <section className="ops-kpis ops-kpis-4">
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Margen promedio</span>
              </div>
              <strong>{percent(summary.avgMargin)}</strong>
              <p>ganancia sobre el costo</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>A pérdida</span>
              </div>
              <strong>{summary.loss}</strong>
              <p>costo mayor al precio</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Costo alto</span>
              </div>
              <strong>{summary.high}</strong>
              <p>insumos ≥ 45 % del precio</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Sin receta completa</span>
              </div>
              <strong>{summary.incomplete}</strong>
              <p>falta receta o precios</p>
            </article>
          </section>

          <section className="panel">
            <div className="list-head">
              <div>
                <h2>Costo de preparación</h2>
                <p>
                  {visible.length} {visible.length === 1 ? "plato" : "platos"} · precio de carta vigente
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
            <div className="filter-grid">
              <label>
                Estado del margen
                <select
                  value={marginFilter}
                  onChange={(e) =>
                    setMarginFilter(e.target.value as "all" | MarginKind)
                  }
                >
                  <option value="all">Todos</option>
                  <option value="ok">En rango</option>
                  <option value="alto">Costo alto</option>
                  <option value="perdida">A pérdida</option>
                  <option value="incompleto">Receta incompleta</option>
                </select>
              </label>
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
                    <th>Costo / precio</th>
                    <th>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {paged.rows.map((item) => {
                    const kind = marginKind(item);
                    const badge = marginBadge(kind);
                    return (
                    <tr key={item.dish_id}>
                      <td>
                        <strong>{dishLabel(item)}</strong>
                      </td>
                      <td>{money(item.prep_cost)}</td>
                      <td>{money(item.sale_price)}</td>
                      <td>{money(item.margin)}</td>
                      <td>{percent(item.margin_percent)}</td>
                      <td>{percent(costShare(item))}</td>
                      <td>
                        <span className={badge.className}>{badge.label}</span>
                      </td>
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
                    );
                  })}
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
          <section className="ops-kpis ops-kpis-4">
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
              <p>{stats?.totals.orders || 0} pedidos</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Ganancia estimada</span>
              </div>
              <strong>{money(stats?.totals.profit || 0)}</strong>
              <p>venta menos costo actual</p>
            </article>
            <article className="ops-kpi">
              <div className="ops-kpi-top">
                <span>Margen sobre costo</span>
              </div>
              <strong>{percent(stats?.totals.margin_percent || 0)}</strong>
              <p>ganancia / costo de receta</p>
            </article>
          </section>

          <section className="panel ops-panel">
            <h2>Ventas de los últimos 14 días</h2>
            <p className="hint">Monto cobrado por día, hora de Lima. El tooltip muestra platos y pedidos.</p>
            <DailySalesChart rows={stats?.by_day || []} />
          </section>

          <div className="reports-charts">
            <section className="panel ops-panel">
              <h2>Ganancia por plato</h2>
              <p className="hint">Azul ventas, gris costo, verde ganancia. Pasa el cursor para el detalle.</p>
              <ProfitChart rows={stats?.by_profit || []} />
            </section>
            <section className="panel ops-panel">
              <h2>Platos más vendidos</h2>
              <p className="hint">Cantidad cobrada. Cada plato tiene un color distinto.</p>
              <SoldChart rows={stats?.by_sold || []} />
            </section>
            <section className="panel ops-panel">
              <h2>Mesas más usadas</h2>
              <p className="hint">Pedidos de salón confirmados o cerrados. Cada mesa tiene su propio color.</p>
              <TablesChart rows={stats?.by_tables || []} />
            </section>
            <section className="panel ops-panel">
              <h2>Ventas por modalidad</h2>
              <p className="hint">Salón, delivery y para llevar según lo cobrado.</p>
              <ModalityChart rows={stats?.by_modality || []} />
            </section>
            <section className="panel ops-panel">
              <h2>Ventas por categoría</h2>
              <p className="hint">Qué familia de la carta genera más ingreso.</p>
              <CategoryChart rows={stats?.by_category || []} />
            </section>
            <section className="panel ops-panel">
              <h2>Ventas por mesero</h2>
              <p className="hint">Pedidos cobrados atendidos por cada mesero.</p>
              <WaiterChart rows={stats?.by_waiter || []} />
            </section>
            <section className="panel ops-panel reports-chart-wide">
              <h2>Ventas por hora</h2>
              <p className="hint">En qué horas del día se concentra la venta cobrada.</p>
              <HourChart rows={stats?.by_hour || []} />
            </section>
            <section className="panel ops-panel">
              <h2>Menor margen</h2>
              <p className="hint">Platos que dejan menos ganancia relativa al costo de receta.</p>
              <MarginChart rows={stats?.by_margin_low || []} tone="low" />
            </section>
            <section className="panel ops-panel">
              <h2>Mayor margen</h2>
              <p className="hint">Platos más rentables sobre el costo actual.</p>
              <MarginChart rows={stats?.by_margin_high || []} tone="high" />
            </section>
          </div>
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
            {(() => {
              const kind = marginKind(detail);
              const badge = marginBadge(kind);
              const top = [...detail.ingredients]
                .filter((line) => line.line_cost > 0)
                .sort((a, b) => b.line_cost - a.line_cost)[0];
              return (
                <>
                  <p>
                    <span className={badge.className}>{badge.label}</span>
                  </p>
                  <div className="filter-grid">
                    <div>
                      <div className="hint">Precio de carta</div>
                      <strong>{money(detail.sale_price)}</strong>
                    </div>
                    <div>
                      <div className="hint">Costo de preparación</div>
                      <strong>{money(detail.prep_cost)}</strong>
                    </div>
                    <div>
                      <div className="hint">Ganancia</div>
                      <strong>
                        {money(detail.margin)} ({percent(detail.margin_percent)})
                      </strong>
                    </div>
                    <div>
                      <div className="hint">Costo respecto al precio</div>
                      <strong>{percent(costShare(detail))}</strong>
                    </div>
                  </div>
                  {top ? (
                    <p className="hint">
                      El insumo que más pesa es {top.name} ({money(top.line_cost)}).
                    </p>
                  ) : null}
                  <IngredientCostChart rows={detail.ingredients} />
                </>
              );
            })()}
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
            <div className="form-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDetail(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
