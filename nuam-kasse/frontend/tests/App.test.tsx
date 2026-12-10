import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { App } from "../src/App";
import { toLocalDateInput } from "../src/services/dateTime";
import type { CashPeriod, CashPeriodSummary } from "../src/types/cashPeriod";
import type { CategoryNameVisibility } from "../src/types/category";
import type { Expense } from "../src/types/expense";
import type { CashPeriodOverview, OverviewExpense, PaginatedOverviewExpenses } from "../src/types/overview";

const memberUser = {
  id: 2,
  username: "nuam",
  display_name: "Nuam",
  role: "member",
  cashbook_id: 1,
  cashbook_name: "Nuam Kasse",
  cashbook_role: "member",
  is_active: true,
  must_change_password: false,
};

const adminUser = {
  id: 1,
  username: "admin",
  display_name: "Papa",
  role: "admin",
  cashbook_id: 1,
  cashbook_name: "Nuam Kasse",
  cashbook_role: "admin",
  is_active: true,
  must_change_password: false,
};

const essenCategory = {
  id: 1,
  user_id: memberUser.id,
  name: "Essen",
  icon_key: "utensils",
  color_key: "orange",
  category_type: "expense" as const,
  parent_category_id: null,
  sort_order: 1,
  is_active: true,
  archived_at: null,
  created_at: "2026-06-29T12:00:00Z",
  updated_at: "2026-06-29T12:00:00Z",
};

const bankCategory = {
  id: 2,
  user_id: memberUser.id,
  name: "Bank",
  icon_key: "landmark",
  color_key: "blue",
  category_type: "expense" as const,
  parent_category_id: null,
  sort_order: 2,
  is_active: true,
  archived_at: null,
  created_at: "2026-06-29T12:00:00Z",
  updated_at: "2026-06-29T12:00:00Z",
};

const apothekeCategory = {
  id: 3,
  user_id: memberUser.id,
  name: "Apotheke",
  icon_key: "pill",
  color_key: "red",
  category_type: "expense" as const,
  parent_category_id: essenCategory.id,
  sort_order: 1,
  is_active: true,
  archived_at: null,
  created_at: "2026-06-29T12:00:00Z",
  updated_at: "2026-06-29T12:00:00Z",
};

const categoryCatalog = {
  icons: [
    { key: "utensils", label: "Essen" },
    { key: "shopping-cart", label: "Einkauf" },
    { key: "landmark", label: "Bank" },
    { key: "circle-ellipsis", label: "Sonstiges" },
  ],
  colors: [
    { key: "orange", label: "Orange" },
    { key: "green", label: "Grün" },
    { key: "blue", label: "Blau" },
    { key: "gray", label: "Grau" },
  ],
};

const activeCashPeriod: CashPeriod = {
  id: 1,
  name: "Juli 2026",
  opening_amount: "20000.00",
  currency: "THB",
  start_date: "2026-07-01",
  end_date: null,
  status: "active",
  created_by: { id: 1, display_name: "Papa" },
  created_at: "2026-06-29T12:00:00Z",
  updated_at: "2026-06-29T12:00:00Z",
  closed_at: null,
  closed_by: null,
};

const closedCashPeriod: CashPeriod = {
  ...activeCashPeriod,
  id: 2,
  name: "Juni 2026",
  status: "closed",
  start_date: "2026-06-01",
  end_date: "2026-06-30",
  closed_at: "2026-06-30T12:00:00Z",
  closed_by: { id: 1, display_name: "Papa" },
};

const activeCashSummary: CashPeriodSummary = {
  cash_period_id: 1,
  name: "Juli 2026",
  opening_amount: "20000.00",
  spent_amount: "0.00",
  income_amount: "0.00",
  net_amount: "0.00",
  remaining_amount: "20000.00",
  currency: "THB",
  status: "active",
  expense_count: 0,
  active_expense_count: 0,
  voided_expense_count: 0,
};

const spentCashSummary: CashPeriodSummary = {
  ...activeCashSummary,
  spent_amount: "250.00",
  remaining_amount: "19750.00",
  expense_count: 1,
  active_expense_count: 1,
};

const essenExpense: Expense = {
  id: 1,
  cash_period_id: 1,
  category: {
    id: essenCategory.id,
    name: essenCategory.name,
    icon_key: "utensils",
    color_key: "orange",
    parent_category_id: null,
    category_type: "expense",
  },
  amount: "250.00",
  transaction_type: "expense",
  note: null,
  currency: "THB",
  created_by: { id: memberUser.id, display_name: memberUser.display_name },
  created_at: "2026-07-03T12:25:00Z",
  is_voided: false,
  voided_at: null,
  voided_by: null,
  void_reason: null,
};

const adminExpense: Expense = {
  ...essenExpense,
  id: 2,
  amount: "100.00",
  created_by: { id: adminUser.id, display_name: adminUser.display_name },
};

const overviewExpense = {
  id: 11,
  cash_period_id: 1,
  category: {
    id: essenCategory.id,
    name: essenCategory.name,
    icon_key: essenCategory.icon_key,
    color_key: essenCategory.color_key,
    parent_category_id: null,
    category_type: "expense",
  },
  amount: "250.00",
  transaction_type: "expense",
  note: null,
  currency: "THB",
  created_by: { id: memberUser.id, display_name: memberUser.display_name },
  created_at: "2026-07-03T12:25:00Z",
  is_voided: false,
  voided_at: null,
  voided_by: null,
  void_reason: null,
} satisfies CashPeriodOverview["recent_expenses"][number];

const voidedOverviewExpense = {
  ...overviewExpense,
  id: 12,
  is_voided: true,
  voided_at: "2026-07-03T13:00:00Z",
  voided_by: { id: adminUser.id, display_name: adminUser.display_name },
  void_reason: "Doppelt",
} satisfies CashPeriodOverview["recent_expenses"][number];

const currentOverview: CashPeriodOverview = {
  summary: {
    cash_period: {
      id: activeCashPeriod.id,
      name: activeCashPeriod.name,
      status: activeCashPeriod.status,
      start_date: activeCashPeriod.start_date,
      end_date: activeCashPeriod.end_date,
      currency: activeCashPeriod.currency,
    },
    opening_amount: "20000.00",
    spent_amount: "400.00",
    income_amount: "0.00",
    remaining_amount: "19600.00",
    expense_count: 3,
    active_expense_count: 2,
    voided_expense_count: 1,
  },
  categories: [
    {
      category_id: essenCategory.id,
      category_name: essenCategory.name,
      icon_key: essenCategory.icon_key,
      color_key: essenCategory.color_key,
      category_type: "expense",
      expense_count: 1,
      total_amount: "250.00",
      percentage_of_spending: "62.50",
    },
    {
      category_id: bankCategory.id,
      category_name: bankCategory.name,
      icon_key: bankCategory.icon_key,
      color_key: bankCategory.color_key,
      category_type: "expense",
      expense_count: 1,
      total_amount: "150.00",
      percentage_of_spending: "37.50",
    },
  ],
  users: [
    {
      user_id: memberUser.id,
      display_name: memberUser.display_name,
      expense_count: 1,
      total_amount: "250.00",
      percentage_of_spending: "62.50",
    },
    {
      user_id: adminUser.id,
      display_name: adminUser.display_name,
      expense_count: 1,
      total_amount: "150.00",
      percentage_of_spending: "37.50",
    },
  ],
  recent_expenses: [overviewExpense],
};

const closedOverview: CashPeriodOverview = {
  ...currentOverview,
  summary: {
    ...currentOverview.summary,
    cash_period: {
      id: closedCashPeriod.id,
      name: closedCashPeriod.name,
      status: closedCashPeriod.status,
      start_date: closedCashPeriod.start_date,
      end_date: closedCashPeriod.end_date,
      currency: closedCashPeriod.currency,
    },
  },
  recent_expenses: [voidedOverviewExpense],
};

function overviewPage(items: OverviewExpense[] = [overviewExpense], hasMore = false): PaginatedOverviewExpenses {
  return {
    items,
    total: hasMore ? items.length + 1 : items.length,
    limit: 20,
    offset: 0,
    has_more: hasMore,
  };
}

function jsonResponse(data: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  } as Response);
}

function mockFetch(handler: (url: string, options?: RequestInit) => Promise<Response>) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, options?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return handler(url, options);
    }),
  );
}

function healthResponse() {
  return jsonResponse({ status: "ok", database: "connected", app: "Nuam Kasse", version: "0.6.1" });
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("App authentication", () => {
  test("shows the login page for unauthenticated users", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse({ detail: "Eine Anmeldung ist erforderlich." }, 401);
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Nuam Kasse" })).toBeInTheDocument();
    expect(screen.getByLabelText("Benutzername")).toBeInTheDocument();
    expect(screen.getByLabelText("Passwort")).toBeInTheDocument();
  });

  test("logs in with valid credentials and opens the app", async () => {
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse({ detail: "Eine Anmeldung ist erforderlich." }, 401);
      }
      if (url.endsWith("/auth/login") && options?.method === "POST") {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.change(await screen.findByLabelText("Benutzername"), {
      target: { value: "nuam" },
    });
    fireEvent.change(screen.getByLabelText("Passwort"), {
      target: { value: "secret-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));

    expect(await screen.findByText("Hallo, Nuam")).toBeInTheDocument();
    expect(screen.getByLabelText("Kasse wechseln")).toBeInTheDocument();
  });

  test("ignores the old device-wide book and recovers a revoked preference", async () => {
    window.localStorage.setItem("nuam-kasse-active-cashbook", "72");
    window.localStorage.setItem(`nuam-kasse-active-cashbook:${memberUser.id}`, "19");
    const requested: (string | null)[] = [];
    let categoryBook: string | null = null;
    mockFetch((url, options) => {
      const id = new Headers(options?.headers).get("X-Cashbook-ID");
      if (url.endsWith("/auth/me")) {
        requested.push(id);
        return jsonResponse(id ? { ...memberUser, cashbook_id: null } : memberUser);
      }
      if (url.endsWith("/categories")) {
        categoryBook = id;
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });
    render(<App />);
    await waitFor(() => expect(categoryBook).toBe(String(memberUser.cashbook_id)));
    expect(requested).toEqual([null, "19"]);
    expect(window.localStorage.getItem(`nuam-kasse-active-cashbook:${memberUser.id}`)).toBe("1");
  });

  test("restores only the signed-in account's own book and pins subsequent requests", async () => {
    window.localStorage.setItem("nuam-kasse-active-cashbook:1", "22");
    window.localStorage.setItem("nuam-kasse-active-cashbook:2", "8");
    let categoryBook: string | null = null;
    mockFetch((url, options) => {
      const id = new Headers(options?.headers).get("X-Cashbook-ID");
      if (url.endsWith("/auth/me")) return jsonResponse(id === "8"
        ? { ...memberUser, cashbook_id: 8, cashbook_name: "Familie" } : memberUser);
      if (url.endsWith("/categories")) {
        categoryBook = id;
        return jsonResponse([]);
      }
      return jsonResponse({});
    });
    render(<App />);
    expect(await screen.findByLabelText("Kasse wechseln")).toHaveTextContent("Familie");
    await waitFor(() => expect(categoryBook).toBe("8"));
    expect(window.localStorage.getItem("nuam-kasse-active-cashbook:1")).toBe("22");
  });

  test("returns to login when an open phone loses its session", async () => {
    let expired = false;
    mockFetch((url) => {
      if (url.endsWith("/auth/me") && !expired) return jsonResponse(memberUser);
      if (url.endsWith("/categories")) {
        expired = true;
        return jsonResponse({ detail: "Anmeldung erforderlich" }, 401);
      }
      if (url.endsWith("/auth/me")) return jsonResponse({}, 401);
      return jsonResponse({});
    });
    render(<App />);
    expect(await screen.findByLabelText("Benutzername")).toHaveAttribute("autocapitalize", "none");
    expect(screen.getByLabelText("Passwort")).toHaveAttribute("autocomplete", "current-password");
  });

  test("shows a missing share separately from login failure", async () => {
    mockFetch(() => jsonResponse({ ...memberUser, cashbook_id: null, cashbook_name: null }));
    render(<App />);
    expect(await screen.findByRole("heading", { name: /Angemeldet, aber noch keine Kasse/ })).toBeVisible();
    expect(screen.getByRole("button", { name: "Neu laden" })).toBeVisible();
  });

  test("shows an error for invalid login", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse({ detail: "Eine Anmeldung ist erforderlich." }, 401);
      }
      if (url.endsWith("/auth/login")) {
        return jsonResponse({ detail: "Benutzername oder Passwort ist nicht korrekt." }, 401);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.change(await screen.findByLabelText("Benutzername"), {
      target: { value: "nuam" },
    });
    fireEvent.change(screen.getByLabelText("Passwort"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Anmelden" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Benutzername oder Passwort ist nicht korrekt.",
    );
  });

  test("valid session opens the app and logout works", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/auth/logout")) {
        return jsonResponse({ message: "Abgemeldet." });
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByText("Hallo, Nuam")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Konto und Einstellungen öffnen" }));
    fireEvent.click(screen.getByRole("button", { name: "Abmelden" }));

    await waitFor(() => expect(screen.getByLabelText("Benutzername")).toBeInTheDocument());
  });

  test("admin sees user management and can create a user", async () => {
    let submittedBody: Record<string, unknown> | null = null;
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/users/access-options")) {
        return jsonResponse([
          {
            id: 1,
            name: "Nuam Kasse",
            periods: [
              {
                id: 7,
                name: "September 2026",
                start_date: "2026-09-01",
                end_date: null,
                status: "active",
              },
            ],
          },
        ]);
      }
      if (url.endsWith("/users") && (!options?.method || options.method === "GET")) {
        return jsonResponse([adminUser]);
      }
      if (url.endsWith("/users") && options?.method === "POST") {
        submittedBody = JSON.parse(String(options.body));
        return jsonResponse({ ...memberUser, must_change_password: true }, 201);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /^Einstellungen$/i }));
    fireEvent.click(await screen.findByRole("link", { name: /Konten und Passwörter/i }));
    expect(await screen.findByRole("heading", { name: "Konten und Passwörter" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Konto anlegen" }));
    fireEvent.change(screen.getByLabelText("Benutzername"), { target: { value: "nuam" } });
    fireEvent.change(screen.getByLabelText("Anzeigename"), { target: { value: "Nuam" } });
    fireEvent.change(screen.getByLabelText("Passwort"), { target: { value: "temp-pass-123" } });
    fireEvent.change(screen.getByLabelText("Passwort wiederholen"), {
      target: { value: "temp-pass-123" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: /Nuam Kasse/ }));
    fireEvent.change(screen.getByLabelText("Kassenrolle Nuam Kasse"), {
      target: { value: "admin" },
    });
    fireEvent.change(screen.getByLabelText("Archivzugriff Nuam Kasse"), {
      target: { value: "current_and_future" },
    });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Konto anlegen" }));

    expect(await screen.findByText(/Konto angelegt/)).toBeInTheDocument();
    expect(screen.getByText("Nuam")).toBeInTheDocument();
    expect(submittedBody).toMatchObject({
      cashbook_accesses: [
        {
          cashbook_id: 1,
          cashbook_role: "admin",
          period_access_mode: "current_and_future",
          period_ids: [],
        },
      ],
    });
  });

  test("cashbook admin can add an existing user as member", async () => {
    let members = [
      {
        id: 1,
        role: "admin",
        created_at: "2026-08-22T12:00:00Z",
        user: { id: adminUser.id, username: adminUser.username, display_name: adminUser.display_name, is_active: true },
      },
    ];
    let candidates = [
      { id: memberUser.id, username: memberUser.username, display_name: memberUser.display_name },
    ];
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) return jsonResponse({ ...adminUser, role: "member" });
      if (url.endsWith("/users")) return jsonResponse([]);
      if (url.endsWith("/cashbooks/current/members") && options?.method === "POST") {
        const membership = {
          id: 2,
          role: "member",
          created_at: "2026-08-22T12:05:00Z",
          user: { id: memberUser.id, username: memberUser.username, display_name: memberUser.display_name, is_active: true },
        };
        members = [...members, membership];
        candidates = [];
        return jsonResponse(membership, 201);
      }
      if (url.endsWith("/cashbooks/current/members")) return jsonResponse(members);
      if (url.endsWith("/cashbooks/current/member-candidates")) return jsonResponse(candidates);
      if (url.endsWith("/categories")) return jsonResponse([essenCategory]);
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /^Einstellungen$/i }));
    fireEvent.click(await screen.findByRole("link", { name: /Kasse teilen/i }));
    expect(await screen.findByRole("heading", { name: "Kasse teilen" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Hinzufügen" }));
    fireEvent.change(screen.getByLabelText("Vorhandenes Konto"), { target: { value: String(memberUser.id) } });
    fireEvent.click(screen.getByRole("button", { name: "Kasse freigeben" }));

    expect(await screen.findByText(/Kasse geteilt/)).toBeInTheDocument();
    expect(screen.getByText(memberUser.display_name)).toBeInTheDocument();
  });

  test("member sees no administration links", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: "Einstellungen" }));
    expect(await screen.findByRole("heading", { name: "Einstellungen" })).toBeInTheDocument();
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
    expect(screen.queryByText("Kategorien")).not.toBeInTheDocument();
    expect(screen.queryByText("Benutzer")).not.toBeInTheDocument();
    expect(screen.queryByText("Kasse teilen")).not.toBeInTheDocument();
    expect(screen.getByText("Kassen verwalten")).toBeInTheDocument();
  });

  test("category languages follow the signed-in account on the same device", async () => {
    const daughter = {
      ...essenCategory,
      name: "Tochter",
      image_url: "/api/v1/categories/1/image?v=1",
    };
    let account = memberUser;
    let failSave = true;
    const savedLanguages = new Map<number, CategoryNameVisibility>([
      [memberUser.id, { german: true, thai: true }],
      [adminUser.id, { german: true, thai: false }],
    ]);
    window.localStorage.setItem("nuam-kasse:category-name-languages", '{"german":false,"thai":false}');
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse({ ...account, category_name_visibility: savedLanguages.get(account.id) });
      }
      if (url.endsWith("/auth/me/category-name-visibility") && options?.method === "PATCH") {
        const change = JSON.parse(String(options.body)) as {
          account_id: number;
          language: keyof CategoryNameVisibility;
          visible: boolean;
        };
        expect(change.account_id).toBe(account.id);
        if (failSave) {
          failSave = false;
          return jsonResponse({ detail: "Die Spracheinstellung konnte nicht gespeichert werden." }, 503);
        }
        const current = savedLanguages.get(account.id)!;
        const updated = { ...current, [change.language]: change.visible };
        savedLanguages.set(account.id, updated);
        return jsonResponse(updated);
      }
      if (url.endsWith("/categories")) return jsonResponse([daughter]);
      if (url.endsWith("/cash-periods/current")) return jsonResponse(activeCashPeriod);
      if (url.endsWith("/cash-periods/current/summary")) return jsonResponse(activeCashSummary);
      return jsonResponse({});
    });

    let app = render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: "Start" }));
    const bilingualTile = await screen.findByRole("button", { name: "Kategorie Tochter" });
    expect(within(bilingualTile).getByText("ลูกสาว")).toHaveAttribute("lang", "th");

    fireEvent.click(screen.getByRole("link", { name: "Einstellungen" }));
    const germanSwitch = await screen.findByRole("switch", { name: "Deutsch" });
    fireEvent.click(germanSwitch);
    expect(await screen.findByRole("alert")).toHaveTextContent("Die Spracheinstellung konnte nicht gespeichert werden.");
    expect(germanSwitch).toBeChecked();
    fireEvent.click(germanSwitch);
    await waitFor(() => expect(germanSwitch).not.toBeChecked());
    expect(screen.getByRole("switch", { name: /Thai/ })).toBeChecked();
    fireEvent.click(screen.getByRole("link", { name: "Start" }));

    const thaiTile = await screen.findByRole("button", { name: "Kategorie ลูกสาว" });
    expect(within(thaiTile).getByText("ลูกสาว")).toBeInTheDocument();
    expect(within(thaiTile).queryByText("Tochter")).not.toBeInTheDocument();

    app.unmount();
    window.localStorage.clear();
    app = render(<App />);
    expect(await screen.findByRole("button", { name: "Kategorie ลูกสาว" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Einstellungen" }));
    expect(await screen.findByRole("switch", { name: "Deutsch" })).not.toBeChecked();
    const thaiSwitch = screen.getByRole("switch", { name: /Thai/ });
    fireEvent.click(thaiSwitch);
    await waitFor(() => expect(thaiSwitch).not.toBeChecked());
    fireEvent.click(screen.getByRole("link", { name: "Start" }));

    const pictureTile = await screen.findByRole("button", { name: "Kategorie Tochter" });
    expect(within(pictureTile).getByRole("img")).toHaveAttribute("src", daughter.image_url);
    expect(within(pictureTile).queryByText("Tochter")).not.toBeInTheDocument();
    expect(within(pictureTile).queryByText("ลูกสาว")).not.toBeInTheDocument();
    fireEvent.click(pictureTile);
    const bookingDialog = await screen.findByRole("dialog", { name: "Ausgabe eintragen" });
    expect(within(bookingDialog).queryByText("Tochter")).not.toBeInTheDocument();
    expect(within(bookingDialog).queryByText("ลูกสาว")).not.toBeInTheDocument();
    fireEvent.click(within(bookingDialog).getByRole("button", { name: "Dialog schließen" }));

    fireEvent.click(screen.getByRole("link", { name: "Einstellungen" }));
    const restoreThaiSwitch = await screen.findByRole("switch", { name: /Thai/ });
    fireEvent.click(restoreThaiSwitch);
    await waitFor(() => expect(restoreThaiSwitch).toBeChecked());
    app.unmount();

    account = adminUser;
    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: "Start" }));
    const germanTile = await screen.findByRole("button", { name: "Kategorie Tochter" });
    expect(within(germanTile).getByText("Tochter")).toBeInTheDocument();
    expect(within(germanTile).queryByText("ลูกสาว")).not.toBeInTheDocument();
  });

  test("member cannot open user administration by direct URL", async () => {
    window.history.pushState({}, "", "/settings/users");
    window.dispatchEvent(new PopStateEvent("popstate"));
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) return jsonResponse(memberUser);
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Einstellungen" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Konten und Passwörter" })).not.toBeInTheDocument();
  });

  test("global administrator sees user administration without cashbook admin role", async () => {
    const globalAdmin = { ...adminUser, cashbook_role: "member" };
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) return jsonResponse(globalAdmin);
      if (url.endsWith("/users/access-options")) return jsonResponse([]);
      if (url.endsWith("/users")) return jsonResponse([globalAdmin]);
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: "Einstellungen" }));
    expect(await screen.findByText("Administration")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: /Konten und Passwörter/i }));
    expect(await screen.findByRole("heading", { name: "Konten und Passwörter" })).toBeInTheDocument();
  });

  test("user with required password change is redirected and can change password", async () => {
    const forcedUser = { ...memberUser, must_change_password: true };
    let changed = false;
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(changed ? memberUser : forcedUser);
      }
      if (url.endsWith("/auth/change-password") && options?.method === "POST") {
        changed = true;
        return jsonResponse({ message: "Passwort wurde geändert." });
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Passwort ändern" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Bisheriges Passwort"), {
      target: { value: "temp-pass-123" },
    });
    fireEvent.change(screen.getByLabelText("Neues Passwort"), {
      target: { value: "new-pass-123" },
    });
    fireEvent.change(screen.getByLabelText("Neues Passwort wiederholen"), {
      target: { value: "new-pass-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Passwort speichern" }));

    expect(await screen.findByLabelText("Kasse wechseln")).toBeInTheDocument();
  });
});

describe("Categories", () => {
  test("shows categories on the home page with controlled colors", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory, bankCategory]);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    const essen = await screen.findByLabelText("Kategorie Essen");
    expect(essen).toBeInTheDocument();
    expect(essen).toHaveClass("category-tile--selection");
    expect(essen).toHaveAttribute("data-category-color", "orange");
    expect(screen.getByLabelText("Kategorie Bank")).toHaveAttribute("data-category-color", "blue");
  });

  test("shows category loading state", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/categories")) {
        return new Promise<Response>(() => undefined);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByLabelText("Kategorien werden geladen")).toBeInTheDocument();
  });

  test("shows category error, retry, and empty states", async () => {
    let categoryCalls = 0;
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/categories")) {
        categoryCalls += 1;
        if (categoryCalls === 1) {
          return jsonResponse({ detail: "Kategorien konnten nicht geladen werden." }, 500);
        }
        return jsonResponse([]);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByText("Kategorien konnten nicht geladen werden.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Erneut laden" }));

    expect(await screen.findByText("Noch keine Kategorien vorhanden. Lege in den Einstellungen eine Kategorie an.")).toBeInTheDocument();
  });

  test("admin can create a category from catalog choices", async () => {
    let categories = [essenCategory];
    let categoryPayload: Record<string, unknown> | null = null;
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/categories/catalog")) {
        return jsonResponse(categoryCatalog);
      }
      if (url.includes("/categories?include_inactive=true") && options?.method === "GET") {
        return jsonResponse(categories);
      }
      if (url.endsWith("/categories") && options?.method === "GET") {
        return jsonResponse(categories.filter((category) => category.is_active));
      }
      if (url.endsWith("/categories") && options?.method === "POST") {
        categoryPayload = JSON.parse(String(options.body)) as Record<string, unknown>;
        const created = {
          ...bankCategory,
          id: 3,
          name: "Einkauf",
          name_thai: String(categoryPayload.name_thai),
          icon_key: "shopping-cart",
          color_key: "green",
          sort_order: 2,
        };
        categories = [...categories, created];
        return jsonResponse(created, 201);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /^Einstellungen$/i }));
    fireEvent.click(await screen.findByRole("link", { name: /Kategorien.*Ausgabenbereiche/i }));
    expect(await screen.findByRole("heading", { name: "Kategorien" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Kategoriename")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Neu" }));
    expect(screen.getByRole("dialog", { name: "Neue Kategorie" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kategorieart: Ausgabe" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(screen.getByLabelText("Kategoriename"), { target: { value: "Einkauf" } });
    const thaiInput = screen.getByLabelText("Kategoriename auf Thai (optional)");
    expect(thaiInput).toHaveAttribute("placeholder", "ซื้อของ");
    fireEvent.change(thaiInput, { target: { value: "ซื้อของที่ตลาด" } });
    expect(screen.getByRole("button", { name: "Symbol Einkauf" })).toHaveAccessibleDescription("ซื้อของ");
    fireEvent.click(screen.getByRole("button", { name: "Symbol Einkauf" }));
    fireEvent.click(screen.getByRole("button", { name: "Farbe Grün" }));
    const incomeTypeButton = screen.getByRole("button", { name: "Kategorieart: Einnahme" });
    incomeTypeButton.focus();
    fireEvent.keyDown(incomeTypeButton, { key: "Enter" });
    fireEvent.click(incomeTypeButton);
    expect(incomeTypeButton).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Kategorie anlegen" }));

    expect(await screen.findByText("Kategorie wurde angelegt.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Neue Kategorie" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Einkauf").length).toBeGreaterThan(0);
    expect(categoryPayload).toMatchObject({ category_type: "income", name_thai: "ซื้อของที่ตลาด" });
    expect(screen.getByText("ซื้อของที่ตลาด")).toHaveAttribute("lang", "th");
  });

  test("subcategory shows its inherited category type without an independent selector", async () => {
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/categories/catalog")) {
        return jsonResponse(categoryCatalog);
      }
      if (url.includes("/categories?include_inactive=true") && options?.method === "GET") {
        return jsonResponse([essenCategory, apothekeCategory]);
      }
      if (url.endsWith("/categories") && options?.method === "GET") {
        return jsonResponse([essenCategory, apothekeCategory]);
      }
      return jsonResponse({});
    });

    window.history.pushState({}, "", "/settings/categories");
    render(<App />);

    await screen.findByRole("heading", { name: "Kategorien" });
    fireEvent.click(screen.getByRole("button", { name: /Kategorie Essen/ }));
    const editButtons = screen.getAllByRole("button", { name: "Bearbeiten" });
    fireEvent.click(editButtons[1]);

    const dialog = screen.getByRole("dialog", { name: "Kategorie bearbeiten" });
    expect(within(dialog).getAllByLabelText("Kategorieart: Ausgabe").length).toBeGreaterThan(0);
    expect(within(dialog).getByText("Wird von der Oberkategorie übernommen")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Kategorieart: Einnahme" })).not.toBeInTheDocument();
  });

  test("admin can edit, deactivate, reactivate, and reorder categories", async () => {
    let categories = [essenCategory, bankCategory];
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/categories/catalog")) {
        return jsonResponse(categoryCatalog);
      }
      if (url.includes("/categories?include_inactive=true") && options?.method === "GET") {
        return jsonResponse(categories);
      }
      if (url.endsWith("/categories") && options?.method === "GET") {
        return jsonResponse(categories.filter((category) => category.is_active));
      }
      if (url.includes("/categories/1") && options?.method === "PATCH") {
        const patch = JSON.parse(String(options.body)) as Partial<typeof essenCategory>;
        categories = categories.map((category) =>
          category.id === 1 ? { ...category, ...patch, updated_at: "2026-06-29T13:00:00Z" } : category,
        );
        return jsonResponse(categories[0]);
      }
      if (url.endsWith("/categories/reorder") && options?.method === "PUT") {
        const payload = JSON.parse(String(options.body)) as { category_ids: number[] };
        categories = payload.category_ids.map((id, index) => ({
          ...categories.find((category) => category.id === id)!,
          sort_order: index + 1,
        }));
        return jsonResponse(categories);
      }
      if (url.includes("/categories/2") && options?.method === "DELETE") {
        categories = categories.filter((category) => category.id !== 2);
        return jsonResponse({});
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /^Einstellungen$/i }));
    fireEvent.click(await screen.findByRole("link", { name: /Kategorien.*Ausgabenbereiche/i }));
    await screen.findByRole("heading", { name: "Kategorien" });
    expect(screen.queryByRole("button", { name: "Bearbeiten" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Kategorie Essen/ }));
    fireEvent.click(screen.getByRole("button", { name: "Bearbeiten" }));
    expect(screen.getByRole("dialog", { name: "Kategorie bearbeiten" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Kategoriename"), { target: { value: "Lebensmittel" } });
    fireEvent.click(screen.getByRole("button", { name: "Farbe Grün" }));
    fireEvent.click(screen.getByRole("button", { name: "Kategorie speichern" }));
    expect(await screen.findByText("Kategorie wurde aktualisiert.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Kategorie bearbeiten" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Lebensmittel").length).toBeGreaterThan(0);

    fireEvent.click(screen.getAllByRole("button", { name: "Deaktivieren" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Bestätigen" }));
    expect(await screen.findByText("Kategorie wurde deaktiviert.")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Aktivieren" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Bestätigen" }));
    expect(await screen.findByText("Kategorie wurde wieder aktiviert.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Kategorie Bank/ }));
    fireEvent.click(screen.getByRole("button", { name: "Kategorie Bank nach oben verschieben" }));
    expect(await screen.findByText("Reihenfolge wurde gespeichert.")).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole("button", { name: "Löschen" });
    fireEvent.click(deleteButtons[0]);
    expect(screen.getByRole("dialog", { name: "Kategorie löschen?" })).toBeInTheDocument();
    expect(screen.getByText(/Es sind keine Unterkategorien betroffen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Kategorie löschen" }));
    expect(await screen.findByText("Kategorie wurde gelöscht.")).toBeInTheDocument();
  });

  test("member is redirected away from category administration", async () => {
    window.history.pushState({}, "", "/settings/categories");
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/categories/catalog")) {
        return jsonResponse(categoryCatalog);
      }
      if (url.includes("/categories?include_inactive=true")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Einstellungen" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Kategorien" })).not.toBeInTheDocument();
  });

  test("category image management previews, uploads, replaces, and removes images", async () => {
    window.history.pushState({}, "", "/settings/categories");
    const createObjectUrlSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:local-preview");
    const revokeObjectUrlSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    type TestCategoryWithImage = (typeof essenCategory | typeof apothekeCategory) & {
      has_custom_image: boolean;
      image_url: string | null;
      image_updated_at: string | null;
    };
    let categories: TestCategoryWithImage[] = [
      { ...essenCategory, has_custom_image: false, image_url: null, image_updated_at: null },
      { ...apothekeCategory, has_custom_image: false, image_url: null, image_updated_at: null },
    ];
    const uploadBodies: BodyInit[] = [];
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        naturalWidth = 32;
        naturalHeight = 18;
        width = 32;
        height = 18;

        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    const drawImageSpy = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: drawImageSpy,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function toBlob(callback) {
      callback(new Blob(["cropped"], { type: "image/webp" }));
    });

    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/categories/catalog")) {
        return jsonResponse(categoryCatalog);
      }
      if (url.includes("/categories?include_inactive=true")) {
        return jsonResponse(categories);
      }
      if (url.endsWith("/categories") && (!options?.method || options.method === "GET")) {
        return jsonResponse(categories.filter((category) => category.is_active));
      }
      if (url.endsWith("/categories/1/image") && options?.method === "POST") {
        uploadBodies.push(options.body as BodyInit);
        const version = uploadBodies.length;
        categories = categories.map((category) =>
          category.id === essenCategory.id
            ? {
                ...category,
                has_custom_image: true,
                image_url: `/api/v1/categories/1/image?v=${version}`,
                image_updated_at: `2026-07-04T12:00:0${version}Z`,
              }
            : category,
        );
        return jsonResponse(categories[0]);
      }
      if (url.endsWith("/categories/1/image") && options?.method === "DELETE") {
        categories = categories.map((category) =>
          category.id === essenCategory.id
            ? { ...category, has_custom_image: false, image_url: null, image_updated_at: null }
            : category,
        );
        return jsonResponse(categories[0]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: "Einstellungen" }));
    fireEvent.click(await screen.findByRole("link", { name: /Kategorien.*Ausgabenbereiche/i }));
    expect(await screen.findByRole("heading", { name: "Kategorien" })).toBeInTheDocument();
    const essenAccordion = screen.getByRole("button", { name: /Kategorie Essen/ }).closest("section");
    expect(essenAccordion).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Kategorie Essen/ }));
    fireEvent.click(within(essenAccordion!).getAllByRole("button", { name: "Bearbeiten" })[0]);
    expect(screen.getByRole("dialog", { name: "Kategorie bearbeiten" })).toBeInTheDocument();
    const fileInput = screen.getByLabelText("Bilddatei für Essen auswählen");
    fireEvent.change(fileInput, {
      target: { files: [new File(["root"], "essen.png", { type: "image/png" })] },
    });
    expect(await screen.findByRole("dialog", { name: "Bildausschnitt wählen" })).toBeInTheDocument();
    expect(screen.getByLabelText("Zoom für Bildausschnitt")).toHaveAttribute("min", "1");
    expect(screen.getByLabelText("Zoom für Bildausschnitt")).toHaveValue("1.7777777777777777");
    expect(screen.getByRole("img", { name: "Ausgewähltes Bild für Essen" })).toHaveAttribute(
      "src",
      "blob:local-preview",
    );
    fireEvent.change(screen.getByLabelText("Zoom für Bildausschnitt"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Ausschnitt übernehmen" }));
    expect(await screen.findByText("Ausschnitt wurde übernommen. Du kannst das Bild jetzt hochladen.")).toBeInTheDocument();
    expect(drawImageSpy).toHaveBeenLastCalledWith(expect.anything(), 0, -7, 32, 32, 0, 0, 512, 512);
    expect(screen.queryByRole("dialog", { name: "Bildausschnitt wählen" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Bild der Kategorie Essen" })).toHaveAttribute("src", "blob:local-preview");

    fireEvent.click(screen.getAllByRole("button", { name: "Bild hochladen" })[0]);
    expect(await screen.findByText("Bild wurde hochgeladen.")).toBeInTheDocument();
    expect(uploadBodies[0]).toBeInstanceOf(FormData);
    expect((uploadBodies[0] as FormData).get("image")).toMatchObject({
      name: "essen-ausschnitt.webp",
      type: "image/webp",
    });
    expect(screen.getAllByRole("img", { name: "Bild der Kategorie Essen" })).toHaveLength(3);
    screen.getAllByRole("img", { name: "Bild der Kategorie Essen" }).forEach((image) => {
      expect(image).toHaveAttribute("src", "/api/v1/categories/1/image?v=1");
    });

    fireEvent.change(fileInput, {
      target: { files: [new File(["root-replaced"], "essen.webp", { type: "image/webp" })] },
    });
    expect(await screen.findByRole("dialog", { name: "Bildausschnitt wählen" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ausschnitt übernehmen" }));
    await screen.findByText("Ausschnitt wurde übernommen. Du kannst das Bild jetzt hochladen.");
    fireEvent.click(screen.getByRole("button", { name: "Bild ersetzen" }));
    expect(await screen.findByText("Bild wurde ersetzt.")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "Bild der Kategorie Essen" })).toHaveLength(3);
    screen.getAllByRole("img", { name: "Bild der Kategorie Essen" }).forEach((image) => {
      expect(image).toHaveAttribute("src", "/api/v1/categories/1/image?v=2");
    });

    fireEvent.click(screen.getByRole("button", { name: "Bild entfernen" }));
    expect(screen.getByRole("dialog", { name: "Eigenes Bild entfernen?" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Bild entfernen" }));
    expect(await screen.findByText("Eigenes Bild wurde entfernt.")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Bild der Kategorie Essen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Bild der Kategorie Apotheke" })).not.toBeInTheDocument();
    expect(createObjectUrlSpy).toHaveBeenCalled();
    expect(revokeObjectUrlSpy).toHaveBeenCalled();
  });

  test("category image management rejects unsupported and oversized local files", async () => {
    window.history.pushState({}, "", "/settings/categories");
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/categories/catalog")) {
        return jsonResponse(categoryCatalog);
      }
      if (url.includes("/categories?include_inactive=true")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: "Einstellungen" }));
    fireEvent.click(await screen.findByRole("link", { name: /Kategorien.*Ausgabenbereiche/i }));
    expect(await screen.findByRole("heading", { name: "Kategorien" })).toBeInTheDocument();
    const essenAccordion = screen.getByRole("button", { name: /Kategorie Essen/ }).closest("section");
    expect(essenAccordion).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Kategorie Essen/ }));
    fireEvent.click(within(essenAccordion!).getAllByRole("button", { name: "Bearbeiten" })[0]);
    expect(screen.getByRole("dialog", { name: "Kategorie bearbeiten" })).toBeInTheDocument();
    const fileInput = screen.getByLabelText("Bilddatei für Essen auswählen");
    fireEvent.change(fileInput, {
      target: { files: [new File(["<svg></svg>"], "bad.svg", { type: "image/svg+xml" })] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Dieses Dateiformat wird nicht unterstützt. Erlaubt sind PNG, JPG, JPEG und WEBP.",
    );

    fireEvent.change(fileInput, {
      target: { files: [new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.jpg", { type: "image/jpeg" })] },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Das ausgewählte Bild ist zu groß. Bitte verwende eine Datei mit höchstens 5 MB.",
    );
    expect(screen.getAllByRole("button", { name: "Bild hochladen" })[0]).toBeDisabled();
  });
});

describe("Expenses", () => {
  test("member can select a category, enter an amount, and save an expense", async () => {
    window.history.pushState({}, "", "/");
    let summary = activeCashSummary;
    let createPayload: { category_id: number; amount: string } | null = null;
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(summary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/expenses") && options?.method === "POST") {
        createPayload = JSON.parse(String(options.body)) as typeof createPayload;
        summary = spentCashSummary;
        return jsonResponse({ expense: essenExpense, summary }, 201);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    fireEvent.click(await screen.findByLabelText("Kategorie Essen"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getAllByText("Essen").length).toBeGreaterThan(0);
    const amountInput = screen.getByLabelText("Betrag");
    const confirmButton = screen.getByRole("button", { name: "Bestätigen" });
    const cancelButton = screen.getByRole("button", { name: "Abbrechen" });
    expect(amountInput).toBeInTheDocument();
    expect(amountInput).not.toHaveAttribute("placeholder");
    expect(amountInput.nextElementSibling).toContainElement(confirmButton);
    expect(confirmButton).toHaveTextContent("");
    expect(cancelButton).toHaveTextContent("");
    expect(confirmButton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(cancelButton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getAllByRole("button", { name: "Bestätigen" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Abbrechen" })).toHaveLength(1);
    expect(screen.queryByLabelText("Schnellbeträge")).not.toBeInTheDocument();
    const bookingDateInput = screen.getByLabelText("Buchungsdatum im Kalender auswählen") as HTMLInputElement;
    const initialBookingDate = bookingDateInput.value;
    expect(screen.getByRole("button", { name: "Einen Tag vor" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Einen Tag zurück" }));
    expect(bookingDateInput.value).not.toBe(initialBookingDate);
    expect(screen.getByRole("button", { name: "Einen Tag vor" })).not.toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Einen Tag vor" }));
    expect(bookingDateInput.value).toBe(initialBookingDate);
    fireEvent.change(screen.getByLabelText("Betrag"), { target: { value: "250,00" } });
    expect(screen.getByLabelText("Voraussichtlich verbleibend")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Bestätigen" }));

    await waitFor(() => expect(screen.getByText(/gespeichert/)).toBeInTheDocument());
    expect(createPayload).toEqual(expect.objectContaining({
      category_id: 1,
      amount: "250.00",
      note: null,
      booking_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    }));
    expect(screen.queryByText("Letzte Ausgaben")).not.toBeInTheDocument();
    expect(screen.getAllByText("Essen").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/19,750\.00/).length).toBeGreaterThan(0);
  });

  test("keeps today bookable when the active legacy period starts in the future", async () => {
    window.history.pushState({}, "", "/");
    const futurePeriod = {
      ...activeCashPeriod,
      name: "Oktober 2099",
      start_date: "2099-10-01",
      end_date: "2099-10-31",
    };
    let createPayload: { booking_date?: string } | null = null;
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) return jsonResponse(memberUser);
      if (url.endsWith("/cash-periods/current/summary")) return jsonResponse(activeCashSummary);
      if (url.endsWith("/cash-periods/current")) return jsonResponse(futurePeriod);
      if (url.endsWith("/categories")) return jsonResponse([essenCategory]);
      if (url.endsWith("/expenses") && options?.method === "POST") {
        createPayload = JSON.parse(String(options.body)) as typeof createPayload;
        return jsonResponse({ expense: essenExpense, summary: spentCashSummary }, 201);
      }
      if (url.endsWith("/health")) return healthResponse();
      return jsonResponse({});
    });

    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    fireEvent.click(await screen.findByLabelText("Kategorie Essen"));

    const input = screen.getByLabelText("Buchungsdatum im Kalender auswählen") as HTMLInputElement;
    expect(input).not.toHaveAttribute("min");
    expect(input.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    fireEvent.change(screen.getByLabelText("Betrag"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: "Bestätigen" }));

    await waitFor(() => expect(createPayload).not.toBeNull());
    expect(createPayload).toEqual(expect.objectContaining({ booking_date: input.value }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("keeps backdating available when the active period starts today", async () => {
    window.history.pushState({}, "", "/");
    const today = toLocalDateInput();
    const sameDayPeriod = {
      ...activeCashPeriod,
      name: "Heute gestartete Kasse",
      start_date: today,
    };
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) return jsonResponse(memberUser);
      if (url.endsWith("/cash-periods/current/summary")) return jsonResponse(activeCashSummary);
      if (url.endsWith("/cash-periods/current")) return jsonResponse(sameDayPeriod);
      if (url.endsWith("/categories")) return jsonResponse([essenCategory]);
      if (url.endsWith("/health")) return healthResponse();
      return jsonResponse({});
    });

    render(<App />);
    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    fireEvent.click(await screen.findByLabelText("Kategorie Essen"));

    const input = screen.getByLabelText("Buchungsdatum im Kalender auswählen") as HTMLInputElement;
    expect(input).not.toHaveAttribute("min");
    expect(input).toHaveAttribute("max", today);
    expect(screen.getByRole("button", { name: "Einen Tag zurück" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Einen Tag vor" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Einen Tag zurück" }));
    expect(input.value).not.toBe(today);
    expect(screen.getByRole("button", { name: "Einen Tag vor" })).toBeEnabled();
  });

  test("income remains bookable at zero balance and increases the preview", async () => {
    window.history.pushState({}, "", "/");
    const incomeCategory = { ...essenCategory, id: 8, name: "Gehalt", category_type: "income" as const };
    const zeroSummary: CashPeriodSummary = {
      ...activeCashSummary,
      opening_amount: "0.00",
      remaining_amount: "0.00",
    };
    const incomeSummary: CashPeriodSummary = {
      ...zeroSummary,
      income_amount: "500.00",
      remaining_amount: "500.00",
      expense_count: 1,
      active_expense_count: 1,
    };
    const incomeExpense: Expense = {
      ...essenExpense,
      id: 8,
      category: { ...essenExpense.category, id: 8, name: "Gehalt", category_type: "income" },
      amount: "500.00",
      transaction_type: "income",
    };
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) return jsonResponse(memberUser);
      if (url.endsWith("/cash-periods/current/summary")) return jsonResponse(zeroSummary);
      if (url.endsWith("/cash-periods/current")) return jsonResponse(activeCashPeriod);
      if (url.endsWith("/categories")) return jsonResponse([incomeCategory]);
      if (url.endsWith("/expenses") && options?.method === "POST") {
        return jsonResponse({ expense: incomeExpense, summary: incomeSummary }, 201);
      }
      return jsonResponse({});
    });

    render(<App />);

    const categoryButton = await screen.findByLabelText("Kategorie Gehalt");
    expect(categoryButton).not.toBeDisabled();
    fireEvent.click(categoryButton);
    expect(await screen.findByRole("dialog", { name: "Einnahme eintragen" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Betrag"), { target: { value: "500" } });
    expect(screen.getAllByText(/500\.00/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Bestätigen" }));

    expect(await screen.findByText(/Einnahme über/)).toBeInTheDocument();
  });

  test("root category with subcategories opens subcategory selection before amount dialog", async () => {
    window.history.pushState({}, "", "/");
    let summary = activeCashSummary;
    let createPayload: { category_id: number; amount: string } | null = null;
    const apothekeExpense: Expense = {
      ...essenExpense,
      id: 4,
      category: {
        id: apothekeCategory.id,
        name: apothekeCategory.name,
        icon_key: "pill",
        color_key: "red",
        parent_category_id: essenCategory.id,
        category_type: "expense",
      },
    };
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(summary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory, apothekeCategory]);
      }
      if (url.endsWith("/expenses") && options?.method === "POST") {
        createPayload = JSON.parse(String(options.body)) as typeof createPayload;
        summary = spentCashSummary;
        return jsonResponse({ expense: apothekeExpense, summary }, 201);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    fireEvent.click(await screen.findByLabelText("Kategorie Essen"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByLabelText("Betrag")).not.toBeInTheDocument();

    const subcategoryTile = screen.getByLabelText("Kategorie Apotheke");
    expect(subcategoryTile).toHaveClass("category-tile--selection");
    expect(within(subcategoryTile).queryByText("Ausgabe")).not.toBeInTheDocument();
    expect(within(subcategoryTile).getByLabelText("Kategorieart: Ausgabe")).toHaveClass("category-type-badge--dot-only");
    fireEvent.click(subcategoryTile);
    expect(await screen.findByLabelText("Betrag")).toBeInTheDocument();
    expect(screen.getByText("Oberkategorie")).toBeInTheDocument();
    expect(screen.getByText("Unterkategorie")).toBeInTheDocument();
    expect(screen.getAllByText("Essen").length).toBeGreaterThan(0);
    expect(screen.getByText("Apotheke")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Betrag"), { target: { value: "25,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Bestätigen" }));

    expect(await screen.findByText(/Essen > Apotheke gespeichert/)).toBeInTheDocument();
    expect(createPayload).toEqual(expect.objectContaining({
      category_id: apothekeCategory.id,
      amount: "25.00",
      note: null,
      booking_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    }));
  });

  test("amount entry can be cancelled directly without creating an expense", async () => {
    window.history.pushState({}, "", "/");
    let createRequests = 0;
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) return jsonResponse(memberUser);
      if (url.endsWith("/cash-periods/current/summary")) return jsonResponse(activeCashSummary);
      if (url.endsWith("/cash-periods/current")) return jsonResponse(activeCashPeriod);
      if (url.endsWith("/categories")) return jsonResponse([essenCategory]);
      if (url.endsWith("/expenses") && options?.method === "POST") {
        createRequests += 1;
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByLabelText("Kategorie Essen"));
    expect(await screen.findByLabelText("Betrag")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Betrag"), { target: { value: "25,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));

    expect(screen.queryByLabelText("Betrag")).not.toBeInTheDocument();
    expect(createRequests).toBe(0);
  });

  test("category tiles are not bookable without an active remaining amount", async () => {
    window.history.pushState({}, "", "/");
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current") || url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(
          { detail: { code: "no_active_cash_period", message: "Es ist keine Kasse geöffnet." } },
          404,
        );
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.includes("/expenses/current")) {
        return jsonResponse([], 404);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    const category = await screen.findByLabelText("Kategorie Essen");
    expect(category).toBeDisabled();
    fireEvent.click(category);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  test("home page does not load or show recent expenses", async () => {
    window.history.pushState({}, "", "/");
    let expenseCalls = 0;
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(spentCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.includes("/expenses/current")) {
        expenseCalls += 1;
        return jsonResponse([adminExpense, essenExpense]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    expect(await screen.findByText("Kategorien")).toBeInTheDocument();
    expect(screen.queryByText("Letzte Ausgaben")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buchung entfernen" })).not.toBeInTheDocument();
    expect(screen.queryByText("Nuam /")).not.toBeInTheDocument();
    expect(expenseCalls).toBe(0);
  });

  test("visible home page refreshes cash summary silently", async () => {
    window.history.pushState({}, "", "/");
    let summaryCalls = 0;
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        summaryCalls += 1;
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.includes("/expenses/current")) {
        throw new Error("Home page should not request recent expenses.");
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    expect(await screen.findByText("Kategorien")).toBeInTheDocument();
    expect(summaryCalls).toBeGreaterThan(0);
    document.dispatchEvent(new Event("visibilitychange"));

    await waitFor(() => expect(summaryCalls).toBeGreaterThan(1));
  });
});

describe("Overview", () => {
  test("member can open overview and filter expenses by category and user", async () => {
    const expenseUrls: string[] = [];
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/overview/current")) {
        return jsonResponse(currentOverview);
      }
      if (url.includes("/overview/cash-periods/1/expenses")) {
        expenseUrls.push(url);
        return jsonResponse(overviewPage([overviewExpense]));
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory, bankCategory]);
      }
      if (url.includes("/expenses/current")) {
        return jsonResponse([]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Übersicht/i }));

    expect(await screen.findByRole("heading", { name: "Übersicht" })).toBeInTheDocument();
    expect(screen.getByText("Juli 2026")).toBeInTheDocument();
    expect(screen.getAllByText(/19,600\.00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/400\.00/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/62\.50/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("Buchungszeitraum")).not.toBeInTheDocument();
    expect(screen.queryByText("Mit stornierten")).not.toBeInTheDocument();
    expect(screen.queryByText(/storniert/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Inklusive stornierter")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Buchungen filtern nach Kategorie Essen" }));
    await waitFor(() => expect(expenseUrls.some((url) => url.includes("category_id=1"))).toBe(true));
    expect(screen.getByRole("button", { name: "Kategorie: Essen" })).toBeInTheDocument();

    fireEvent.click(screen.getAllByText("Nuam")[0]);
    await waitFor(() => expect(expenseUrls.some((url) => url.includes("created_by_user_id=2"))).toBe(true));
    expect(screen.getByRole("button", { name: "Benutzer: Nuam" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Alle Filter zurücksetzen" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Kategorie: Essen" })).not.toBeInTheDocument());
  });

  test("admin can select historical periods and include voided expenses", async () => {
    const expenseUrls: string[] = [];
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/cash-periods")) {
        return jsonResponse([activeCashPeriod, closedCashPeriod]);
      }
      if (url.endsWith("/overview/current")) {
        return jsonResponse(currentOverview);
      }
      if (url.endsWith("/overview/cash-periods/2")) {
        return jsonResponse(closedOverview);
      }
      if (url.includes("/overview/cash-periods/1/expenses")) {
        expenseUrls.push(url);
        return jsonResponse(overviewPage([overviewExpense]));
      }
      if (url.includes("/overview/cash-periods/2/expenses")) {
        expenseUrls.push(url);
        return jsonResponse(overviewPage([voidedOverviewExpense]));
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Übersicht/i }));
    expect(await screen.findByLabelText("Buchungszeitraum")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Buchungszeitraum"), { target: { value: "2" } });
    expect(await screen.findByText("Juni 2026")).toBeInTheDocument();
    expect(screen.getByText("Abgeschlossen")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "all" } });
    fireEvent.click(screen.getByRole("button", { name: "Ergebnisse anzeigen" }));
    await waitFor(() => expect(expenseUrls.some((url) => url.includes("include_voided=true"))).toBe(true));
    expect(await screen.findByText("Storniert")).toBeInTheDocument();
    expect(screen.getByText(/Doppelt/)).toBeInTheDocument();
  });

  test("overview validates custom date range and supports loading more expenses", async () => {
    const expenseUrls: string[] = [];
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/overview/current")) {
        return jsonResponse(currentOverview);
      }
      if (url.includes("/overview/cash-periods/1/expenses")) {
        expenseUrls.push(url);
        const isSecondPage = url.includes("offset=20");
        return jsonResponse(
          isSecondPage
            ? { ...overviewPage([{ ...overviewExpense, id: 13, amount: "75.00" }]), offset: 20, has_more: false }
            : overviewPage([overviewExpense], true),
        );
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.includes("/expenses/current")) {
        return jsonResponse([]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Übersicht/i }));
    expect(await screen.findByText("Weitere Buchungen laden")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Weitere Buchungen laden" }));
    await waitFor(() => expect(expenseUrls.some((url) => url.includes("offset=20"))).toBe(true));
    expect(await screen.findByText(/75\.00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.change(screen.getByLabelText("Zeitraum"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Von"), { target: { value: "2026-07-10" } });
    fireEvent.change(screen.getByLabelText("Bis"), { target: { value: "2026-07-01" } });

    expect(await screen.findByRole("alert")).toHaveTextContent("Das Ende darf nicht vor dem Beginn liegen.");
  });
});

describe("Cash periods", () => {
  test("shows active cash period summary on the home page", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      if (url.endsWith("/health")) {
        return healthResponse();
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    expect(await screen.findByText("Kassenstand")).toBeInTheDocument();
    expect(screen.getByText(/Zeitraum · Juli 2026/)).toBeInTheDocument();
    expect(screen.getAllByText(/20,000\.00/).length).toBeGreaterThan(0);
    expect(screen.queryByText("Ausgaben")).not.toBeInTheDocument();
    expect(screen.queryByText("Beginn: 1.7.2026")).not.toBeInTheDocument();
  });

  test("shows no active cash period state with admin action only for admins", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/cash-periods/current") || url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(
          { detail: { code: "no_active_cash_period", message: "Es ist keine Kasse geöffnet." } },
          404,
        );
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: /Start/i }));
    expect(await screen.findByText("Für diese Kasse ist kein Buchungszeitraum geöffnet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kassenverwaltung öffnen" })).toBeInTheDocument();
  });

  test("member does not see cash period administration", async () => {
    mockFetch((url) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(memberUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: "Einstellungen" }));
    expect(await screen.findByRole("heading", { name: "Einstellungen" })).toBeInTheDocument();
    expect(screen.queryByText("Administration")).not.toBeInTheDocument();
  });

  test("admin can edit an active cash period", async () => {
    let cashPeriods: CashPeriod[] = [activeCashPeriod];
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/cash-periods") && options?.method === "GET") {
        return jsonResponse(cashPeriods);
      }
      if (url.includes("/cash-periods/1") && options?.method === "PATCH") {
        const patch = JSON.parse(String(options.body)) as Partial<typeof activeCashPeriod>;
        cashPeriods = cashPeriods.map((item) => item.id === 1 ? { ...item, ...patch } : item);
        return jsonResponse(cashPeriods.find((item) => item.id === 1));
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    window.history.pushState({}, "", "/settings/cash-periods");
    window.dispatchEvent(new PopStateEvent("popstate"));
    render(<App />);

    expect(await screen.findByRole("heading", { level: 1, name: "Nuam Kasse" })).toBeInTheDocument();
    expect(screen.queryByText("Löschen")).not.toBeInTheDocument();

    const julyCard = screen.getByText("Juli 2026").closest(".app-card");
    expect(julyCard).not.toBeNull();
    fireEvent.click(within(julyCard as HTMLElement).getByRole("button", { name: "Zeitraum bearbeiten" }));
    fireEvent.change(screen.getByLabelText("Name des Buchungszeitraums"), { target: { value: "Juli korrigiert" } });
    fireEvent.change(screen.getByLabelText("Ausgangsbetrag"), { target: { value: "25000.50" } });
    fireEvent.click(screen.getByRole("button", { name: "Zeitraum speichern" }));
    expect(await screen.findByText("Buchungszeitraum wurde aktualisiert.")).toBeInTheDocument();
    expect(screen.getByText("Juli korrigiert")).toBeInTheDocument();
  });

  test("admin can close an active cash period and start the next period", async () => {
    let cashPeriods: CashPeriod[] = [activeCashPeriod];
    let currentCashPeriod = activeCashPeriod;
    let currentCashSummary = activeCashSummary;
    let categoryCalls = 0;
    const configuredCategories = [
      {
        ...bankCategory,
        sort_order: 1,
        has_custom_image: true,
        image_url: "/api/v1/categories/2/image?v=stable",
        image_updated_at: "2026-06-29T12:00:00Z",
      },
      { ...essenCategory, sort_order: 2 },
      apothekeCategory,
    ];
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(currentCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(currentCashPeriod);
      }
      if (url.endsWith("/cash-periods") && options?.method === "GET") {
        return jsonResponse(cashPeriods);
      }
      if (url.includes("/cash-periods/1/close") && options?.method === "POST") {
        const closedPeriod = { ...closedCashPeriod, id: 1, name: "Juli 2026" };
        cashPeriods = [closedPeriod];
        return jsonResponse({
          closed_period: closedPeriod,
          summary: { ...spentCashSummary, status: "closed" },
        });
      }
      if (url.endsWith("/cash-periods/start") && options?.method === "POST") {
        const newPeriod = { ...activeCashPeriod, id: 3, name: "August 2026", opening_amount: "19875.00", start_date: "2026-08-01" };
        cashPeriods = [newPeriod, ...cashPeriods];
        currentCashPeriod = newPeriod;
        currentCashSummary = { ...activeCashSummary, cash_period_id: newPeriod.id, name: newPeriod.name, opening_amount: newPeriod.opening_amount, remaining_amount: newPeriod.opening_amount };
        return jsonResponse(newPeriod, 201);
      }
      if (url.endsWith("/categories")) {
        categoryCalls += 1;
        return jsonResponse(configuredCategories);
      }
      return jsonResponse({});
    });

    window.history.pushState({}, "", "/");
    render(<App />);

    fireEvent.click(await screen.findByRole("link", { name: "Start" }));
    expect(await screen.findByLabelText("Kategorie Bank")).toHaveAttribute("data-has-custom-image", "true");
    expect(screen.queryByRole("link", { name: "Kasse abschließen" })).not.toBeInTheDocument();
    expect(screen.getByAltText("Bild der Kategorie Bank")).toHaveAttribute(
      "src",
      "/api/v1/categories/2/image?v=stable",
    );
    expect(screen.getAllByRole("button", { name: /^Kategorie / }).map((button) => button.getAttribute("aria-label"))).toEqual([
      "Kategorie Bank",
      "Kategorie Essen",
    ]);

    window.history.pushState({}, "", "/settings/cash-periods");
    window.dispatchEvent(new PopStateEvent("popstate"));
    fireEvent.click(await screen.findByRole("button", { name: "Kasse schließen" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Kasse jetzt schließen" }));

    expect(await screen.findByText(/Kasse geschlossen.*Endbestand/)).toBeInTheDocument();
    expect(screen.getByText("Abgeschlossen")).toBeInTheDocument();
    expect(screen.getByText("Juli 2026")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Kasse wieder öffnen" }));
    expect(await screen.findByText(/Kasse wurde mit.*Anfangsbestand wieder geöffnet/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Start" }));
    await waitFor(() => expect(categoryCalls).toBe(2));
    expect(screen.getAllByRole("button", { name: /^Kategorie / }).map((button) => button.getAttribute("aria-label"))).toEqual([
      "Kategorie Bank",
      "Kategorie Essen",
    ]);
    expect(screen.getByLabelText("Kategorie Bank")).toHaveAttribute("data-has-custom-image", "true");
    expect(screen.getByAltText("Bild der Kategorie Bank")).toHaveAttribute(
      "src",
      "/api/v1/categories/2/image?v=stable",
    );
  });

  test("create form shows validation and conflict errors", async () => {
    mockFetch((url, options) => {
      if (url.endsWith("/auth/me")) {
        return jsonResponse(adminUser);
      }
      if (url.endsWith("/cash-periods/current/summary")) {
        return jsonResponse(activeCashSummary);
      }
      if (url.endsWith("/cash-periods/current")) {
        return jsonResponse(activeCashPeriod);
      }
      if (url.endsWith("/cash-periods") && options?.method === "GET") {
        return jsonResponse([]);
      }
      if (url.endsWith("/cash-periods") && options?.method === "POST") {
        return jsonResponse(
          { detail: { code: "active_cash_period_exists", message: "Es ist bereits eine Kasse geöffnet." } },
          409,
        );
      }
      if (url.endsWith("/categories")) {
        return jsonResponse([essenCategory]);
      }
      return jsonResponse({});
    });

    window.history.pushState({}, "", "/settings/cash-periods");
    window.dispatchEvent(new PopStateEvent("popstate"));
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "Neu" }));
    fireEvent.change(await screen.findByLabelText("Name des Buchungszeitraums"), { target: { value: "August 2026" } });
    fireEvent.change(screen.getByLabelText("Ausgangsbetrag"), { target: { value: "21000.00" } });
    fireEvent.change(screen.getByLabelText("Beginn"), { target: { value: "2026-08-01" } });
    fireEvent.change(screen.getByLabelText("Ende optional"), { target: { value: "2026-07-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Kasse öffnen" }));
    expect(await screen.findByText("Das Ende darf nicht vor dem Beginn liegen.")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Ende optional"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Kasse öffnen" }));
    expect(await screen.findByText("Es ist bereits eine Kasse geöffnet.")).toBeInTheDocument();
  });
});
