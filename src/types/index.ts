export type UserRole = "admin" | "mesero" | "cocinero" | "cajero";

export type User = {
  id: number;
  name: string;
  username?: string | null;
  email: string;
  role: UserRole;
  is_active?: boolean;
  email_verified?: boolean;
};

export type UserStatusChange = {
  id: number;
  user_id: number;
  previous_is_active: boolean;
  next_is_active: boolean;
  reason: string;
  created_at?: string;
  user?: Pick<User, "id" | "name" | "username" | "email" | "role">;
  changed_by_user?: Pick<User, "id" | "name" | "username" | "email">;
};

export type AuthResponse = {
  accessToken: string;
  user: User;
};

export type PendingEmailConfirmation = {
  needsEmailConfirmation: true;
  confirmationToken: string;
  email: string;
  message: string;
};

export type LoginResponse = AuthResponse | PendingEmailConfirmation;

export type PriceUnit = "kg" | "lt" | "unidad";

export type Ingredient = {
  id: number;
  name: string;
  unit: "kg" | "g" | "lt" | "ml" | "unidad";
  estimated_price?: number | string;
  price_unit?: PriceUnit;
  stock_current: number | string;
  stock_minimum: number | string;
  is_active: boolean;
};

export type RecipeItem = {
  id: number;
  dish_id: number;
  ingredient_id: number;
  quantity: number | string;
  ingredient?: Ingredient;
};

export type CategoryDish = {
  id: number;
  name: string;
  presentation?: string;
  is_active: boolean;
};

export type Category = {
  id: number;
  name: string;
  is_active: boolean;
  sort_order?: number;
  dishes?: CategoryDish[];
};

export type Dish = {
  id: number;
  category_id: number;
  name: string;
  presentation?: string;
  price: number | string;
  description?: string | null;
  is_active: boolean;
  category_disabled?: boolean;
  category?: Category;
  recipe_items?: RecipeItem[];
};

export function dishLabel(dish: {
  name: string;
  presentation?: string | null;
}) {
  const presentation = (dish.presentation || "").trim();
  return presentation ? `${dish.name} — ${presentation}` : dish.name;
}

export function orderCodeLabel(order: {
  id?: number;
  code: string;
  table_id?: number | null;
  table?: { number?: number } | null;
  created_at?: string;
}) {
  const code = order.code || "";
  if (/^(MESA[- ]|MES-|DEL-|LLEVAR-|LLE-)/i.test(code)) return code;
  const mesa = code.match(/^M(\d{2})-\d{4}-(\d+)$/i);
  if (mesa) return `MES-${Number(mesa[1])}-${Number(mesa[2])}`;
  const delivery = code.match(/^D-?\d{4}-(\d+)$/i);
  if (delivery) return `DEL-${Number(delivery[1])}`;
  return code || `Pedido ${order.id || ""}`;
}

export function tableNumbers(order?: {
  table_id?: number | null;
  table?: { number?: number } | null;
  tables?: { number?: number }[] | null;
} | null) {
  const numbers = (order?.tables || [])
    .map((table) => Number(table.number))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (numbers.length) {
    return [...new Set(numbers)].sort((a, b) => a - b);
  }
  const fallback = Number(order?.table?.number);
  return Number.isFinite(fallback) && fallback > 0 ? [fallback] : [];
}

export function tablesLabel(order?: Parameters<typeof tableNumbers>[0]) {
  const numbers = tableNumbers(order);
  if (!numbers.length) return "Mesa";
  const text = numbers.map((n) => String(n).padStart(2, "0")).join(" + ");
  return numbers.length === 1 ? `Mesa ${text}` : `Mesas ${text}`;
}

export function attentionLabel(modality?: string) {
  if (modality === "delivery") return "Delivery";
  if (modality === "para_llevar") return "Para llevar";
  return "Mesa";
}

export type TableItem = {
  id: number;
  number: number;
  capacity?: number | null;
  is_active: boolean;
  group_id?: number | null;
  group_numbers?: number[];
  occupied?: boolean;
  group_created_by?: number | null;
  can_ungroup?: boolean;
};

export type TableChange = {
  id: string;
  kind: "disponibilidad" | "agrupacion";
  at?: string | Date | null;
  table_number?: number | null;
  detail: string;
  reason?: string;
  user_name: string;
};

export type OrderDetail = {
  id: number;
  order_id: number;
  dish_id: number;
  quantity: number;
  unit_price: number | string;
  observation?: string | null;
  sent_to_kitchen?: boolean;
  kitchen_status?: "pendiente" | "en_preparacion" | "listo" | "entregado";
  charged?: boolean;
  return_kind?: "no_le_gusto" | "defecto" | null;
  return_note?: string | null;
  returned_at?: string | null;
  dish?: Dish;
};

export function kitchenStatusLabel(status?: string, modality?: string) {
  if (status === "pendiente") return "Pendiente";
  if (status === "en_preparacion") return "En preparación";
  if (status === "listo") {
    if (modality === "delivery") return "Listo para envío";
    if (modality === "para_llevar") return "Listo para recoger";
    return "Listo para servir";
  }
  if (status === "entregado") {
    return modality === "mesa" || !modality ? "En mesa" : "Entregado";
  }
  return status || "";
}

export type KitchenTicket = {
  id: number;
  order_id: number;
  status: "pendiente" | "en_preparacion" | "listo" | "entregado";
  status_changed_at?: string | null;
  created_at?: string;
  order?: Order;
};

export type AttentionModality = "mesa" | "delivery" | "para_llevar";

export type Order = {
  id: number;
  code: string;
  modality?: AttentionModality;
  table_id?: number | null;
  waiter_id: number;
  delivery_customer_name?: string | null;
  delivery_phone?: string | null;
  delivery_address?: string | null;
  delivery_note?: string | null;
  status: "en_edicion" | "confirmado" | "cerrado" | "cancelado";
  total: number | string;
  cancel_reason?: string | null;
  cancelled_at?: string | null;
  cancelled_by?: number | null;
  cancelled_by_user?: User;
  cancellation?: {
    previous_status: string;
    previous_kitchen_status?: string | null;
    stock_action?: string;
    reason: string;
    created_at?: string;
    cancelled_by_user?: User;
  } | null;
  paid?: boolean;
  amount_paid?: number | string;
  paid_at?: string | null;
  confirmed_at?: string | null;
  closed_at?: string | null;
  created_at?: string;
  table?: TableItem | null;
  tables?: TableItem[];
  waiter?: User;
  details?: OrderDetail[];
  kitchen_ticket?: KitchenTicket | null;
  inventory_movements?: InventoryMovement[];
};

export type OrderHistoryStatusFilter =
  | "all"
  | "pendientes"
  | "completados"
  | "en_edicion"
  | "confirmado"
  | "cerrado"
  | "cancelado";

export type OrdersHistorySummary = {
  count: number;
  sales_total: number;
  pending_total: number;
  cancelled_total: number;
  by_status: Record<
    "en_edicion" | "confirmado" | "cerrado" | "cancelado",
    { count: number; total: number }
  >;
};

export type OrdersHistoryResponse = {
  from: string;
  to: string;
  orders: Order[];
  summary: OrdersHistorySummary;
};

export type SoldDish = {
  id: number;
  dish_id: number;
  dish_name: string;
  presentation?: string;
  quantity: number;
  unit_price: number;
  total: number;
  order_id: number;
  order_code: string;
  modality: AttentionModality;
  table_number?: number | null;
  sold_at?: string | null;
};

export type InventoryMovement = {
  id: number;
  ingredient_id: number;
  type: string;
  quantity: number | string;
  unit_price?: number | string | null;
  reason?: string | null;
  order_id?: number | null;
  merma_review?: "pendiente" | "recuperada" | "descartada" | null;
  reviewed_at?: string | null;
  created_at?: string;
  ingredient?: Ingredient;
  user?: User;
  purchase_receipt_id?: number | null;
  purchase_receipt?: {
    id: number;
    type: string;
    document_number?: string | null;
    supplier_name: string;
    ruc?: string | null;
    issued_at?: string;
    total?: number | string;
    has_image?: boolean;
  } | null;
  order?: {
    id: number;
    code: string;
    table_id: number;
    table?: { id: number; number: number };
  } | null;
};

export type PurchaseReceiptItem = {
  id: number;
  ingredient_id: number;
  quantity: number | string;
  unit: string;
  price_unit: PriceUnit;
  unit_price: number | string;
  line_total: number | string;
  ingredient?: Pick<Ingredient, "id" | "name" | "unit" | "price_unit">;
};

export type PurchaseReceipt = {
  id: number;
  type: "factura" | "boleta";
  supplier_name: string;
  ruc?: string | null;
  document_number?: string | null;
  issued_at: string;
  total: number | string;
  has_image?: boolean;
  created_at?: string;
  user?: Pick<User, "id" | "name">;
  items?: PurchaseReceiptItem[];
};

export type StockAlert = {
  ingredient_id: number;
  name: string;
  unit: string;
  stock_current: number;
  stock_minimum: number;
};

export type WaiterNotification = {
  id: number;
  order_id: number;
  kitchen_ticket_id: number;
  order_detail_id?: number | null;
  waiter_id: number;
  order_code: string;
  table_label: string;
  dish_label?: string;
  modality?: AttentionModality | null;
  generated_at: string;
  attended_at: string | null;
};

export function isOffsiteOrder(order?: { modality?: string | null } | null) {
  return order?.modality === "delivery" || order?.modality === "para_llevar";
}

export function notificationOrderPath(item: WaiterNotification) {
  if (isOffsiteOrder(item)) return "/delivery";
  const label = (item.table_label || "").toLowerCase();
  if (label.includes("delivery") || label.includes("para llevar")) {
    return "/delivery";
  }
  return "/orders";
}

export type WaiterNotificationList = {
  pending: WaiterNotification[];
  history: WaiterNotification[];
  pending_count: number;
};

export type DishCostSummary = {
  dish_id: number;
  name: string;
  presentation: string;
  sale_price: number;
  prep_cost: number;
  margin: number;
  margin_percent: number | null;
  recipe_incomplete: boolean;
};

export type DishCostLine = {
  ingredient_id: number;
  name: string;
  quantity: number;
  unit: string;
  price_unit: PriceUnit;
  quantity_comparable: number | null;
  unit_cost: number;
  line_cost: number;
  source: "compras" | "estimado" | "sin_precio";
  warning?: string;
};

export type DishCostDetail = DishCostSummary & {
  ingredients: DishCostLine[];
};

export type DishCostsResponse = {
  dishes: DishCostSummary[];
};

export type DishCostDetailResponse = {
  dish: DishCostDetail;
};

export type ReportStats = {
  totals: {
    quantity: number;
    sales: number;
    prep_cost: number;
    profit: number;
    orders?: number;
    margin_percent?: number;
  };
  by_profit: Array<{
    dish_id: number;
    name: string;
    quantity: number;
    sales: number;
    prep_cost: number;
    profit: number;
  }>;
  by_sold: Array<{
    dish_id: number;
    name: string;
    quantity: number;
    sales: number;
  }>;
  by_tables: Array<{
    table_id: number;
    label: string;
    orders: number;
  }>;
  by_day?: Array<{
    day: string;
    sales: number;
    quantity: number;
    orders: number;
  }>;
  by_hour?: Array<{
    hour: number;
    label: string;
    sales: number;
    quantity: number;
  }>;
  by_modality?: Array<{
    modality: string;
    label: string;
    sales: number;
    quantity: number;
    orders: number;
  }>;
  by_category?: Array<{
    name: string;
    sales: number;
    quantity: number;
  }>;
  by_waiter?: Array<{
    waiter_id: number;
    name: string;
    sales: number;
    quantity: number;
    orders: number;
  }>;
  by_margin_low?: Array<{
    dish_id: number;
    name: string;
    quantity: number;
    sales: number;
    prep_cost: number;
    profit: number;
    margin_percent: number;
  }>;
  by_margin_high?: Array<{
    dish_id: number;
    name: string;
    quantity: number;
    sales: number;
    prep_cost: number;
    profit: number;
    margin_percent: number;
  }>;
};
