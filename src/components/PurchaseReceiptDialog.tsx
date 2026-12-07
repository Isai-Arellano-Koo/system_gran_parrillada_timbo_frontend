import { useRef, useState, type FormEvent } from "react";
import { purchasesApi } from "../api/services";
import { ApiError } from "../api/client";
import type { Ingredient } from "../types";

type Line = {
  key: string;
  ingredient_id: string;
  quantity: string;
  unit_price: string;
};

type Props = {
  token: string;
  ingredients: Ingredient[];
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

function money(value: number) {
  return `S/ ${value.toFixed(2)}`;
}

function todayInput() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Lima" });
}

function priceUnitLabel(unit?: string) {
  if (unit === "lt") return "Lt";
  if (unit === "unidad") return "u.";
  return "Kg";
}

function comparableQty(quantity: number, unit: string, priceUnit: string) {
  if (unit === "g" && priceUnit === "kg") return quantity / 1000;
  if (unit === "ml" && priceUnit === "lt") return quantity / 1000;
  if (unit === priceUnit) return quantity;
  return null;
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

export function PurchaseReceiptDialog({
  token,
  ingredients,
  onClose,
  onSaved,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<"factura" | "boleta">("factura");
  const [supplier, setSupplier] = useState("");
  const [ruc, setRuc] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [issuedAt, setIssuedAt] = useState(todayInput);
  const [image, setImage] = useState<string | null>(null);
  const [imageName, setImageName] = useState("");
  const [imageSize, setImageSize] = useState("");
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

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
  const filledLines = lines.filter((line) => line.ingredient_id).length;

  const onPickImage = async (file?: File) => {
    if (!file) {
      setImage(null);
      setImageName("");
      setImageSize("");
      return;
    }
    try {
      setImage(await readImage(file));
      setImageName(file.name);
      setImageSize(`${(file.size / (1024 * 1024)).toFixed(1)} MB`);
      setError("");
    } catch (err) {
      setImage(null);
      setImageName("");
      setImageSize("");
      setError(err instanceof Error ? err.message : "No se pudo adjuntar la foto");
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const items = lines
      .filter((line) => line.ingredient_id)
      .map((line) => ({
        ingredient_id: Number(line.ingredient_id),
        quantity: Number(line.quantity),
        unit_price: Number(line.unit_price),
      }));
    if (!items.length) {
      setError("Agrega al menos un ingrediente");
      return;
    }
    setSaving(true);
    try {
      await purchasesApi.create(token, {
        type,
        supplier_name: supplier.trim(),
        ruc: ruc.trim() || undefined,
        document_number: documentNumber.trim() || undefined,
        issued_at: issuedAt,
        image: image || null,
        items,
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo registrar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="dialog panel dialog-wide purchase-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="purchase-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="purchase-dialog-head">
          <h2 id="purchase-dialog-title">Registrar compra</h2>
          <p className="hint">
            Completa el comprobante y los ingredientes adquiridos
          </p>
        </div>

        {error ? <div className="alert alert-error">{error}</div> : null}

        <form className="purchase-form" onSubmit={onSubmit}>
          <section className="purchase-section">
            <h3>Datos del comprobante</h3>
            <div className="purchase-fields">
              <div className="purchase-field">
                <span className="purchase-label">Tipo de documento</span>
                <div className="purchase-type-toggle" role="group" aria-label="Tipo">
                  <button
                    type="button"
                    className={type === "factura" ? "is-active" : ""}
                    onClick={() => setType("factura")}
                  >
                    Factura
                  </button>
                  <button
                    type="button"
                    className={type === "boleta" ? "is-active" : ""}
                    onClick={() => setType("boleta")}
                  >
                    Boleta
                  </button>
                </div>
              </div>

              <label className="purchase-field">
                <span className="purchase-label">Proveedor</span>
                <input
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="Nombre del proveedor"
                  required
                />
              </label>

              <label className="purchase-field">
                <span className="purchase-label">RUC (opcional)</span>
                <input
                  value={ruc}
                  onChange={(e) =>
                    setRuc(e.target.value.replace(/\D/g, "").slice(0, 11))
                  }
                  inputMode="numeric"
                  placeholder="11 dígitos si lo tienes"
                />
                <span className="hint">
                  Opcional también en factura: basta con la foto del comprobante
                </span>
              </label>

              <label className="purchase-field">
                <span className="purchase-label">Número o serie (opcional)</span>
                <input
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="Ej. F001-001248"
                />
              </label>

              <label className="purchase-field">
                <span className="purchase-label">Fecha de emisión</span>
                <input
                  type="date"
                  value={issuedAt}
                  onChange={(e) => setIssuedAt(e.target.value)}
                  required
                />
              </label>
            </div>
          </section>

          <section className="purchase-section">
            <h3>Fotografía del comprobante</h3>
            <div className="purchase-photo-grid">
              <div className="purchase-photo-drop">
                <p>Adjunta una imagen o toma una fotografía</p>
                <div className="actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => fileRef.current?.click()}
                  >
                    Adjuntar imagen
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => cameraRef.current?.click()}
                  >
                    Tomar fotografía
                  </button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  hidden
                  onChange={(e) => void onPickImage(e.target.files?.[0])}
                />
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  hidden
                  onChange={(e) => void onPickImage(e.target.files?.[0])}
                />
              </div>
              {image ? (
                <div className="purchase-photo-preview">
                  <img src={image} alt="Vista previa del comprobante" />
                  <div>
                    <strong>{imageName || "comprobante.jpg"}</strong>
                    {imageSize ? <p className="hint">{imageSize}</p> : null}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void onPickImage(undefined)}
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="purchase-photo-empty hint">
                  La foto es opcional, pero ayuda si no anotas serie o RUC
                </div>
              )}
            </div>
          </section>

          <section className="purchase-section">
            <div className="list-head">
              <h3>Ingredientes adquiridos</h3>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setLines((current) => [...current, emptyLine()])}
              >
                + Agregar ingrediente
              </button>
            </div>
            <div className="table-wrap">
              <table className="purchase-items-table">
                <thead>
                  <tr>
                    <th>Ingrediente</th>
                    <th>Cantidad</th>
                    <th>Unidad</th>
                    <th>Precio unitario</th>
                    <th>Importe</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, index) => {
                    const ingredient = ingredients.find(
                      (item) => String(item.id) === line.ingredient_id
                    );
                    return (
                      <tr key={line.key}>
                        <td>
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
                                          ? String(
                                              Number(selected.estimated_price || 0) ||
                                                ""
                                            )
                                          : item.unit_price,
                                      }
                                    : item
                                )
                              );
                            }}
                            required
                          >
                            <option value="">Seleccionar…</option>
                            {ingredients.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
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
                        </td>
                        <td>{ingredient?.unit || "—"}</td>
                        <td>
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
                            placeholder={
                              ingredient
                                ? `S/ / ${priceUnitLabel(ingredient.price_unit)}`
                                : "S/"
                            }
                            required
                          />
                        </td>
                        <td>{money(lineAmounts[index] || 0)}</td>
                        <td>
                          {lines.length > 1 ? (
                            <button
                              type="button"
                              className="btn btn-ghost"
                              onClick={() =>
                                setLines((current) =>
                                  current.filter((item) => item.key !== line.key)
                                )
                              }
                              aria-label="Quitar ingrediente"
                            >
                              Quitar
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="purchase-footer">
            <div>
              <strong>Total de la compra {money(formTotal)}</strong>
              <p className="hint">
                {filledLines}{" "}
                {filledLines === 1 ? "ingrediente" : "ingredientes"}
              </p>
            </div>
            <div className="actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onClose}
                disabled={saving}
              >
                Cancelar
              </button>
              <button className="btn btn-primary" type="submit" disabled={saving}>
                {saving ? "Guardando..." : "Confirmar compra"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
