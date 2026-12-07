import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLiveReload } from "../context/LiveContext";
import { catalogApi, purchasesApi } from "../api/services";
import { ApiError } from "../api/client";
import type { Ingredient, PurchaseReceipt } from "../types";
import { matchesQuery } from "../helpers/search";
import { usePagedRows } from "../helpers/pagination";
import { TablePager } from "../components/TablePager";

type Line = {
  key: string;
  ingredient_id: string;
  quantity: string;
  unit_price: string;
};

function money(value: number | string | null | undefined) {
  if (value == null || Number.isNaN(Number(value))) return "—";
  return `S/ ${Number(value).toFixed(2)}`;
}

function todayInput() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

function priceUnitLabel(unit?: string) {
  if (unit === "lt") return "L";
  if (unit === "unidad") return "u.";
  return "kg";
}

function comparableQty(quantity: number, unit: string, priceUnit: string) {
  if (unit === "g" && priceUnit === "kg") return quantity / 1000;
  if (unit === "ml" && priceUnit === "lt") return quantity / 1000;
  if (unit === priceUnit) return quantity;
  if (unit === "kg" && priceUnit === "kg") return quantity;
  if (unit === "lt" && priceUnit === "lt") return quantity;
  if (unit === "unidad" && priceUnit === "unidad") return quantity;
  return null;
}

function receiptTypeLabel(type: string) {
  return type === "factura" ? "Factura" : "Boleta";
}

function emptyLine(): Line {
  return {
    key: `${Date.now()}-${Math.random()}`,
    ingredient_id: "",
    quantity: "",
    unit_price: "",
  };
}

function readImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("La fotografía no puede superar 5 MB"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo leer la fotografía"));
    reader.readAsDataURL(file);
  });
}

export function PurchasesPage() {
  const { token } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [receipts, setReceipts] = useState<PurchaseReceipt[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<"factura" | "boleta">("boleta");
  const [supplier, setSupplier] = useState("");
  const [ruc, setRuc] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [issuedAt, setIssuedAt] = useState(todayInput);
  const [image, setImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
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

  const lineAmounts = lines.map((line) => {
    const ingredient = ingredients.find(
      (item) => String(item.id) === line.ingredient_id
    );
    const qty = Number(line.quantity);
    const price = Number(line.unit_price);
    if (!ingredient || !(qty > 0) || !(price > 0)) return 0;
    const comparable = comparableQty(
      qty,
      ingredient.unit,
      ingredient.price_unit || "kg"
    );
    if (comparable == null) return 0;
    return comparable * price;
  });
  const formTotal = lineAmounts.reduce((sum, value) => sum + value, 0);

  const resetForm = () => {
    setType("boleta");
    setSupplier("");
    setRuc("");
    setDocumentNumber("");
    setIssuedAt(todayInput());
    setImage(null);
    setImageName("");
    setLines([emptyLine()]);
    setShowForm(false);
  };

  const onPickImage = async (file?: File) => {
    if (!file) {
      setImage(null);
      setImageName("");
      return;
    }
    try {
      setImage(await readImage(file));
      setImageName(file.name);
      setError("");
    } catch (err) {
      setImage(null);
      setImageName("");
      setError(err instanceof Error ? err.message : "No se pudo adjuntar la foto");
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token) return;
    setError("");
    setOk("");
    const items = lines
      .filter((line) => line.ingredient_id)
      .map((line) => ({
        ingredient_id: Number(line.ingredient_id),
        quantity: Number(line.quantity),
        unit_price: Number(line.unit_price),
      }));
    setSaving(true);
    try {
      await purchasesApi.create(token, {
        type,
        supplier_name: supplier.trim(),
        ruc: ruc.trim() || undefined,
        document_number: documentNumber.trim(),
        issued_at: issuedAt,
        image: image || null,
        items,
      });
      setOk("Comprobante registrado. El stock y los costos unitarios se actualizaron.");
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar");
    } finally {
      setSaving(false);
    }
  };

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
            Registrar comprobante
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
                  <td>{item.document_number}</td>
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
                : "Aún no hay comprobantes"}
            </div>
          ) : null}
        </div>
        <TablePager
          total={visible.length}
          page={paged.current}
          onPage={paged.setPage}
        />
      </section>

      {showForm ? (
        <div
          className="dialog-backdrop"
          role="presentation"
          onClick={() => {
            if (!saving) resetForm();
          }}
        >
          <div
            className="dialog panel dialog-wide"
            role="dialog"
            aria-modal="true"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Registrar comprobante</h2>
            {error ? <div className="alert alert-error">{error}</div> : null}
            <form className="form-grid" onSubmit={onSubmit}>
              <label>
                Tipo
                <select
                  value={type}
                  onChange={(e) =>
                    setType(e.target.value === "factura" ? "factura" : "boleta")
                  }
                >
                  <option value="boleta">Boleta</option>
                  <option value="factura">Factura</option>
                </select>
              </label>
              <label>
                Fecha de emisión
                <input
                  type="date"
                  value={issuedAt}
                  onChange={(e) => setIssuedAt(e.target.value)}
                  required
                />
              </label>
              <label>
                Proveedor
                <input
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  required
                />
              </label>
              <label>
                RUC {type === "factura" ? "" : "(opcional)"}
                <input
                  value={ruc}
                  onChange={(e) => setRuc(e.target.value.replace(/\D/g, "").slice(0, 11))}
                  inputMode="numeric"
                  required={type === "factura"}
                />
              </label>
              <label>
                Número o serie
                <input
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  required
                />
              </label>
              <label>
                Fotografía (opcional)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={(e) => void onPickImage(e.target.files?.[0])}
                />
              </label>
              {imageName ? <p className="hint">{imageName}</p> : null}

              <div style={{ gridColumn: "1 / -1" }}>
                <div className="list-head">
                  <h2>Ingredientes</h2>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setLines((current) => [...current, emptyLine()])}
                  >
                    Agregar ingrediente
                  </button>
                </div>
                {lines.map((line, index) => {
                  const ingredient = ingredients.find(
                    (item) => String(item.id) === line.ingredient_id
                  );
                  return (
                    <div className="filter-grid" key={line.key}>
                      <label>
                        Ingrediente
                        <select
                          value={line.ingredient_id}
                          onChange={(e) => {
                            const id = e.target.value;
                            const selected = ingredients.find(
                              (item) => String(item.id) === id
                            );
                            setLines((current) =>
                              current.map((item) =>
                                item.key === line.key
                                  ? {
                                      ...item,
                                      ingredient_id: id,
                                      unit_price: selected
                                        ? String(Number(selected.estimated_price || 0) || "")
                                        : item.unit_price,
                                    }
                                  : item
                              )
                            );
                          }}
                          required
                        >
                          <option value="">Seleccionar...</option>
                          {ingredients.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name} ({item.unit})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Cantidad {ingredient ? `(${ingredient.unit})` : ""}
                        <input
                          type="number"
                          min="0.001"
                          step="0.001"
                          value={line.quantity}
                          onChange={(e) =>
                            setLines((current) =>
                              current.map((item) =>
                                item.key === line.key
                                  ? { ...item, quantity: e.target.value }
                                  : item
                              )
                            )
                          }
                          required
                        />
                      </label>
                      <label>
                        Precio unit.{" "}
                        {ingredient
                          ? `(S/ / ${priceUnitLabel(ingredient.price_unit)})`
                          : ""}
                        <input
                          type="number"
                          min="0.0001"
                          step="0.0001"
                          value={line.unit_price}
                          onChange={(e) =>
                            setLines((current) =>
                              current.map((item) =>
                                item.key === line.key
                                  ? { ...item, unit_price: e.target.value }
                                  : item
                              )
                            )
                          }
                          required
                        />
                      </label>
                      <label>
                        Importe
                        <input value={money(lineAmounts[index])} readOnly />
                      </label>
                      {lines.length > 1 ? (
                        <button
                          type="button"
                          className="btn btn-ghost"
                          onClick={() =>
                            setLines((current) =>
                              current.filter((item) => item.key !== line.key)
                            )
                          }
                        >
                          Quitar
                        </button>
                      ) : null}
                    </div>
                  );
                })}
                <p>
                  <strong>Total: {money(formTotal)}</strong>
                </p>
              </div>

              <div className="form-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={resetForm}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving ? "Guardando..." : "Confirmar compra"}
                </button>
              </div>
            </form>
          </div>
        </div>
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
              {receiptTypeLabel(detail.type)} {detail.document_number}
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
