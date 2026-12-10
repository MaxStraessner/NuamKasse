import { createBrowserRouter, RouterProvider } from "react-router-dom";

import { AuthProvider } from "./app/AuthContext";
import { CategoryNameDisplayProvider } from "./app/CategoryNameDisplayContext";
import { DisplayModeProvider } from "./app/DisplayModeContext";
import { NetworkStatusProvider } from "./app/NetworkStatusContext";
import { AdminRoute, BookHome, CashbookAdminRoute, ProtectedRoute, PublicOnlyRoute } from "./app/routes";
import { PwaUpdatePrompt } from "./components/PwaUpdatePrompt";
import { AppLayout } from "./layouts/AppLayout";
import { CategoryAdminPage } from "./pages/CategoryAdminPage";
import { CashPeriodAdminPage } from "./pages/CashPeriodAdminPage";
import { CashbookMembersPage } from "./pages/CashbookMembersPage";
import { CashbooksPage } from "./pages/CashbooksPage";
import { ChangePasswordPage } from "./pages/ChangePasswordPage";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { OverviewPage } from "./pages/OverviewPage";
import { ResponsiveHomePage } from "./pages/ResponsiveHomePage";
import { SettingsPage } from "./pages/SettingsPage";
import { UserAdminPage } from "./pages/UserAdminPage";

const router = createBrowserRouter([
  {
    element: <PublicOnlyRoute />,
    children: [
      {
        path: "/login",
        element: <LoginPage />,
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/change-password",
        element: <ChangePasswordPage />,
      },
      {
        path: "/",
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <BookHome><ResponsiveHomePage /></BookHome>,
          },
          {
            path: "book",
            element: <BookHome><HomePage /></BookHome>,
          },
          {
            path: "bookings",
            element: <BookHome><OverviewPage /></BookHome>,
          },
          {
            path: "reports",
            element: <BookHome><OverviewPage /></BookHome>,
          },
          {
            path: "cashbooks",
            element: <CashbooksPage />,
          },
          {
            path: "overview",
            element: <BookHome><OverviewPage /></BookHome>,
          },
          {
            path: "settings",
            element: <SettingsPage />,
          },
          {
            path: "settings/cash-periods",
            element: <CashPeriodAdminPage />,
          },
          {
            element: <AdminRoute />,
            children: [{ path: "settings/users", element: <UserAdminPage /> }],
          },
          {
            element: <CashbookAdminRoute />,
            children: [
              {
                path: "settings/categories",
                element: <CategoryAdminPage />,
              },
              {
                path: "settings/members",
                element: <CashbookMembersPage />,
              },
            ],
          },
        ],
      },
    ],
  },
]);

export function App() {
  return (
    <DisplayModeProvider>
      <AuthProvider>
        <NetworkStatusProvider>
          <CategoryNameDisplayProvider>
            <PwaUpdatePrompt />
            <RouterProvider router={router} />
          </CategoryNameDisplayProvider>
        </NetworkStatusProvider>
      </AuthProvider>
    </DisplayModeProvider>
  );
}
