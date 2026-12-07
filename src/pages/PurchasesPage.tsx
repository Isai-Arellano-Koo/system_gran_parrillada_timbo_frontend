import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveReload } from "../context/LiveContext";
import { catalogApi, purchasesApi } from "../api/services";
import { ApiError } from "../api/client";
import type { Ingredient, PurchaseReceipt } from "../types";
import { matchesQuery } from "../helpers/search";
import { usePagedRows } from "../helpers/pagination";
import { TablePager } from "../components/TablePager";
import { PurchaseReceiptDialog } from "../components/PurchaseReceiptDialog";

function money(value: number | string | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return `S/ ${Number(value).toFixed(2)}`;
}

function priceUnitLabel(unit?: string) {
  if (unit === "lt") return "L";
  if (unit === "unidad") return "u.";
  return "kg";
}

function receiptTypeLabel(type: string) {
  return type === "factura" ? "Factura" : "Boleta";
}

export function PurchasesPage() {
  const { token } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [receipts, setReceipts] = useState<PurchaseReceipt[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [detail, setDetail] = useState<PurchaseReceipt | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  const load = async () => {
    if (!token) return;
    const [ings, list] = await Promise.all([
      catalogApi.listIngredients(token),
      purchasesApi.list(token),
    ]);
    setIngredients(ings.filter((item) => item.is_active));
    setReceipts(list);
  };

  useEffect(() => {
    load().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Error al cargar")
    );
  }, [token]);

  useLiveReload(["inventory", "catalog"], () => {
    load().catch(() => undefined);
  });

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const visible = useMemo(
    () =>
      receipts.filter((item) =>
        matchesQuery(
          query,
          receiptTypeLabel(item.type),
          item.supplier_name,
          item.ruc,
          item.document_number,
          item.issued_at,
          item.user?.name
        )
      ),
    [receipts, query]
  );
  const paged = usePagedRows(visible, query);

  const openDetail = async (id: number) => {
    if (!token) return;
    setError("");
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    try {
      const data = await purchasesApi.get(token, id);
      setDetail(data);
      if (data.has_image) {
        const blob = await purchasesApi.image(token, id);
        setPhotoUrl(URL.createObjectURL(blob));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo abrir el comprobante");
    }
  };

  const closeDetail = () => {
    setDetail(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Compras</h1>
        </div>
        <div className="actions">
          <Link className="btn btn-ghost" to="/inventory">
            Inventario
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setError("");
              setOk("");
              setShowForm(true);
            }}
          >
            Entrada con comprobante
          </button>
        </div>
      </div>

      {error && !showForm && !detail ? (
        <div className="alert alert-error">{error}</div>
      ) : null}
      {ok && !showForm ? <div className="alert alert-ok">{ok}</div> : null}

      <section className="panel">
        <div className="list-head">
          <div>
            <h2>Comprobantes</h2>
            <p>
              {visible.length} {visible.length === 1 ? "registro" : "registros"}
            </p>
          </div>
          <div className="list-head-tools">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por proveedor, RUC, número…"
              aria-label="Buscar comprobante"
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Tipo</th>
                <th>Proveedor</th>
                <th>N.º</th>
                <th>Total</th>
                <th>Foto</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((item) => (
                <tr key={item.id}>
                  <td>{item.issued_at}</td>
                  <td>{receiptTypeLabel(item.type)}</td>
                  <td>
                    <strong>{item.supplier_name}</strong>
                    {item.ruc ? <div className="hint">RUC {item.ruc}</div> : null}
                  </td>
                  <td>{item.document_number || "—"}</td>
                  <td>{money(item.total)}</td>
                  <td>{item.has_image ? "Sí" : "No"}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void openDetail(item.id)}
                    >
                      Ver
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length ? (
            <div className="empty">
              {receipts.length
                ? "Nada coincide con la búsqueda"
                : "Aún no hay comprobantes. Regístralos desde Inventario."}
            </div>
          ) : null}
        </div>
        <TablePager
          total={visible.length}
          page={paged.current}
          onPage={paged.setPage}
        />
      </section>

      {showForm && token ? (
        <PurchaseReceiptDialog
          token={token}
          ingredients={ingredients}
          onClose={() => setShowForm(false)}
          onSaved={async () => {
            setShowForm(false);
            setOk("Comprobante registrado. El stock y los costos unitarios se actualizaron.");
            await load();
          }}
        />
      ) : null}

      {detail ? (
        <div className="dialog-backdrop" role="presentation" onClick={closeDetail}>
          <div
            className="dialog panel dialog-wide"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>
              {receiptTypeLabel(detail.type)}
              {detail.document_number ? ` ${detail.document_number}` : ""}
            </h2>
            <p className="hint">
              {detail.supplier_name}
              {detail.ruc ? ` · RUC ${detail.ruc}` : ""} · {detail.issued_at} · Total{" "}
              {money(detail.total)}
            </p>
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Comprobante"
                style={{
                  width: "100%",
                  maxHeight: 280,
                  objectFit: "contain",
                  borderRadius: 12,
                  marginBottom: 12,
                }}
              />
            ) : (
              <p className="hint">Sin fotografía adjunta.</p>
            )}
            <div className="table-wrap">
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
                  {(detail.items || []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.ingredient?.name || item.ingredient_id}</td>
                      <td>
                        {Number(item.quantity)} {item.unit}
                      </td>
                      <td>
                        {money(item.unit_price)} / {priceUnitLabel(item.price_unit)}
                      </td>
                      <td>{money(item.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="form-footer">
              <button type="button" className="btn btn-ghost" onClick={closeDetail}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
