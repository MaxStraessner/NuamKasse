import { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import { useAuth } from "../app/AuthContext";
import { useCategoryNameDisplay } from "../app/CategoryNameDisplayContext";
import { useDisplayMode } from "../app/DisplayModeContext";
import { AppCard } from "../components/AppCard";
import { AppDialog } from "../components/AppDialog";
import { BookingDatePicker } from "../components/BookingDatePicker";
import { CategoryNameLabels } from "../components/CategoryNameLabels";
import { CategoryTile } from "../components/CategoryTile";
import { CategoryTypeBadge } from "../components/CategoryTypeBadge";
import { MetricTile } from "../components/MetricTile";
import { PageContainer } from "../components/PageContainer";
import { PageHeader } from "../components/PageHeader";
import { ApiError } from "../services/apiClient";
import { listCashPeriods } from "../services/cashPeriodsApi";
import { getCategories } from "../services/categoriesApi";
import { formatCategoryChoice, getVisibleCategoryNames } from "../services/categoryNames";
import { getCategoryPath } from "../services/categoryTree";
import { formatBookingDate, toLocalDateInput } from "../services/dateTime";
import { updateExpense, voidExpense } from "../services/expensesApi";
import { decimalStringToMinorUnits, formatThaiBaht, normalizeMoneyInput } from "../services/money";
import {
  getCashPeriodExpenses,
  getCashPeriodOverview,
  getCurrentOverview,
} from "../services/overviewApi";
import type { CashPeriod } from "../types/cashPeriod";
import type { Category } from "../types/category";
import type {
  CashPeriodOverview,
  OverviewExpense,
  OverviewExpenseFilters,
  OverviewExpenseSort,
  PaginatedOverviewExpenses,
} from "../types/overview";

type DatePreset = "all" | "today" | "last7" | "custom";
type StatusFilter = "active" | "all";

type OverviewFilters = {
  categoryId: string;
  userId: string;
  datePreset: DatePreset;
  dateFrom: string;
  dateTo: string;
  status: StatusFilter;
  sort: OverviewExpenseSort;
};

const defaultFilters: OverviewFilters = {
  categoryId: "",
  userId: "",
  datePreset: "all",
  dateFrom: "",
  dateTo: "",
  status: "active",
  sort: "created_at_desc",
};

function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatPeriodDate(value: string): string {
  return new Date(value).toLocaleDateString("de-DE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function isNoActiveCashPeriod(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function categoryAsTile(category: CashPeriodOverview["categories"][number]) {
  return {
    name: category.category_name,
    name_thai: category.category_name_thai,
    icon_key: category.icon_key,
    color_key: category.color_key,
    category_type: category.category_type,
    image_url: category.image_url,
  };
}

function consumptionPercent(openingAmount: string, spentAmount: string): number {
  const opening = decimalStringToMinorUnits(openingAmount) ?? 0;
  const spent = decimalStringToMinorUnits(spentAmount) ?? 0;
  if (opening <= 0 || spent <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, (spent / opening) * 100));
}

function formatExpenseCount(count: number): string {
  return `${count} ${count === 1 ? "Buchung" : "Buchungen"}`;
}

export function OverviewPage() {
  const { user } = useAuth();
  const { visibility } = useCategoryNameDisplay();
  const { resolvedMode } = useDisplayMode();
  const isAdmin = user?.cashbook_role === "admin";
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPeriodId = Number(searchParams.get("period"));
  const [overview, setOverview] = useState<CashPeriodOverview | null>(null);
  const [periods, setPeriods] = useState<CashPeriod[]>([]);
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | null>(
    Number.isInteger(requestedPeriodId) && requestedPeriodId > 0 ? requestedPeriodId : null,
  );
  const [filters, setFilters] = useState<OverviewFilters>(defaultFilters);
  const [expensesPage, setExpensesPage] = useState<PaginatedOverviewExpenses | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState(true);
  const [isLoadingExpenses, setIsLoadingExpenses] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [filterError, setFilterError] = useState<string | null>(null);
  const [hasNoActivePeriod, setHasNoActivePeriod] = useState(false);
  const [voidingExpenseId, setVoidingExpenseId] = useState<number | null>(null);
  const [voidTarget, setVoidTarget] = useState<OverviewExpense | null>(null);
  const [editTarget, setEditTarget] = useState<OverviewExpense | null>(null);
  const [editCategories, setEditCategories] = useState<Category[]>([]);
  const [editAmount, setEditAmount] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editBookingDate, setEditBookingDate] = useState(toLocalDateInput);
  const [editError, setEditError] = useState<string | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);

  const cashPeriod = overview?.summary?.cash_period ?? null;
  const percentSpent = overview?.summary
    ? consumptionPercent(overview.summary.opening_amount, overview.summary.spent_amount)
    : 0;
  const today = toLocalDateInput();
  const editMaxDate = cashPeriod?.end_date && cashPeriod.end_date < today
    ? cashPeriod.end_date
    : today;

  const periodOptions = useMemo(() => {
    const byId = new Map<number, CashPeriod>();
    const safePeriods = Array.isArray(periods) ? periods : [];
    safePeriods.forEach((period) => byId.set(period.id, period));
    return Array.from(byId.values()).sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "active" ? -1 : 1;
      }
      return b.start_date.localeCompare(a.start_date);
    });
  }, [periods]);

  function buildExpenseFilters(offset = 0, limit = 20): OverviewExpenseFilters | null {
    setFilterError(null);
    let dateFrom: string | undefined;
    let dateTo: string | undefined;
    const today = new Date();

    if (filters.datePreset === "today") {
      dateFrom = toDateInput(today);
      dateTo = dateFrom;
    } else if (filters.datePreset === "last7") {
      const start = new Date(today);
      start.setDate(today.getDate() - 6);
      dateFrom = toDateInput(start);
      dateTo = toDateInput(today);
    } else if (filters.datePreset === "custom") {
      dateFrom = filters.dateFrom || undefined;
      dateTo = filters.dateTo || undefined;
      if (dateFrom && dateTo && dateTo < dateFrom) {
        setFilterError("Das Ende darf nicht vor dem Beginn liegen.");
        return null;
      }
    }

    return {
      category_id: filters.categoryId ? Number(filters.categoryId) : undefined,
      created_by_user_id: filters.userId ? Number(filters.userId) : undefined,
      date_from: dateFrom,
      date_to: dateTo,
      include_voided: isAdmin && filters.status === "all",
      limit,
      offset,
      sort: filters.sort,
    };
  }

  async function loadPeriods() {
    try {
      const nextPeriods = await listCashPeriods();
      setPeriods(Array.isArray(nextPeriods) ? nextPeriods : []);
    } catch {
      // The main overview still carries the page if the archive list is temporarily unavailable.
    }
  }

  async function loadOverview(silent = false) {
    if (!silent) {
      setIsLoadingOverview(true);
    }
    try {
      const nextOverview = selectedPeriodId
        ? await getCashPeriodOverview(selectedPeriodId)
        : await getCurrentOverview();
      setOverview(nextOverview);
      setHasNoActivePeriod(false);
      setOverviewError(null);
    } catch (err) {
      setOverview(null);
      setExpensesPage(null);
      if (isNoActiveCashPeriod(err)) {
        setHasNoActivePeriod(true);
        setOverviewError(null);
      } else if (!silent) {
        setOverviewError(err instanceof Error ? err.message : "Übersicht konnte nicht geladen werden.");
      }
    } finally {
      if (!silent) {
        setIsLoadingOverview(false);
      }
    }
  }

  async function loadExpenses(offset = 0, append = false, silent = false) {
    if (!cashPeriod) {
      return;
    }
    const query = buildExpenseFilters(offset);
    if (!query) {
      return;
    }
    if (append) {
      setIsLoadingMore(true);
    } else if (!silent) {
      setIsLoadingExpenses(true);
    }
    try {
      const page = await getCashPeriodExpenses(cashPeriod.id, query);
      setExpensesPage((current) => {
        if (!append || !current) {
          return page;
        }
        const seen = new Set(current.items.map((item) => item.id));
        return {
          ...page,
          items: [...current.items, ...page.items.filter((item) => !seen.has(item.id))],
        };
      });
      setExpenseError(null);
    } catch (err) {
      if (!silent) {
        setExpenseError(err instanceof Error ? err.message : "Buchungen konnten nicht geladen werden.");
      }
    } finally {
      setIsLoadingExpenses(false);
      setIsLoadingMore(false);
    }
  }

  async function refreshVisibleData(silent = true) {
    await loadOverview(silent);
    if (cashPeriod) {
      await loadExpenses(0, false, silent);
    }
  }

  useEffect(() => {
    void loadPeriods();
  }, [isAdmin]);

  useEffect(() => {
    const nextPeriodId = Number.isInteger(requestedPeriodId) && requestedPeriodId > 0
      ? requestedPeriodId
      : null;
    setSelectedPeriodId((current) => (current === nextPeriodId ? current : nextPeriodId));
  }, [requestedPeriodId]);

  useEffect(() => {
    void loadOverview(false);
  }, [selectedPeriodId]);

  useEffect(() => {
    if (cashPeriod) {
      void loadExpenses(0, false, false);
    }
  }, [
    cashPeriod?.id,
    filters.categoryId,
    filters.userId,
    filters.datePreset,
    filters.dateFrom,
    filters.dateTo,
    filters.status,
    filters.sort,
  ]);

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === "visible" && cashPeriod?.status === "active") {
        void refreshVisibleData(true);
      }
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible" && cashPeriod?.status === "active") {
        void refreshVisibleData(true);
      }
    }, 15000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [cashPeriod?.id, cashPeriod?.status, filters]);

  function resetFilters() {
    setFilters(defaultFilters);
  }

  function selectPeriod(value: string) {
    const nextPeriodId = value ? Number(value) : null;
    setSelectedPeriodId(nextPeriodId);
    setSearchParams(nextPeriodId ? { period: String(nextPeriodId) } : {}, { replace: true });
    resetFilters();
    setExpensesPage(null);
  }

  function selectCategory(categoryId: number) {
    setFilters((current) => ({ ...current, categoryId: String(categoryId) }));
  }

  function selectUser(userId: number) {
    setFilters((current) => ({ ...current, userId: String(userId) }));
  }

  async function handleVoidExpense(expense: OverviewExpense) {
    setVoidingExpenseId(expense.id);
    try {
      await voidExpense(expense.id);
      setVoidTarget(null);
      await loadOverview(true);
      await loadExpenses(0, false, true);
    } catch (err) {
      setExpenseError(err instanceof Error ? err.message : "Buchung konnte nicht storniert werden.");
    } finally {
      setVoidingExpenseId(null);
    }
  }

  async function openEditExpense(expense: OverviewExpense) {
    setEditTarget(expense);
    setEditAmount(expense.amount);
    setEditCategoryId(String(expense.category.id));
    setEditNote(expense.note ?? "");
    setEditBookingDate(expense.booking_date || expense.created_at.slice(0, 10));
    setEditError(null);
    if (editCategories.length === 0) {
      try {
        setEditCategories(await getCategories(true));
      } catch (err) {
        setEditError(err instanceof Error ? err.message : "Kategorien konnten nicht geladen werden.");
      }
    }
  }

  async function handleUpdateExpense() {
    if (!editTarget) {
      return;
    }
    const amountMinor = decimalStringToMinorUnits(editAmount);
    if (amountMinor === null || amountMinor <= 0) {
      setEditError("Bitte einen gültigen Betrag größer als null eingeben.");
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);
    try {
      await updateExpense(editTarget.id, {
        category_id: Number(editCategoryId),
        amount: normalizeMoneyInput(editAmount),
        note: editNote.trim() || null,
        booking_date: editBookingDate,
      });
      setEditTarget(null);
      await loadOverview(true);
      await loadExpenses(0, false, true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Buchung konnte nicht gespeichert werden.");
    } finally {
      setIsSavingEdit(false);
    }
  }

  const overviewCategories = Array.isArray(overview?.categories) ? overview.categories : [];
  const displayedCategories = showAllCategories ? overviewCategories : overviewCategories.slice(0, 5);
  const overviewUsers = Array.isArray(overview?.users) ? overview.users : [];
  const selectedCategory = overviewCategories.find((category) => String(category.category_id) === filters.categoryId);
  const selectedCategoryNames = selectedCategory && getVisibleCategoryNames(categoryAsTile(selectedCategory), visibility);
  const selectedCategoryLabel = selectedCategoryNames?.german ?? selectedCategoryNames?.thai;
  const selectedUser = overviewUsers.find((summaryUser) => String(summaryUser.user_id) === filters.userId);
  const hasActiveFilters = Boolean(
    filters.categoryId || filters.userId || filters.datePreset !== "all" || filters.status !== "active" || filters.sort !== "created_at_desc",
  );
  const editCategoryOptions = useMemo(() => {
    const activeParentIds = new Set(
      editCategories
        .filter((category) => category.is_active && category.parent_category_id !== null)
        .map((category) => category.parent_category_id),
    );
    return editCategories.filter((category) => (
      category.id === editTarget?.category.id
      || (category.is_active && !activeParentIds.has(category.id))
    ));
  }, [editCategories, editTarget?.category.id]);

  function canVoidExpense(expense: OverviewExpense): boolean {
    return Boolean(
      cashPeriod?.status === "active"
      && !expense.is_voided
      && (isAdmin || user?.id === expense.created_by.id),
    );
  }

  function canEditExpense(expense: OverviewExpense): boolean {
    return canVoidExpense(expense);
  }

  function renderEditDialog() {
    return (
      <AppDialog
        description="Passe die Buchungsdaten an. Abbrechen lässt die ursprüngliche Buchung unverändert."
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        preventClose={isSavingEdit}
        title="Buchung bearbeiten"
      >
        {editTarget && cashPeriod ? (
          <form className="stack-form" onSubmit={(event) => { event.preventDefault(); void handleUpdateExpense(); }}>
            <label className="form-field">
              <span>Betrag</span>
              <input
                inputMode="decimal"
                onChange={(event) => setEditAmount(event.target.value.replace(/[^\d,.]/g, ""))}
                required
                value={editAmount}
              />
            </label>
            <label className="form-field">
              <span>Kategorie</span>
              <select onChange={(event) => setEditCategoryId(event.target.value)} required value={editCategoryId}>
                {editCategoryOptions.length > 0
                  ? editCategoryOptions.map((category) => (
                    <option key={category.id} value={category.id}>{getCategoryPath(editCategories, category, (item) => formatCategoryChoice(item, visibility))}</option>
                  ))
                  : <option value={editTarget.category.id}>{formatCategoryChoice(editTarget.category, visibility)}</option>}
              </select>
            </label>
            <div className="booking-date-field">
              <span>Buchungsdatum</span>
              <BookingDatePicker
                disabled={isSavingEdit}
                max={editMaxDate}
                onChange={setEditBookingDate}
                value={editBookingDate}
              />
            </div>
            <label className="form-field">
              <span>Notiz optional</span>
              <input maxLength={500} onChange={(event) => setEditNote(event.target.value)} value={editNote} />
            </label>
            {editError ? <p className="form-error" role="alert">{editError}</p> : null}
            <div className="booking-edit-actions">
              <button className="primary-action" disabled={isSavingEdit || !editCategoryId} type="submit">Speichern</button>
              <button className="secondary-action" disabled={isSavingEdit} onClick={() => setEditTarget(null)} type="button">Abbrechen</button>
            </div>
          </form>
        ) : null}
      </AppDialog>
    );
  }

  if (resolvedMode === "desktop") {
    return (
      <main className="desktop-core-page desktop-bookings">
        <header className="desktop-core-header">
          <div>
            <p>Gemeinsame Kasse</p>
            <h1>Buchungen</h1>
            <span>Transaktionen prüfen, filtern und nachvollziehbar verwalten.</span>
          </div>
          {periodOptions.length > 0 ? (
            <label className="desktop-period-select">
              <span>Buchungszeitraum</span>
              <select onChange={(event) => selectPeriod(event.target.value)} value={selectedPeriodId ?? ""}>
                <option value="">Laufender Zeitraum</option>
                {periodOptions.filter((period) => period.status !== "active").map((period) => <option key={period.id} value={period.id}>{period.name}</option>)}
              </select>
            </label>
          ) : null}
        </header>

        {isLoadingOverview && !overview ? <div className="desktop-dashboard__skeleton" aria-label="Buchungen werden geladen" /> : null}
        {hasNoActivePeriod ? (
          <section className="desktop-panel desktop-dashboard__empty" aria-label="Keine aktive Kasse">
            <h2>Keine aktive Kasse</h2>
            <p>Zurzeit ist keine Kasse geöffnet.</p>
            {isAdmin ? <Link to="/cashbooks">Kassenverwaltung öffnen</Link> : null}
          </section>
        ) : null}
        {overviewError ? (
          <div className="form-error" role="alert"><p>{overviewError}</p><button className="secondary-action" onClick={() => void loadOverview(false)} type="button">Erneut laden</button></div>
        ) : null}

        {overview && cashPeriod ? (
          <>
            <section className="desktop-bookings__summary" aria-label="Kennzahlen des ausgewählten Buchungszeitraums">
              <article className="desktop-metric desktop-metric--balance"><span className="desktop-metric__label">Verbleibend</span><strong>{formatThaiBaht(overview.summary.remaining_amount, cashPeriod.currency)}</strong><small>{cashPeriod.name}</small></article>
              <article className="desktop-metric desktop-metric--income"><span className="desktop-metric__label">Einnahmen</span><strong>{formatThaiBaht(overview.summary.income_amount, cashPeriod.currency)}</strong><small>{formatExpenseCount(overview.summary.active_expense_count)}</small></article>
              <article className="desktop-metric desktop-metric--expense"><span className="desktop-metric__label">Ausgaben</span><strong>{formatThaiBaht(overview.summary.spent_amount, cashPeriod.currency)}</strong><small>{percentSpent.toFixed(2)} Prozent des Ausgangsbetrags</small></article>
              <article className="desktop-metric"><span className="desktop-metric__label">Buchungen</span><strong>{isAdmin ? overview.summary.expense_count : overview.summary.active_expense_count}</strong><small>{isAdmin ? `${overview.summary.voided_expense_count} storniert` : "Gültige Buchungen"}</small></article>
            </section>

            <section className="desktop-panel desktop-bookings__panel" aria-labelledby="desktop-bookings-title">
              <div className="desktop-panel__heading">
                <div><span>{formatPeriodDate(cashPeriod.start_date)}{cashPeriod.end_date ? ` bis ${formatPeriodDate(cashPeriod.end_date)}` : " bis heute"}</span><h2 id="desktop-bookings-title">Buchungsliste</h2></div>
                <small>{expensesPage ? `${expensesPage.total} gefunden` : "Wird geladen"}</small>
              </div>

              <div className="desktop-bookings__filters" aria-label="Buchungen filtern">
                <label><span>Kategorie</span><select onChange={(event) => setFilters((current) => ({ ...current, categoryId: event.target.value }))} value={filters.categoryId}><option value="">Alle Kategorien</option>{overviewCategories.map((category) => <option key={category.category_id} value={category.category_id}>{formatCategoryChoice(categoryAsTile(category), visibility)}</option>)}</select></label>
                <label><span>Benutzer</span><select onChange={(event) => setFilters((current) => ({ ...current, userId: event.target.value }))} value={filters.userId}><option value="">Alle Benutzer</option>{overviewUsers.map((summaryUser) => <option key={summaryUser.user_id} value={summaryUser.user_id}>{summaryUser.display_name}</option>)}</select></label>
                <label><span>Zeitraum</span><select onChange={(event) => setFilters((current) => ({ ...current, datePreset: event.target.value as DatePreset }))} value={filters.datePreset}><option value="all">Gesamter Kassenzeitraum</option><option value="today">Heute</option><option value="last7">Letzte 7 Tage</option><option value="custom">Benutzerdefiniert</option></select></label>
                {isAdmin ? <label><span>Status</span><select onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as StatusFilter }))} value={filters.status}><option value="active">Nur gültige</option><option value="all">Mit stornierten</option></select></label> : null}
                <label><span>Sortierung</span><select onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value as OverviewExpenseSort }))} value={filters.sort}><option value="created_at_desc">Neueste zuerst</option><option value="created_at_asc">Älteste zuerst</option><option value="amount_desc">Höchster Betrag</option><option value="amount_asc">Niedrigster Betrag</option></select></label>
                {hasActiveFilters ? <button className="desktop-filter-reset" onClick={resetFilters} type="button">Zurücksetzen</button> : null}
              </div>
              {filters.datePreset === "custom" ? (
                <div className="desktop-bookings__date-filters">
                  <label><span>Von</span><input max={cashPeriod.end_date ?? undefined} min={cashPeriod.start_date} onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))} type="date" value={filters.dateFrom} /></label>
                  <label><span>Bis</span><input max={cashPeriod.end_date ?? undefined} min={cashPeriod.start_date} onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))} type="date" value={filters.dateTo} /></label>
                </div>
              ) : null}
              {filterError ? <p className="form-error" role="alert">{filterError}</p> : null}
              {expenseError ? <p className="form-error" role="alert">{expenseError}</p> : null}
              {isLoadingExpenses && !expensesPage ? <div className="cash-skeleton" aria-label="Buchungen werden geladen" /> : null}
              {expensesPage && expensesPage.items.length === 0 ? <p className="empty-state">{hasActiveFilters ? "Für diese Auswahl wurden keine Buchungen gefunden." : "Noch keine Buchungen vorhanden."}</p> : null}
              {expensesPage && expensesPage.items.length > 0 ? (
                <div className="desktop-table-scroller">
                  <table className="desktop-bookings__table">
                    <thead><tr><th>Datum</th><th>Kategorie</th><th>Beschreibung</th><th>Benutzer</th><th>Typ</th><th>Betrag</th><th><span className="sr-only">Aktionen</span></th></tr></thead>
                    <tbody>
                      {expensesPage.items.map((expense) => (
                        <tr className={`${expense.transaction_type === "income" ? "desktop-bookings__row--income" : "desktop-bookings__row--expense"}${expense.is_voided ? " desktop-bookings__row--voided" : ""}`} key={expense.id}>
                          <td>{formatBookingDate(expense.booking_date || expense.created_at.slice(0, 10))}</td>
                          <td><div className="desktop-bookings__category"><CategoryTile category={expense.category} showLabel={false} size="compact" /><span><CategoryNameLabels {...getVisibleCategoryNames(expense.category, visibility)} />{expense.category.parent_category_id ? <small>Unterkategorie</small> : null}</span></div></td>
                          <td>{expense.note || "—"}{isAdmin && expense.is_voided ? <small>Storniert{expense.voided_by ? ` von ${expense.voided_by.display_name}` : ""}{expense.void_reason ? ` · ${expense.void_reason}` : ""}</small> : null}</td>
                          <td>{expense.created_by.display_name}</td>
                          <td><CategoryTypeBadge compact type={expense.transaction_type} /></td>
                          <td className={`desktop-money ${expense.transaction_type === "income" ? "desktop-money--positive" : "desktop-money--negative"}`}>{expense.transaction_type === "income" ? "+" : "−"}{formatThaiBaht(expense.amount, expense.currency)}</td>
                          <td>{expense.is_voided ? <span className="desktop-status">Storniert</span> : canEditExpense(expense) ? <div className="booking-edit-actions"><button className="link-button" onClick={() => void openEditExpense(expense)} type="button">Bearbeiten</button><button className="link-button" disabled={voidingExpenseId === expense.id} onClick={() => setVoidTarget(expense)} type="button">Stornieren</button></div> : null}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {expensesPage?.has_more ? <button className="secondary-action overview-load-more" disabled={isLoadingMore} onClick={() => void loadExpenses(expensesPage.offset + expensesPage.limit, true)} type="button">Weitere Buchungen laden</button> : null}
            </section>

            <AppDialog description="Die Buchung bleibt zur Nachvollziehbarkeit gespeichert und wird aus den Summen entfernt." isOpen={Boolean(voidTarget)} onClose={() => setVoidTarget(null)} preventClose={voidingExpenseId !== null} title="Buchung stornieren?">
              {voidTarget ? <div className="stack-form"><div className="closing-summary"><strong>{formatCategoryChoice(voidTarget.category, visibility)}</strong><span>{formatThaiBaht(voidTarget.amount, voidTarget.currency)}</span></div><button className="primary-action category-danger-action" onClick={() => void handleVoidExpense(voidTarget)} type="button">Buchung stornieren</button><button className="secondary-action" onClick={() => setVoidTarget(null)} type="button">Abbrechen</button></div> : null}
            </AppDialog>
            {renderEditDialog()}
          </>
        ) : null}
      </main>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Auswertung"
        title="Übersicht"
        action={periodOptions.length > 0 ? (
          <label className="period-select">
            <span>Buchungszeitraum</span>
            <select onChange={(event) => selectPeriod(event.target.value)} value={selectedPeriodId ?? ""}>
              <option value="">Laufender Zeitraum</option>
              {periodOptions
                .filter((period) => period.status !== "active")
                .map((period) => (
                  <option key={period.id} value={period.id}>
                    {period.name}
                  </option>
                ))}
            </select>
          </label>
        ) : null}
      />

      {isLoadingOverview && !overview ? (
        <AppCard ariaLabel="Übersicht wird geladen">
          <div className="overview-skeleton" />
        </AppCard>
      ) : null}

      {hasNoActivePeriod ? (
        <AppCard ariaLabel="Keine aktive Kasse">
          <div className="cash-empty">
            <p>Zurzeit ist keine Kasse geöffnet.</p>
            {isAdmin ? (
              <Link className="primary-link" to="/cashbooks">
                Kassenverwaltung öffnen
              </Link>
            ) : null}
          </div>
        </AppCard>
      ) : null}

      {overviewError ? (
        <div className="form-error" role="alert">
          <p>{overviewError}</p>
          <button className="secondary-action" onClick={() => void loadOverview(false)} type="button">
            Erneut laden
          </button>
        </div>
      ) : null}

      {overview && cashPeriod ? (
        <>
          <AppCard ariaLabel="Buchungszeitraum und Kassenstand">
            <div className="overview-period">
              <div>
                <span className="home-header__eyebrow">{cashPeriod.status === "active" ? "Aktiv" : "Abgeschlossen"}</span>
                <h2>{cashPeriod.name}</h2>
                <p>
                  {cashPeriod.end_date
                    ? `${formatPeriodDate(cashPeriod.start_date)} bis ${formatPeriodDate(cashPeriod.end_date)}`
                    : `Seit ${formatPeriodDate(cashPeriod.start_date)}`}
                </p>
              </div>
              <strong>{cashPeriod.currency}</strong>
            </div>
          </AppCard>

          <AppCard ariaLabel="Geldzusammenfassung">
            <div className="cash-hero">
              <span>Verbleibend</span>
              <strong>{formatThaiBaht(overview.summary.remaining_amount, cashPeriod.currency)}</strong>
              <small>{formatExpenseCount(overview.summary.active_expense_count)}</small>
            </div>
            <div className="metric-grid">
              <MetricTile
                label="Ausgegeben"
                value={formatThaiBaht(overview.summary.spent_amount, cashPeriod.currency)}
                tone="warning"
                hint={isAdmin ? `${overview.summary.voided_expense_count} storniert` : "Aktive Kasse"}
              />
              <MetricTile
                label="Eingenommen"
                value={formatThaiBaht(overview.summary.income_amount, cashPeriod.currency)}
                tone="positive"
                hint="Aktive Kasse"
              />
              <MetricTile
                label="Ausgangsbetrag"
                value={formatThaiBaht(overview.summary.opening_amount, cashPeriod.currency)}
                tone="neutral"
                hint="Bei Kassenöffnung"
              />
              <MetricTile
                label="Buchungen"
                value={String(isAdmin ? overview.summary.expense_count : overview.summary.active_expense_count)}
                tone="positive"
                hint={isAdmin ? "Inklusive stornierter" : "Gültige Buchungen"}
              />
            </div>
            <div className="overview-progress" aria-label={`${percentSpent.toFixed(2)} Prozent ausgegeben`}>
              <div className="overview-progress__track">
                <span style={{ width: `${percentSpent}%` }} />
              </div>
              <small>{percentSpent.toFixed(2)} Prozent ausgegeben</small>
            </div>
          </AppCard>

          <AppCard ariaLabel="Buchungen nach Kategorie">
            <div className="card-heading">
              <span>Buchungen nach Kategorie</span>
              <small>{overviewCategories.length ? `${overviewCategories.length} Kategorien` : "keine Buchungen"}</small>
            </div>
            {overviewCategories.length === 0 ? (
              <p className="empty-state">Noch keine Buchungen vorhanden.</p>
            ) : (
              <div className="overview-summary-list">
                {displayedCategories.map((category) => (
                  <button
                    aria-label={`Buchungen filtern nach Kategorie ${category.category_name}`}
                    className={`overview-summary-row${filters.categoryId === String(category.category_id) ? " overview-summary-row--active" : ""}`}
                    key={`${category.category_id}-${category.category_type}`}
                    onClick={() => selectCategory(category.category_id)}
                    type="button"
                  >
                    <CategoryTile category={categoryAsTile(category)} showLabel={false} size="compact" />
                    <span className="overview-summary-row__details">
                      <span><CategoryNameLabels {...getVisibleCategoryNames(categoryAsTile(category), visibility)} /></span>
                      <strong>{formatThaiBaht(category.total_amount, cashPeriod.currency)}</strong>
                      <CategoryTypeBadge compact type={category.category_type} />
                      <small>{formatExpenseCount(category.expense_count)} · {category.percentage_of_spending} Prozent</small>
                      <i style={{ width: `${Math.min(Number(category.percentage_of_spending), 100)}%` }} />
                    </span>
                  </button>
                ))}
                {overviewCategories.length > 5 ? <button className="disclosure-button" onClick={() => setShowAllCategories((value) => !value)} type="button">{showAllCategories ? "Weniger anzeigen" : `Alle ${overviewCategories.length} Kategorien anzeigen`}</button> : null}
              </div>
            )}
          </AppCard>

          <AppCard ariaLabel="Buchungen nach Benutzer">
            <div className="card-heading">
              <span>Buchungen nach Benutzer</span>
              <small>{overviewUsers.length ? `${overviewUsers.length} Benutzer` : "keine Buchungen"}</small>
            </div>
            {overviewUsers.length === 0 ? (
              <p className="empty-state">Noch keine Buchungen vorhanden.</p>
            ) : (
              <div className="overview-summary-list">
                {overviewUsers.map((summaryUser) => (
                  <button
                    className={`overview-user-row${filters.userId === String(summaryUser.user_id) ? " overview-user-row--active" : ""}`}
                    key={summaryUser.user_id}
                    onClick={() => selectUser(summaryUser.user_id)}
                    type="button"
                  >
                    <span>
                      <strong>{summaryUser.display_name}</strong>
                      <small>{formatExpenseCount(summaryUser.expense_count)} · {summaryUser.percentage_of_spending} Prozent</small>
                    </span>
                    <b>{formatThaiBaht(summaryUser.total_amount, cashPeriod.currency)}</b>
                  </button>
                ))}
              </div>
            )}
          </AppCard>

          <AppCard ariaLabel="Buchungsliste">
            <div className="card-heading">
              <div><span>Buchungen</span><small>{expensesPage ? `${expensesPage.total} gefunden` : "Wird geladen"}</small></div>
              <button className="filter-button" onClick={() => setIsFilterOpen(true)} type="button">
                <SlidersHorizontal aria-hidden="true" />
                Filter{hasActiveFilters ? " aktiv" : ""}
              </button>
            </div>
            {hasActiveFilters ? (
              <div className="filter-chips">
                {selectedCategory ? (
                  <button onClick={() => setFilters((current) => ({ ...current, categoryId: "" }))} type="button">
                    {selectedCategoryLabel ? `Kategorie: ${selectedCategoryLabel}` : "Kategoriefilter entfernen"}
                  </button>
                ) : null}
                {selectedUser ? <button onClick={() => setFilters((current) => ({ ...current, userId: "" }))} type="button">Benutzer: {selectedUser.display_name}</button> : null}
                {filters.datePreset !== "all" ? <button onClick={() => setFilters((current) => ({ ...current, datePreset: "all", dateFrom: "", dateTo: "" }))} type="button">Zeitraum</button> : null}
                {isAdmin && filters.status !== "active" ? <button onClick={() => setFilters((current) => ({ ...current, status: "active" }))} type="button">Stornierte sichtbar</button> : null}
                {filters.sort !== "created_at_desc" ? <button onClick={() => setFilters((current) => ({ ...current, sort: "created_at_desc" }))} type="button">Sortierung</button> : null}
                <button onClick={resetFilters} type="button">Alle Filter zurücksetzen</button>
              </div>
            ) : null}
            {expenseError ? <p className="form-error" role="alert">{expenseError}</p> : null}
            {isLoadingExpenses && !expensesPage ? <div className="cash-skeleton" aria-label="Buchungen werden geladen" /> : null}
            {expensesPage && expensesPage.items.length === 0 ? (
              <p className="empty-state">
                {hasActiveFilters ? "Für diese Auswahl wurden keine Buchungen gefunden." : "Noch keine Buchungen vorhanden."}
              </p>
            ) : null}
            {expensesPage && expensesPage.items.length > 0 ? (
              <div className="expense-list overview-expense-list">
                {expensesPage.items.map((expense) => {
                  return (
                    <div className={`expense-item${expense.is_voided ? " expense-item--voided" : ""}`} key={expense.id}>
                      <CategoryTile category={expense.category} showLabel={false} size="compact" />
                      <div className="expense-item__body">
                        <CategoryNameLabels {...getVisibleCategoryNames(expense.category, visibility)} />
                        <CategoryTypeBadge compact type={expense.transaction_type} />
                        <span>{expense.created_by.display_name} / {formatBookingDate(expense.booking_date || expense.created_at.slice(0, 10))}</span>
                        {isAdmin && expense.is_voided ? (
                          <small>
                            Storniert{expense.voided_by ? ` von ${expense.voided_by.display_name}` : ""}
                            {expense.void_reason ? ` / ${expense.void_reason}` : ""}
                          </small>
                        ) : null}
                      </div>
                      <div className="expense-item__amount">
                        <strong>{formatThaiBaht(expense.amount, expense.currency)}</strong>
                        {isAdmin && expense.is_voided ? <span className="status-pill">Storniert</span> : null}
                        {canEditExpense(expense) ? <div className="booking-edit-actions"><button className="link-button" onClick={() => void openEditExpense(expense)} type="button">Bearbeiten</button><button className="link-button" disabled={voidingExpenseId === expense.id} onClick={() => setVoidTarget(expense)} type="button">Buchung entfernen</button></div> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
            {expensesPage?.has_more ? (
              <button
                className="secondary-action overview-load-more"
                disabled={isLoadingMore}
                onClick={() => void loadExpenses(expensesPage.offset + expensesPage.limit, true)}
                type="button"
              >
                Weitere Buchungen laden
              </button>
            ) : null}
          </AppCard>
          <AppDialog
            description="Grenze die Buchungsliste ein. Änderungen werden sofort übernommen."
            isOpen={isFilterOpen}
            onClose={() => setIsFilterOpen(false)}
            title="Buchungen filtern"
          >
            <div className="overview-filter-sheet">
              <label><span>Kategorie</span><select onChange={(event) => setFilters((current) => ({ ...current, categoryId: event.target.value }))} value={filters.categoryId}><option value="">Alle Kategorien</option>{overviewCategories.map((category) => <option key={category.category_id} value={category.category_id}>{formatCategoryChoice(categoryAsTile(category), visibility)}</option>)}</select></label>
              <label><span>Benutzer</span><select onChange={(event) => setFilters((current) => ({ ...current, userId: event.target.value }))} value={filters.userId}><option value="">Alle Benutzer</option>{overviewUsers.map((summaryUser) => <option key={summaryUser.user_id} value={summaryUser.user_id}>{summaryUser.display_name}</option>)}</select></label>
              <label><span>Zeitraum</span><select onChange={(event) => setFilters((current) => ({ ...current, datePreset: event.target.value as DatePreset }))} value={filters.datePreset}><option value="all">Gesamter Kassenzeitraum</option><option value="today">Heute</option><option value="last7">Letzte 7 Tage</option><option value="custom">Benutzerdefiniert</option></select></label>
              {filters.datePreset === "custom" ? <div className="overview-date-row"><label><span>Von</span><input max={cashPeriod.end_date ?? undefined} min={cashPeriod.start_date} onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))} type="date" value={filters.dateFrom} /></label><label><span>Bis</span><input max={cashPeriod.end_date ?? undefined} min={cashPeriod.start_date} onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))} type="date" value={filters.dateTo} /></label></div> : null}
              {isAdmin ? <label><span>Status</span><select onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value as StatusFilter }))} value={filters.status}><option value="active">Nur gültige</option><option value="all">Mit stornierten</option></select></label> : null}
              <label><span>Sortierung</span><select onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value as OverviewExpenseSort }))} value={filters.sort}><option value="created_at_desc">Neueste zuerst</option><option value="created_at_asc">Älteste zuerst</option><option value="amount_desc">Höchster Betrag zuerst</option><option value="amount_asc">Niedrigster Betrag zuerst</option></select></label>
              {filterError ? <p className="form-error" role="alert">{filterError}</p> : null}
              <div className="action-row"><button className="primary-action" disabled={Boolean(filterError)} onClick={() => setIsFilterOpen(false)} type="button">Ergebnisse anzeigen</button>{hasActiveFilters ? <button className="secondary-action" onClick={resetFilters} type="button">Zurücksetzen</button> : null}</div>
            </div>
          </AppDialog>
          <AppDialog description="Die Buchung bleibt zur Nachvollziehbarkeit gespeichert und wird aus den Summen entfernt." isOpen={Boolean(voidTarget)} onClose={() => setVoidTarget(null)} preventClose={voidingExpenseId !== null} title="Buchung stornieren?">
            {voidTarget ? <div className="stack-form"><div className="closing-summary"><strong>{formatCategoryChoice(voidTarget.category, visibility)}</strong><span>{formatThaiBaht(voidTarget.amount, voidTarget.currency)}</span></div><button className="primary-action category-danger-action" onClick={() => void handleVoidExpense(voidTarget)} type="button">Buchung stornieren</button><button className="secondary-action" onClick={() => setVoidTarget(null)} type="button">Abbrechen</button></div> : null}
          </AppDialog>
          {renderEditDialog()}
        </>
      ) : null}
    </PageContainer>
  );
}
