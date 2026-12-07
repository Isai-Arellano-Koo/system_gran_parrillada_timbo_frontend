import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { LiveProvider } from "./context/LiveContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AppLayout } from "./components/AppLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { HomePage } from "./pages/HomePage";
import { IngredientsPage } from "./pages/IngredientsPage";
import { DishesPage } from "./pages/DishesPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { DishRecipePage } from "./pages/DishRecipePage";
import { InventoryPage } from "./pages/InventoryPage";
import { OrdersPage } from "./pages/OrdersPage";
import { TablesPage } from "./pages/TablesPage";
import { DeliveryOrdersPage } from "./pages/DeliveryOrdersPage";
import { SoldDishesPage } from "./pages/SoldDishesPage";
import { OrdersHistoryPage } from "./pages/OrdersHistoryPage";
import { KitchenPage } from "./pages/KitchenPage";
import { UsersPage } from "./pages/UsersPage";
import { UsersHistoryPage } from "./pages/UsersHistoryPage";
import { UserFormPage } from "./pages/UserFormPage";
import { ReportsPage } from "./pages/ReportsPage";
import { PurchasesPage } from "./pages/PurchasesPage";

export default function App() {
  return (
    <ThemeProvider>
    <AuthProvider>
    <LiveProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />

          {/* Sin sesión no entra al resto de la app */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route
                element={<ProtectedRoute roles={["admin"]} />}
              >
                <Route path="/ingredients" element={<IngredientsPage />} />
                <Route path="/inventory" element={<InventoryPage />} />
                <Route path="/compras" element={<PurchasesPage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/dishes/recetas" element={<DishRecipePage />} />
                <Route path="/dishes/:id/receta" element={<DishRecipePage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/users/historial" element={<UsersHistoryPage />} />
                <Route path="/users/nuevo" element={<UserFormPage />} />
                <Route path="/users/:id" element={<UserFormPage />} />
                <Route path="/tables" element={<TablesPage />} />
                <Route path="/historial-pedidos" element={<OrdersHistoryPage />} />
                <Route path="/reportes" element={<ReportsPage />} />
              </Route>
              <Route
                element={<ProtectedRoute roles={["admin", "mesero"]} />}
              >
                <Route path="/dishes" element={<DishesPage />} />
                <Route path="/orders" element={<OrdersPage />} />
              </Route>
              <Route
                element={<ProtectedRoute roles={["admin", "cajero"]} />}
              >
                <Route path="/delivery" element={<DeliveryOrdersPage />} />
                <Route path="/sales" element={<SoldDishesPage />} />
              </Route>
              <Route
                element={
                  <ProtectedRoute roles={["admin", "cocinero", "mesero"]} />
                }
              >
                <Route path="/kitchen" element={<KitchenPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </LiveProvider>
    </AuthProvider>
    </ThemeProvider>
  );
}
