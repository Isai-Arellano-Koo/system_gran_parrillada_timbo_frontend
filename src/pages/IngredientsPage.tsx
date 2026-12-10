import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../context/AuthContext";
import { useLiveReload } from "../context/LiveContext";
import { catalogApi } from "../api/services";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client";
import type { Ingredient } from "../types";
import { matchesQuery } from "../helpers/search";
import { usePagedRows } from "../helpers/pagination";
import { TablePager } from "../components/TablePager";

const UNITS = ["kg", "g", "lt", "ml", "unidad"] as const;
const PRICE_UNITS = ["kg", "lt", "unidad"] as const;
type Unit = (typeof UNITS)[number];
type PriceUnit = (typeof PRICE_UNITS)[number];

function defaultPriceUnit(unit: Unit): PriceUnit {
  if (unit === "lt" || unit === "ml") return "lt";
  if (unit === "unidad") return "unidad";
  return "kg";
}

function priceUnitLabel(unit: string) {
  if (unit === "lt") return "L";
  if (unit === "unidad") return "u.";
  return "kg";
}

export function IngredientsPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<Ingredient[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [unit, setUnit] = useState<Unit>("kg");
  const [estimatedPrice, setEstimatedPrice] = useState("0");
  const [priceUnit, setPriceUnit] = useState<PriceUnit>("kg");
  const [stockMinimum, setStockMinimum] = useState("0");
  const [active, setActive] = useState(true);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = async () => {
    if (!token) return;
    setItems(await catalogApi.listIngredients(token));
  };

  useEffect(() => {
    load().catch((err) =>
      setError(err instanceof ApiError ? err.message : "Error al cargar")
    );
  }, [token]);

  useLiveReload(["catalog", "inventory"], () => {
    load().catch(() => undefined);
  });

  const resetForm = (open = false) => {
    setEditingId(null);
    setName("");
    setUnit("kg");
    setEstimatedPrice("0");
    setPriceUnit("kg");
    setStockMinimum("0");
    setActive(true);
    setShowForm(open);
  };

  const openCreate = () => {
    setError("");
    setOk("");
    resetForm(true);
  };

  const startEdit = (item: Ingredient) => {
    setError("");
    setOk("");
    setShowForm(true);
    setEditingId(item.id);
    setName(item.name);
    setUnit(item.unit);
    setEstimatedPrice(String(Number(item.estimated_price || 0)));
    setPriceUnit(item.price_unit || defaultPriceUnit(item.unit));
    setStockMinimum(String(Number(item.stock_minimum)));
    setActive(item.is_active);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setError("");
    setOk("");

    setSaving(true);
    try {
      if (editingId) {
        await catalogApi.updateIngredient(token, editingId, {
          name: name.trim(),
          unit,
          estimated_price: Number(estimatedPrice) || 0,
          price_unit: priceUnit,
          stock_minimum: Number(stockMinimum) || 0,
          is_active: active,
        });
        setOk("Ingrediente actualizado");
      } else {
        const created = await catalogApi.createIngredient(token, {
          name: name.trim(),
          unit,
          estimated_price: Number(estimatedPrice) || 0,
          price_unit: priceUnit,
          stock_minimum: Number(stockMinimum) || 0,
        });
        if (!active) {
          await catalogApi.updateIngredient(token, created.id, { is_active: false });
        }
        setOk("Ingrediente registrado. El stock se carga en Inventario.");
      }
      await load();
      resetForm();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const visible = useMemo(
    () =>
      items.filter((item) =>
        matchesQuery(
          query,
          item.name,
          item.unit,
          item.price_unit,
          item.estimated_price,
          item.is_active ? "activo" : "inactivo",
          Number(item.stock_current),
          Number(item.stock_minimum),
          Number(item.stock_current) <= Number(item.stock_minimum) ? "alerta bajo mínimo" : ""
        )
      ),
    [items, query]
  );
  const paged = usePagedRows(visible, query);

  const toggleActive = async (item: Ingredient) => {
    if (!token) return;
    setError("");
    setOk("");
    try {
      await catalogApi.updateIngredient(token, item.id, {
        is_active: !item.is_active,
      });
      if (editingId === item.id) setActive(!item.is_active);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "No se pudo actualizar");
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Ingredientes</h1>
        </div>
        <div className="actions">
          <Link className="btn btn-ghost" to="/compras">
            Registrar compra
          </Link>
          <Link className="btn btn-ghost" to="/inventory">
            Ir a inventario
          </Link>
        </div>
      </div>

      {error && !showForm ? <div className="alert alert-error">{error}</div> : null}
      {ok && !showForm ? <div className="alert alert-ok">{ok}</div> : null}

      <section className="panel">
          <div className="list-head">
            <div>
              <h2>Listado</h2>
              <p>
                {visible.length} {visible.length === 1 ? "ingrediente" : "ingredientes"}
              </p>
            </div>
            <div className="list-head-tools">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, unidad, stock…"
                aria-label="Buscar ingrediente"
              />
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                Agregar ingrediente
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Unidad</th>
                  <th>Precio est.</th>
                  <th>Stock</th>
                  <th>Mín.</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((item) => {
                  const low =
                    item.is_active &&
                    Number(item.stock_current) <= Number(item.stock_minimum);
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        {!item.is_active ? (
                          <div className="hint">Inactivo</div>
                        ) : null}
                      </td>
                      <td>{item.unit}</td>
                      <td>
                        S/ {Number(item.estimated_price || 0).toFixed(2)} /{" "}
                        {priceUnitLabel(item.price_unit || defaultPriceUnit(item.unit))}
                      </td>
                      <td>
                        <span className={low ? "badge badge-warn" : undefined}>
                          {Number(item.stock_current)}
                        </span>
                      </td>
                      <td>{Number(item.stock_minimum)}</td>
                      <td>
                        <div className="actions">
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => startEdit(item)}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost"
                            onClick={() => toggleActive(item)}
                          >
                            {item.is_active ? "Desactivar" : "Activar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!visible.length ? (
              <div className="empty">
                {items.length ? "Nada coincide con la búsqueda" : "Aún no hay ingredientes"}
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
            className="dialog panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ingredient-form-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="ingredient-form-title">
              {editingId ? "Editar ingrediente" : "Agregar ingrediente"}
            </h2>
            {error ? <div className="alert alert-error">{error}</div> : null}
            <form className="form-grid" onSubmit={onSubmit}>
              <label>
                Nombre
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
              <label>
                Unidad
                <select
                  value={unit}
                  onChange={(e) => {
                    const next = e.target.value as Unit;
                    setUnit(next);
                    if (!editingId) setPriceUnit(defaultPriceUnit(next));
                  }}
                >
                  {UNITS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Precio estimado
                <input
                  type="number"
                  min="0"
                  step="0.0001"
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                />
              </label>
              <label>
                Unidad comparable
                <select
                  value={priceUnit}
                  onChange={(e) => setPriceUnit(e.target.value as PriceUnit)}
                >
                  {PRICE_UNITS.map((option) => (
                    <option key={option} value={option}>
                      {option === "lt" ? "Litro" : option === "unidad" ? "Unidad" : "Kilogramo"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Stock mínimo
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={stockMinimum}
                  onChange={(e) => setStockMinimum(e.target.value)}
                />
              </label>
              <label className={`switch${active ? " on" : ""}`}>
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                />
                <span className="switch-ui" />
                <span className="switch-label">
                  {active ? "Activo" : "Inactivo"}
                </span>
              </label>
              <div className="form-footer">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => resetForm()}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button className="btn btn-primary" type="submit" disabled={saving}>
                  {saving
                    ? "Guardando..."
                    : editingId
                      ? "Guardar cambios"
                      : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
