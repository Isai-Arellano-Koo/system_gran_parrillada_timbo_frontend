import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveReload } from "../context/LiveContext";
import { catalogApi, inventoryApi } from "../api/services";
import { ApiError } from "../api/client";
import type { Ingredient, InventoryMovement, StockAlert } from "../types";
import { orderCodeLabel } from "../types";
import { matchesQuery } from "../helpers/search";
import { usePagedRows } from "../helpers/pagination";
import { TablePager } from "../components/TablePager";
import { PurchaseReceiptDialog } from "../components/PurchaseReceiptDialog";

const MOVE_TYPES = [
  { value: "", label: "Todos los tipos" },
  { value: "entrada", label: "Entrada" },
  { value: "salida_venta", label: "Salida por venta" },
  { value: "devolucion", label: "Devolución" },
  { value: "ajuste", label: "Ajuste" },
  { value: "merma", label: "Merma" },
] as const;

function typeLabel(type: string) {
  return MOVE_TYPES.find((item) => item.value === type)?.label || type;
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function toDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function movementOrderLabel(item: InventoryMovement) {
  if (
    item.type !== "salida_venta" &&
    item.type !== "devolucion" &&
    item.type !== "merma"
  ) {
    return "—";
  }
  if (item.order?.code) {
    const mesa = item.order.table?.number ?? item.order.table_id;
    return mesa
      ? `${orderCodeLabel(item.order)} · Mesa ${String(mesa).padStart(2, "0")}`
      : orderCodeLabel(item.order);
  }
  return item.order_id ? `Pedido #${item.order_id}` : "—";
}

export function InventoryPage() {
  const { token } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [alerts, setAlerts] = useState<StockAlert[]>([]);
  const [ingredientId, setIngredientId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [reason, setReason] = useState("Compra / ingreso");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [stockQuery, setStockQuery] = useState("");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "empty">("all");
  const [moveQuery, setMoveQuery] = useState("");
  const [moveType, setMoveType] = useState("");
  const [moveIngredientId, setMoveIngredientId] = useState("");
  const [moveUserId, setMoveUserId] = useState("");
  const [moveFrom, setMoveFrom] = useState("");
  const [moveTo, setMoveTo] = useState("");
  const [showEntry, setShowEntry] = useState(false);
  const [showPurchase, setShowPurchase] = useState(false);
  const [saving, setSaving] = useState(false);
  const [reviewingId, setReviewingId] = useState<number | null>(null);

  const load = async () => {
    if (!token) return;
    const [ings, movs, alrts] = await Promise.all([
      catalogApi.listIngredients(token),
      inventoryApi.listMovements(token),
      inventoryApi.listAlerts(token),
    ]);
    setIngredients(ings.filter((i) => i.is_active));
    setMovements(movs);
    setAlerts(alrts);
  };

  useEffect(() => {
    load().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Error al cargar")
    );
  }, [token]);

  useLiveReload(["inventory", "orders"], () => {
    load().catch(() => undefined);
  });

  const visibleStock = useMemo(() => {
    return ingredients.filter((item) => {
      const current = Number(item.stock_current);
      const minimum = Number(item.stock_minimum);
      if (stockFilter === "low" && current > minimum) return false;
      if (stockFilter === "empty" && current > 0) return false;
      return matchesQuery(
        stockQuery,
        item.name,
        item.unit,
        current,
        minimum,
        current <= minimum ? "alerta bajo mínimo" : "",
        current <= 0 ? "sin stock" : ""
      );
    });
  }, [ingredients, stockQuery, stockFilter]);

  const moveUsers = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of movements) {
      if (item.user?.id) map.set(item.user.id, item.user.name);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], "es"));
  }, [movements]);

  const visibleMoves = useMemo(() => {
    const from = moveFrom ? new Date(`${moveFrom}T00:00:00`) : null;
    const to = moveTo ? new Date(`${moveTo}T23:59:59.999`) : null;
    return movements.filter((item) => {
      if (moveType && item.type !== moveType) return false;
      if (moveIngredientId && String(item.ingredient_id) !== moveIngredientId) {
        return false;
      }
      if (moveUserId && String(item.user?.id || "") !== moveUserId) return false;
      const created = item.created_at ? new Date(item.created_at) : null;
      if (from && (!created || created < from)) return false;
      if (to && (!created || created > to)) return false;
      const when = created ? created.toLocaleString() : "";
      return matchesQuery(
        moveQuery,
        item.ingredient?.name,
        item.ingredient?.unit,
        item.ingredient_id,
        item.type,
        typeLabel(item.type),
        Number(item.quantity),
        item.reason,
        item.user?.name,
        movementOrderLabel(item),
        when
      );
    });
  }, [
    movements,
    moveQuery,
    moveType,
    moveIngredientId,
    moveUserId,
    moveFrom,
    moveTo,
  ]);

  const pendingMerma = useMemo(
    () =>
      movements.filter(
        (item) => item.type === "merma" && (!item.merma_review || item.merma_review === "pendiente")
      ),
    [movements]
  );
  const pagedMerma = usePagedRows(pendingMerma, `merma|${pendingMerma.length}`);
  const pagedStock = usePagedRows(visibleStock, `${stockQuery}|${stockFilter}`);
  const pagedMoves = usePagedRows(
    visibleMoves,
    `${moveQuery}|${moveType}|${moveIngredientId}|${moveUserId}|${moveFrom}|${moveTo}`
  );

  const closeEntry = () => {
    if (saving) return;
    setShowEntry(false);
  };

  const reviewMerma = async (
    item: InventoryMovement,
    action: "recuperar" | "descartar"
  ) => {
    if (!token) return;
    setError("");
    setOk("");
    setReviewingId(item.id);
    try {
      await inventoryApi.reviewMerma(token, item.id, action);
      setOk(
        action === "recuperar"
          ? "Ingrediente vuelto al stock"
          : "Merma confirmada, no vuelve al stock"
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo revisar la merma");
    } finally {
      setReviewingId(null);
    }
  };

  const selectedIngredient = ingredients.find(
    (ing) => String(ing.id) === ingredientId
  );

  const openEntry = () => {
    setError("");
    setOk("");
    setShowPurchase(false);
    setShowEntry(true);
  };

  const openPurchase = () => {
    setError("");
    setOk("");
    setShowEntry(false);
    setShowPurchase(true);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError("");
    setOk("");
    setSaving(true);
    try {
      await inventoryApi.createEntry(token, {
        ingredient_id: Number(ingredientId),
        quantity: Number(quantity),
        unit_price: unitPrice ? Number(unitPrice) : undefined,
        reason,
      });
      setQuantity("");
      setUnitPrice("");
      setOk("Entrada registrada y stock actualizado");
      setShowEntry(false);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Inventario</h1>
        </div>
        <div className="actions">
          <Link className="btn btn-ghost" to="/compras">
            Ver comprobantes
          </Link>
          <button type="button" className="btn btn-ghost" onClick={openEntry}>
            Registrar entrada
          </button>
          <button type="button" className="btn btn-primary" onClick={openPurchase}>
            Entrada con comprobante
          </button>
        </div>
      </div>

      {error && !showEntry && !showPurchase ? (
        <div className="alert alert-error">{error}</div>
      ) : null}
      {ok && !showEntry && !showPurchase ? (
        <div className="alert alert-ok">{ok}</div>
      ) : null}

      <section className="panel">
          <h2>Alertas de stock mínimo</h2>
          {alerts.length === 0 ? (
            <div className="empty">Sin alertas activas</div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ingrediente</th>
                    <th>Actual</th>
                    <th>Mínimo</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.map((a) => (
                    <tr key={a.ingredient_id}>
                      <td>{a.name}</td>
                      <td>
                        {a.stock_current} {a.unit}
                      </td>
                      <td>
                        {a.stock_minimum} {a.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>

      <section className="panel">
        <div className="list-head">
          <div>
            <h2>Merma por revisar</h2>
            <p>
              {pendingMerma.length}{" "}
              {pendingMerma.length === 1
                ? "insumo pendiente"
                : "insumos pendientes"}
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Ingrediente</th>
                <th>Cantidad</th>
                <th>Pedido</th>
                <th>Motivo</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pagedMerma.rows.map((item) => (
                <tr key={item.id}>
                  <td>
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString()
                      : "—"}
                  </td>
                  <td>{item.ingredient?.name || item.ingredient_id}</td>
                  <td>
                    {Number(item.quantity)} {item.ingredient?.unit || ""}
                  </td>
                  <td>{movementOrderLabel(item)}</td>
                  <td>{item.reason || "—"}</td>
                  <td>
                    <div className="actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={reviewingId === item.id}
                        onClick={() => void reviewMerma(item, "recuperar")}
                      >
                        Volver al stock
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        disabled={reviewingId === item.id}
                        onClick={() => void reviewMerma(item, "descartar")}
                      >
                        Confirmar merma
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!pendingMerma.length ? (
            <div className="empty">No hay merma pendiente de revisión</div>
          ) : null}
        </div>
        <TablePager
          total={pendingMerma.length}
          page={pagedMerma.current}
          onPage={pagedMerma.setPage}
        />
      </section>

      <section className="panel">
        <div className="list-head">
          <div>
            <h2>Stock actual</h2>
            <p>
              {visibleStock.length} {visibleStock.length === 1 ? "insumo" : "insumos"}
            </p>
          </div>
        </div>
        <div className="filter-grid">
          <label>
            Buscar
            <input
              value={stockQuery}
              onChange={(e) => setStockQuery(e.target.value)}
              placeholder="Insumo, unidad, cantidad…"
            />
          </label>
          <label>
            Estado
            <select
              value={stockFilter}
              onChange={(e) =>
                setStockFilter(e.target.value as "all" | "low" | "empty")
              }
            >
              <option value="all">Todo el stock</option>
              <option value="low">Bajo mínimo</option>
              <option value="empty">Sin stock</option>
            </select>
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ingrediente</th>
                <th>Unidad</th>
                <th>Actual</th>
                <th>Mínimo</th>
              </tr>
            </thead>
            <tbody>
              {pagedStock.rows.map((item) => {
                const low = Number(item.stock_current) <= Number(item.stock_minimum);
                return (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.unit}</td>
                    <td>
                      <span className={low ? "badge badge-warn" : undefined}>
                        {Number(item.stock_current)}
                      </span>
                    </td>
                    <td>{Number(item.stock_minimum)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!visibleStock.length ? (
            <div className="empty">Nada coincide con el filtro</div>
          ) : null}
        </div>
        <TablePager
          total={visibleStock.length}
          page={pagedStock.current}
          onPage={pagedStock.setPage}
        />
      </section>

      <section className="panel">
        <div className="list-head">
          <div>
            <h2>Movimientos</h2>
            <p>
              {visibleMoves.length}{" "}
              {visibleMoves.length === 1 ? "movimiento" : "movimientos"}
            </p>
          </div>
        </div>
        <div className="filter-grid">
          <label>
            Buscar
            <input
              value={moveQuery}
              onChange={(e) => setMoveQuery(e.target.value)}
              placeholder="Insumo, tipo, motivo, usuario, pedido…"
            />
          </label>
          <label>
            Ingrediente
            <select
              value={moveIngredientId}
              onChange={(e) => setMoveIngredientId(e.target.value)}
            >
              <option value="">Todos los ingredientes</option>
              {ingredients.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tipo
            <select
              value={moveType}
              onChange={(e) => setMoveType(e.target.value)}
            >
              {MOVE_TYPES.map((item) => (
                <option key={item.value || "all"} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Usuario
            <select
              value={moveUserId}
              onChange={(e) => setMoveUserId(e.target.value)}
            >
              <option value="">Todos los usuarios</option>
              {moveUsers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="filter-dates">
            <label>
              Desde
              <input
                type="date"
                value={moveFrom}
                onChange={(e) => setMoveFrom(e.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={moveTo}
                onChange={(e) => setMoveTo(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                const today = toDateInput(startOfToday());
                setMoveFrom(today);
                setMoveTo(today);
              }}
            >
              Hoy
            </button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Ingrediente</th>
                <th>Tipo</th>
                <th>Cantidad</th>
                <th>Precio unit.</th>
                <th>Pedido / compra</th>
                <th>Descripción</th>
                <th>Usuario</th>
              </tr>
            </thead>
            <tbody>
              {pagedMoves.rows.map((m) => (
                <tr key={m.id}>
                  <td>
                    {m.created_at
                      ? new Date(m.created_at).toLocaleString()
                      : "—"}
                  </td>
                  <td>{m.ingredient?.name || m.ingredient_id}</td>
                  <td>
                    <span className="badge badge-edit">{typeLabel(m.type)}</span>
                  </td>
                  <td>
                    {Number(m.quantity)} {m.ingredient?.unit || ""}
                  </td>
                  <td>
                    {m.type === "entrada" && m.unit_price != null
                      ? `S/ ${Number(m.unit_price).toFixed(2)} / ${
                          m.ingredient?.price_unit === "lt"
                            ? "L"
                            : m.ingredient?.price_unit === "unidad"
                              ? "u."
                              : "kg"
                        }`
                      : "—"}
                  </td>
                  <td>
                    {m.purchase_receipt
                      ? `${m.purchase_receipt.type} ${m.purchase_receipt.document_number}`
                      : movementOrderLabel(m)}
                  </td>
                  <td>{m.reason || "—"}</td>
                  <td>{m.user?.name || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleMoves.length ? (
            <div className="empty">
              {movements.length
                ? "Nada coincide con la búsqueda o los filtros"
                : "Sin movimientos aún"}
            </div>
          ) : null}
        </div>
        <TablePager
          total={visibleMoves.length}
          page={pagedMoves.current}
          onPage={pagedMoves.setPage}
        />
      </section>

      {showEntry ? (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={closeEntry}
        >
          <div
            className="dialog panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-entry-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="inventory-entry-title">Registrar entrada</h2>
            <p className="hint">Ingreso simple de un solo ingrediente, sin comprobante.</p>
            {error ? <div className="alert alert-error">{error}</div> : null}
            <form className="form-grid" onSubmit={onSubmit}>
              <label>
                Ingrediente
                <select
                  value={ingredientId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setIngredientId(id);
                    const selected = ingredients.find((ing) => String(ing.id) === id);
                    if (selected && !unitPrice) {
                      setUnitPrice(String(Number(selected.estimated_price || 0) || ""));
                    }
                  }}
                  required
                >
                  <option value="">Seleccionar...</option>
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} — stock {Number(ing.stock_current)} {ing.unit}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Cantidad
                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </label>
              <label>
                Precio unitario
                <input
                  type="number"
                  min="0"
                  step="0.0001"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder={
                    selectedIngredient
                      ? `S/ por ${
                          selectedIngredient.price_unit === "lt"
                            ? "L"
                            : selectedIngredient.price_unit === "unidad"
                              ? "unidad"
                              : "kg"
                        }`
                      : "S/ por kg, L o unidad"
                  }
                />
              </label>
              <label>
                Motivo
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </label>
              <div className="form-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={closeEntry}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving ? "Guardando..." : "Registrar entrada"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {showPurchase && token ? (
        <PurchaseReceiptDialog
          token={token}
          ingredients={ingredients}
          onClose={() => setShowPurchase(false)}
          onSaved={async () => {
            setShowPurchase(false);
            setOk(
              "Compra registrada. El stock y los costos unitarios se actualizaron."
            );
            await load();
          }}
        />
      ) : null}
    </div>
  );
}
