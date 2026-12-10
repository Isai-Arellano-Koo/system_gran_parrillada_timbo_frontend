import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveReload } from "../context/LiveContext";
import { catalogApi, inventoryApi, purchasesApi } from "../api/services";
import { ApiError } from "../api/client";
import type {
  Ingredient,
  InventoryMovement,
  PurchaseReceipt,
  StockAlert,
} from "../types";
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

type InventoryTab = "alertas" | "merma" | "stock" | "movimientos";

function typeLabel(type: string) {
  return MOVE_TYPES.find((item) => item.value === type)?.label || type;
}

function typeBadgeClass(type: string) {
  if (type === "entrada" || type === "devolucion") return "badge badge-ok";
  if (type === "merma") return "badge badge-danger";
  if (type === "ajuste") return "badge badge-warn";
  return "badge badge-out";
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

function money(value: number | string | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return `S/ ${Number(value).toFixed(2)}`;
}

function priceUnitLabel(unit?: string | null) {
  if (unit === "lt") return "L";
  if (unit === "unidad") return "u.";
  return "kg";
}

function receiptTypeLabel(type: string) {
  return type === "factura" ? "Factura" : type === "boleta" ? "Boleta" : type;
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

function movementPurchaseLabel(item: InventoryMovement) {
  const receipt = item.purchase_receipt;
  if (!receipt) return null;
  const number = receipt.document_number?.trim();
  return number
    ? `${receiptTypeLabel(receipt.type)} ${number}`
    : `${receiptTypeLabel(receipt.type)} · ${receipt.supplier_name}`;
}

export function InventoryPage() {
  const { token } = useAuth();
  const [tab, setTab] = useState<InventoryTab>("stock");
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
  const [moveDetail, setMoveDetail] = useState<InventoryMovement | null>(null);
  const [receiptDetail, setReceiptDetail] = useState<PurchaseReceipt | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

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

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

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
        movementPurchaseLabel(item),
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
        (item) =>
          item.type === "merma" &&
          (!item.merma_review || item.merma_review === "pendiente")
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

  const closeMoveDetail = () => {
    setMoveDetail(null);
    setReceiptDetail(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    setDetailLoading(false);
  };

  const openMoveDetail = async (item: InventoryMovement) => {
    if (!token) return;
    setError("");
    setMoveDetail(item);
    setReceiptDetail(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);

    const receiptId = item.purchase_receipt?.id || item.purchase_receipt_id;
    if (!receiptId) return;

    setDetailLoading(true);
    try {
      const receipt = await purchasesApi.get(token, receiptId);
      setReceiptDetail(receipt);
      if (receipt.has_image || item.purchase_receipt?.has_image) {
        const blob = await purchasesApi.image(token, receiptId);
        setPhotoUrl(URL.createObjectURL(blob));
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "No se pudo cargar el comprobante del movimiento"
      );
    } finally {
      setDetailLoading(false);
    }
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

      <div className="page-tabs" role="tablist" aria-label="Secciones de inventario">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "stock"}
          className={`page-tab${tab === "stock" ? " active" : ""}`}
          onClick={() => setTab("stock")}
        >
          Stock
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "movimientos"}
          className={`page-tab${tab === "movimientos" ? " active" : ""}`}
          onClick={() => setTab("movimientos")}
        >
          Movimientos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "alertas"}
          className={`page-tab${tab === "alertas" ? " active" : ""}`}
          onClick={() => setTab("alertas")}
        >
          Alertas{alerts.length ? ` (${alerts.length})` : ""}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "merma"}
          className={`page-tab${tab === "merma" ? " active" : ""}`}
          onClick={() => setTab("merma")}
        >
          Merma{pendingMerma.length ? ` (${pendingMerma.length})` : ""}
        </button>
      </div>

      {error && !showEntry && !showPurchase && !moveDetail ? (
        <div className="alert alert-error">{error}</div>
      ) : null}
      {ok && !showEntry && !showPurchase ? (
        <div className="alert alert-ok">{ok}</div>
      ) : null}

      {tab === "alertas" ? (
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
      ) : null}

      {tab === "merma" ? (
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
      ) : null}

      {tab === "stock" ? (
        <section className="panel">
          <div className="list-head">
            <div>
              <h2>Stock actual</h2>
              <p>
                {visibleStock.length}{" "}
                {visibleStock.length === 1 ? "insumo" : "insumos"}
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
                  const low =
                    Number(item.stock_current) <= Number(item.stock_minimum);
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
      ) : null}

      {tab === "movimientos" ? (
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
                  <tr
                    key={m.id}
                    className="click-row"
                    tabIndex={0}
                    onClick={() => void openMoveDetail(m)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        void openMoveDetail(m);
                      }
                    }}
                  >
                    <td>
                      {m.created_at
                        ? new Date(m.created_at).toLocaleString()
                        : "—"}
                    </td>
                    <td>{m.ingredient?.name || m.ingredient_id}</td>
                    <td>
                      <span className={typeBadgeClass(m.type)}>{typeLabel(m.type)}</span>
                      {m.purchase_receipt?.has_image ? (
                        <span className="hint"> · foto</span>
                      ) : null}
                    </td>
                    <td>
                      {Number(m.quantity)} {m.ingredient?.unit || ""}
                    </td>
                    <td>
                      {m.type === "entrada" && m.unit_price != null
                        ? `S/ ${Number(m.unit_price).toFixed(2)} / ${priceUnitLabel(
                            m.ingredient?.price_unit
                          )}`
                        : "—"}
                    </td>
                    <td>
                      {movementPurchaseLabel(m) || movementOrderLabel(m)}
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
      ) : null}

      {moveDetail ? (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={closeMoveDetail}
        >
          <div
            className="dialog panel dialog-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-move-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="inventory-move-title">Detalle del movimiento</h2>
            {error ? <div className="alert alert-error">{error}</div> : null}
            <div className="ops-kpis ops-kpis-4" style={{ marginBottom: "1rem" }}>
              <article className="ops-kpi">
                <div className="ops-kpi-top">
                  <span>Tipo</span>
                </div>
                <strong style={{ fontSize: "1.15rem" }}>
                  <span className={typeBadgeClass(moveDetail.type)}>
                    {typeLabel(moveDetail.type)}
                  </span>
                </strong>
              </article>
              <article className="ops-kpi">
                <div className="ops-kpi-top">
                  <span>Cantidad</span>
                </div>
                <strong style={{ fontSize: "1.15rem" }}>
                  {Number(moveDetail.quantity)} {moveDetail.ingredient?.unit || ""}
                </strong>
              </article>
              <article className="ops-kpi">
                <div className="ops-kpi-top">
                  <span>Precio unit.</span>
                </div>
                <strong style={{ fontSize: "1.15rem" }}>
                  {moveDetail.type === "entrada" && moveDetail.unit_price != null
                    ? `${money(moveDetail.unit_price)} / ${priceUnitLabel(
                        moveDetail.ingredient?.price_unit
                      )}`
                    : "—"}
                </strong>
              </article>
              <article className="ops-kpi">
                <div className="ops-kpi-top">
                  <span>Usuario</span>
                </div>
                <strong style={{ fontSize: "1.15rem" }}>
                  {moveDetail.user?.name || "—"}
                </strong>
              </article>
            </div>

            <p>
              <strong>Ingrediente:</strong>{" "}
              {moveDetail.ingredient?.name || moveDetail.ingredient_id}
            </p>
            <p>
              <strong>Fecha:</strong>{" "}
              {moveDetail.created_at
                ? new Date(moveDetail.created_at).toLocaleString()
                : "—"}
            </p>
            <p>
              <strong>Descripción:</strong> {moveDetail.reason || "—"}
            </p>
            {movementOrderLabel(moveDetail) !== "—" ? (
              <p>
                <strong>Pedido:</strong> {movementOrderLabel(moveDetail)}
              </p>
            ) : null}
            {moveDetail.merma_review ? (
              <p>
                <strong>Revisión de merma:</strong> {moveDetail.merma_review}
              </p>
            ) : null}

            {moveDetail.purchase_receipt || receiptDetail ? (
              <section className="purchase-section" style={{ marginTop: "1rem" }}>
                <h3>Comprobante de compra</h3>
                {detailLoading ? (
                  <p className="hint">Cargando comprobante…</p>
                ) : (
                  <>
                    <p className="hint">
                      {receiptTypeLabel(
                        receiptDetail?.type ||
                          moveDetail.purchase_receipt?.type ||
                          ""
                      )}
                      {(
                        receiptDetail?.document_number ||
                        moveDetail.purchase_receipt?.document_number
                      )
                        ? ` ${
                            receiptDetail?.document_number ||
                            moveDetail.purchase_receipt?.document_number
                          }`
                        : ""}
                      {" · "}
                      {receiptDetail?.supplier_name ||
                        moveDetail.purchase_receipt?.supplier_name}
                      {(receiptDetail?.ruc || moveDetail.purchase_receipt?.ruc)
                        ? ` · RUC ${
                            receiptDetail?.ruc ||
                            moveDetail.purchase_receipt?.ruc
                          }`
                        : ""}
                      {(receiptDetail?.issued_at ||
                        moveDetail.purchase_receipt?.issued_at)
                        ? ` · ${
                            receiptDetail?.issued_at ||
                            moveDetail.purchase_receipt?.issued_at
                          }`
                        : ""}
                      {(receiptDetail?.total ??
                        moveDetail.purchase_receipt?.total) != null
                        ? ` · Total ${money(
                            receiptDetail?.total ??
                              moveDetail.purchase_receipt?.total
                          )}`
                        : ""}
                    </p>
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt="Fotografía del comprobante"
                        style={{
                          width: "100%",
                          maxHeight: 320,
                          objectFit: "contain",
                          borderRadius: 12,
                          marginTop: 8,
                          background: "var(--bg)",
                        }}
                      />
                    ) : (
                      <p className="hint">Sin fotografía</p>
                    )}
                    {receiptDetail?.items?.length ? (
                      <div className="table-wrap" style={{ marginTop: 12 }}>
                        <table>
                          <thead>
                            <tr>
                              <th>Ingrediente</th>
                              <th>Cantidad</th>
                              <th>P. unitario</th>
                              <th>Importe</th>
                            </tr>
                          </thead>
                          <tbody>
                            {receiptDetail.items.map((item) => (
                              <tr key={item.id}>
                                <td>
                                  {item.ingredient?.name || item.ingredient_id}
                                </td>
                                <td>
                                  {Number(item.quantity)} {item.unit}
                                </td>
                                <td>
                                  {money(item.unit_price)} /{" "}
                                  {priceUnitLabel(item.price_unit)}
                                </td>
                                <td>{money(item.line_total)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </>
                )}
              </section>
            ) : null}

            <div className="form-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={closeMoveDetail}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
            {error ? <div className="alert alert-error">{error}</div> : null}
            <form className="form-grid" onSubmit={onSubmit}>
              <label>
                Ingrediente
                <select
                  value={ingredientId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setIngredientId(id);
                    const selected = ingredients.find(
                      (ing) => String(ing.id) === id
                    );
                    if (selected && !unitPrice) {
                      setUnitPrice(
                        String(Number(selected.estimated_price || 0) || "")
                      );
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
                      ? `S/ por ${priceUnitLabel(selectedIngredient.price_unit)}`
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
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={saving}
                >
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
            setTab("movimientos");
            await load();
          }}
        />
      ) : null}
    </div>
  );
}
