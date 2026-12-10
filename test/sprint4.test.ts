import { describe, expect, it } from "vitest";
import { ROLE_OPTIONS } from "../src/constants/roles";

// Validaciones de negocio del Frontend para Sprint 4 (HU17 Compras y HU23 Costeo)
function computePurchaseTotal(items: { quantity: number; unit_price: number }[]) {
  return Math.round(items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0) * 100) / 100;
}

function computeDishProfit(price: number, cost: number) {
  const profit = Math.round((price - cost) * 100) / 100;
  const marginPct = price > 0 ? Math.round((profit / price) * 10000) / 100 : 0;
  return { profit, marginPct };
}

describe("Sprint 4 - Frontend HU17 y HU23", () => {
  it("S4-FE-01: calcula correctamente el total de un comprobante de compra con múltiples ítems", () => {
    const total = computePurchaseTotal([
      { quantity: 2, unit_price: 40.5 },
      { quantity: 10, unit_price: 5.2 },
    ]);
    expect(total).toBe(133);
  });

  it("S4-FE-02: calcula ganancia estimada y porcentaje de margen para un plato", () => {
    const { profit, marginPct } = computeDishProfit(48, 15);
    expect(profit).toBe(33);
    expect(marginPct).toBe(68.75);
  });

  it("S4-FE-03: mantiene los 4 roles oficiales del sistema sin roles inventados", () => {
    expect(ROLE_OPTIONS.map((r) => r.value)).toEqual(["admin", "mesero", "cocinero", "cajero"]);
  });
});
