import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Check, CheckCircle2, CircleAlert, Search, Wallet, X } from "lucide-react";
import { Link } from "react-router-dom";

import { useAuth } from "../app/AuthContext";
import { useCategoryNameDisplay } from "../app/CategoryNameDisplayContext";
import { useDisplayMode } from "../app/DisplayModeContext";
import { useNetworkStatus } from "../app/NetworkStatusContext";
import { AppCard } from "../components/AppCard";
import { AppDialog } from "../components/AppDialog";
import { BookingDatePicker } from "../components/BookingDatePicker";
import { CategoryNameLabels } from "../components/CategoryNameLabels";
import { CategoryVisual } from "../components/CategoryVisual";
import { CategoryTile } from "../components/CategoryTile";
import { CategoryTypeBadge, categoryTypeLabel } from "../components/CategoryTypeBadge";
import { PageContainer } from "../components/PageContainer";
import { QuickBooking } from "../components/QuickBooking";
import { ApiError } from "../services/apiClient";
import { getCurrentCashPeriod, getCurrentCashPeriodSummary } from "../services/cashPeriodsApi";
import { getCategories } from "../services/categoriesApi";
import { getVisibleCategoryNames, matchesCategoryName } from "../services/categoryNames";
import { buildCategoryTree, getActiveChildren, getCategoryPath } from "../services/categoryTree";
import { toLocalDateInput } from "../services/dateTime";
import { createExpense } from "../services/expensesApi";
import {
  decimalStringToMinorUnits,
  formatThaiBaht,
  minorUnitsToDecimalString,
  normalizeMoneyInput,
} from "../services/money";
import type { CashPeriod, CashPeriodSummary } from "../types/cashPeriod";
import type { Category } from "../types/category";

function isNoActiveCashPeriod(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export function HomePage() {
  const { status: networkStatus } = useNetworkStatus();
  const { user } = useAuth();
  const { visibility } = useCategoryNameDisplay();
  const { resolvedMode } = useDisplayMode();
  const [cashPeriod, setCashPeriod] = useState<CashPeriod | null>(null);
  const [cashSummary, setCashSummary] = useState<CashPeriodSummary | null>(null);
  const [isLoadingCashPeriod, setIsLoadingCashPeriod] = useState(true);
  const [cashPeriodError, setCashPeriodError] = useState<string | null>(null);
  const [hasNoActiveCashPeriod, setHasNoActiveCashPeriod] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [selectedRootCategory, setSelectedRootCategory] = useState<Category | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseNote, setExpenseNote] = useState("");
  const [bookingDate, setBookingDate] = useState(toLocalDateInput);
  const [subcategorySearch, setSubcategorySearch] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<{ category: Category; amount: string; text: string } | null>(null);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const hadServerOutage = useRef(false);

  useEffect(() => {
    if (!successMessage) return;
    const timeout = window.setTimeout(() => setSuccessMessage(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [successMessage]);

  const remainingMinorUnits = decimalStringToMinorUnits(cashSummary?.remaining_amount ?? "") ?? 0;
  const enteredMinorUnits = decimalStringToMinorUnits(expenseAmount);
  const canUseServer = networkStatus.isOnline && networkStatus.isServerReachable;
  const canStartBooking = Boolean(cashPeriod && cashSummary && !hasNoActiveCashPeriod && canUseServer);
  const categoryTree = useMemo(() => buildCategoryTree(categories), [categories]);
  const rootCategories = categoryTree.filter((category) => category.is_active);
  const selectedRootChildren = selectedRootCategory ? getActiveChildren(categories, selectedRootCategory.id) : [];
  const visibleRootChildren = selectedRootChildren.filter((category) =>
    matchesCategoryName(category, subcategorySearch),
  );
  const selectedParentCategory = selectedCategory?.parent_category_id
    ? categories.find((category) => category.id === selectedCategory.parent_category_id) ?? selectedRootCategory
    : null;
  const selectedRootNames = selectedRootCategory && getVisibleCategoryNames(selectedRootCategory, visibility);
  const selectedParentNames = selectedParentCategory && getVisibleCategoryNames(selectedParentCategory, visibility);
  const selectedNames = selectedCategory && getVisibleCategoryNames(selectedCategory, visibility);
  const bookingPathGerman = [selectedParentNames?.german, selectedNames?.german].filter(Boolean).join(" > ");
  const bookingPathThai = [selectedParentNames?.thai, selectedNames?.thai].filter(Boolean).join(" › ");
  const selectedCategoryType = selectedParentCategory?.category_type ?? selectedCategory?.category_type ?? "expense";
  const isIncomeBooking = selectedCategoryType === "income";
  const canBookCategory = (category: Category) => canStartBooking
    && (category.category_type === "income" || remainingMinorUnits > 0);
  const today = toLocalDateInput();

  async function loadCashPeriod(silent = false) {
    if (!silent) {
      setIsLoadingCashPeriod(true);
    }
    try {
      const [current, summary] = await Promise.all([
        getCurrentCashPeriod(),
        getCurrentCashPeriodSummary(),
      ]);
      setCashPeriod(current);
      setCashSummary(summary);
      setHasNoActiveCashPeriod(false);
      setCashPeriodError(null);
    } catch (err) {
      setCashPeriod(null);
      setCashSummary(null);
      if (isNoActiveCashPeriod(err)) {
        setHasNoActiveCashPeriod(true);
        setCashPeriodError(null);
      } else {
        setHasNoActiveCashPeriod(false);
        setCashPeriodError(err instanceof ApiError && err.status === 403
          ? "Kein Zugriff auf diese Kasse oder den laufenden Zeitraum. Bitte prüfe die Freigabe."
          : "Aktive Kasse konnte nicht geladen werden.");
      }
    } finally {
      if (!silent) {
        setIsLoadingCashPeriod(false);
      }
    }
  }

  async function loadCategories() {
    setIsLoadingCategories(true);
    try {
      setCategories(await getCategories());
      setCategoryError(null);
    } catch {
      setCategoryError("Kategorien konnten nicht geladen werden.");
    } finally {
      setIsLoadingCategories(false);
    }
  }

  async function refreshCashPeriod(silent = true) {
    await loadCashPeriod(silent);
  }

  useEffect(() => {
    void loadCashPeriod();
    void loadCategories();
  }, []);

  useEffect(() => {
    if (!canUseServer) {
      hadServerOutage.current = true;
      return;
    }
    if (hadServerOutage.current) {
      hadServerOutage.current = false;
      void refreshCashPeriod(true);
      void loadCategories();
    }
  }, [canUseServer]);

  useEffect(() => {
    function refreshWhenVisible() {
      if (document.visibilityState === "visible") {
        void refreshCashPeriod(true);
      }
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshCashPeriod(true);
      }
    }, 15000);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  function openRootCategory(category: Category) {
    if (!canUseServer) {
      setSuccessMessage(null);
      setBookingError("Neue Buchungen sind erst wieder mit Serververbindung möglich.");
      return;
    }
    if (!canBookCategory(category) || !category.is_active) {
      return;
    }
    const children = getActiveChildren(categories, category.id);
    if (children.length > 0) {
      setSelectedRootCategory(category);
      setSelectedCategory(null);
      setSubcategorySearch("");
      setBookingError(null);
      setSuccessMessage(null);
      return;
    }
    openExpenseDialog(category, null);
  }

  function openExpenseDialog(category: Category, rootCategory: Category | null = selectedRootCategory) {
    setSelectedCategory(category);
    setSelectedRootCategory(rootCategory);
    setExpenseAmount("");
    setExpenseNote("");
    setBookingDate(today);
    setDialogError(null);
    setBookingError(null);
    setSuccessMessage(null);
  }

  function closeExpenseDialog() {
    if (isSavingExpense) {
      return;
    }
    const shouldReturnToSubcategories = Boolean(
      selectedRootCategory
      && selectedCategory
      && selectedCategory.parent_category_id === selectedRootCategory.id,
    );
    setSelectedCategory(null);
    setExpenseAmount("");
    setExpenseNote("");
    setBookingDate(today);
    setDialogError(null);
    if (!shouldReturnToSubcategories) {
      setSelectedRootCategory(null);
    }
  }

  function closeSubcategoryView() {
    if (isSavingExpense) {
      return;
    }
    setSelectedRootCategory(null);
    setSelectedCategory(null);
    setSubcategorySearch("");
    setDialogError(null);
  }

  async function handleCreateExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCategory || isSavingExpense) {
      return;
    }
    if (!canUseServer) {
      setDialogError("Keine Verbindung zum Server. Die Buchung wurde nicht gespeichert.");
      return;
    }
    if (enteredMinorUnits === null) {
      setDialogError("Bitte einen Betrag eingeben.");
      return;
    }
    if (enteredMinorUnits <= 0) {
      setDialogError("Der Betrag muss größer als null sein.");
      return;
    }

    setIsSavingExpense(true);
    setDialogError(null);
    try {
      const response = await createExpense({
        category_id: selectedCategory.id,
        amount: normalizeMoneyInput(expenseAmount),
        note: expenseNote.trim() || null,
        booking_date: bookingDate,
      });
      setCashSummary(response.summary);
      const amount = formatThaiBaht(response.expense.amount, response.expense.currency);
      setSuccessMessage({
        category: selectedCategory,
        amount: `${isIncomeBooking ? "+" : "−"} ${amount}`,
        text: `${categoryTypeLabel(response.expense.transaction_type)} über ${amount} für ${bookingPathGerman || bookingPathThai || getCategoryPath(categories, selectedCategory)} gespeichert.`,
      });
      setSelectedCategory(null);
      setSelectedRootCategory(null);
      setExpenseAmount("");
      setExpenseNote("");
      setBookingDate(today);
      setBookingError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setDialogError(err.message);
        await refreshCashPeriod(true);
      } else {
        setDialogError(err instanceof Error ? err.message : "Buchung konnte nicht gespeichert werden.");
      }
    } finally {
      setIsSavingExpense(false);
    }
  }

  function renderBookingForm() {
    if (!selectedCategory) {
      return null;
    }

    return (
      <form className="booking-form" onSubmit={(event) => void handleCreateExpense(event)}>
        <div className="booking-category-header">
          <CategoryTile category={selectedCategory} showLabel={false} />
          {selectedParentNames && (bookingPathGerman || bookingPathThai) ? (
            <div className="booking-category-pair" aria-label={bookingPathGerman || bookingPathThai}>
              {selectedParentNames.german || selectedParentNames.thai ? <div>
                <span>Oberkategorie</span>
                <CategoryNameLabels {...selectedParentNames} />
              </div> : null}
              {selectedNames && (selectedNames.german || selectedNames.thai) ? <div>
                <span>Unterkategorie</span>
                <CategoryNameLabels {...selectedNames} />
              </div> : null}
            </div>
          ) : selectedNames && (selectedNames.german || selectedNames.thai) ? (
            <div className="booking-category-single">
              <CategoryNameLabels {...selectedNames} />
            </div>
          ) : null}
          <CategoryTypeBadge type={selectedCategoryType} />
        </div>
        <div className="amount-field">
          <label htmlFor="expense-amount"><span>Betrag</span></label>
          <input
            aria-label="Betrag"
            aria-describedby="amount-help"
            data-autofocus
            id="expense-amount"
            inputMode="decimal"
            onChange={(event) => setExpenseAmount(event.target.value.replace(/[^\d,.]/g, ""))}
            value={expenseAmount}
          />
          {enteredMinorUnits !== null && enteredMinorUnits > 0 ? (
            <div className="amount-result" role="group" aria-label="Voraussichtlich verbleibend" aria-live="polite">
              <b data-income={isIncomeBooking}>{isIncomeBooking ? "+" : "−"} {formatThaiBaht(minorUnitsToDecimalString(enteredMinorUnits))}</b>
              <span aria-hidden="true">→</span>
              {!isIncomeBooking && enteredMinorUnits > remainingMinorUnits
                ? <strong className="amount-short"><CircleAlert aria-hidden="true" /> Zu wenig Geld</strong>
                : <strong><Wallet aria-hidden="true" /> {formatThaiBaht(minorUnitsToDecimalString(remainingMinorUnits + (isIncomeBooking ? enteredMinorUnits : -enteredMinorUnits)))}</strong>}
            </div>
          ) : null}
          {dialogError ? <p className="form-error" role="alert"><CircleAlert aria-hidden="true" /> {dialogError}</p> : null}
          <div className="booking-actions">
            <button
              aria-label="Bestätigen"
              className="booking-action booking-action--confirm"
              disabled={isSavingExpense || !canUseServer}
              type="submit"
            >
              <Check aria-hidden="true" />
            </button>
            <button
              aria-label="Abbrechen"
              className="booking-action booking-action--cancel"
              disabled={isSavingExpense}
              onClick={closeExpenseDialog}
              type="button"
            >
              <X aria-hidden="true" />
            </button>
          </div>
          <small id="amount-help">Betrag in Thai Baht</small>
        </div>
        <div className="booking-date-field">
          <span>Buchungsdatum</span>
          <BookingDatePicker
            disabled={isSavingExpense}
            max={today}
            onChange={setBookingDate}
            value={bookingDate}
          />
        </div>
        <label className="form-field">
          <span>Notiz optional</span>
          <input
            maxLength={500}
            onChange={(event) => setExpenseNote(event.target.value)}
            placeholder="Kurze Beschreibung"
            value={expenseNote}
          />
        </label>
      </form>
    );
  }

  const quickBooking = cashPeriod && cashSummary && user?.cashbook_id && rootCategories.length > 0 ? (
    <QuickBooking key={`${user.id}-${user.cashbook_id}-${cashPeriod.id}`}
      cashbookId={user.cashbook_id} periodId={cashPeriod.id}
      onSaved={({ summary }) => { setSuccessMessage(null); setCashSummary(summary); }} />
  ) : null;

  const receipt = successMessage ? (
    <div className="success-toast booking-receipt" role="status">
      <CheckCircle2 aria-hidden="true" />
      <CategoryVisual name={successMessage.category.name} icon={successMessage.category.icon_key} imageUrl={successMessage.category.image_url} />
      <strong aria-hidden="true">{successMessage.amount}</strong>
      <span className="sr-only">{successMessage.text}</span>
    </div>
  ) : null;

  if (resolvedMode === "desktop") {
    return (
      <main className="desktop-core-page desktop-booking">
        <header className="desktop-core-header">
          <div>
            <p>Gemeinsame Kasse</p>
            <h1>Buchen</h1>
            <span>Kategorie wählen und Buchung ohne unnötige Zwischenschritte erfassen.</span>
          </div>
          {cashPeriod && cashSummary ? (
            <div className="desktop-booking__balance" aria-label="Aktueller Kassenstand">
              <span>{cashPeriod.name}</span>
              <strong>{formatThaiBaht(cashSummary.remaining_amount, cashSummary.currency)}</strong>
              <small>Aktueller Restbetrag</small>
            </div>
          ) : null}
        </header>

        {receipt}
        {cashPeriodError ? (
          <div className="form-error" role="alert">
            <p>{cashPeriodError}</p>
            <button className="secondary-action" type="button" onClick={() => void refreshCashPeriod(false)}>Erneut laden</button>
          </div>
        ) : null}

        <div className="desktop-booking__layout">
          <section className="desktop-panel desktop-booking__catalog" aria-labelledby="desktop-booking-categories">
            {!selectedCategory && quickBooking}
            <div className="desktop-panel__heading">
              <div><span>Kategorieauswahl</span><h2 id="desktop-booking-categories">Kategorien</h2></div>
              <small>{rootCategories.length} verfügbar</small>
            </div>
            {isLoadingCategories ? (
              <div className="category-grid category-grid--selection" aria-label="Kategorien werden geladen">
                {[1, 2, 3, 4, 5, 6].map((item) => <div className="category-skeleton" key={item} />)}
              </div>
            ) : null}
            {categoryError ? (
              <div className="empty-state" role="alert"><p>{categoryError}</p><button className="secondary-action" type="button" onClick={() => void loadCategories()}>Erneut laden</button></div>
            ) : null}
            {bookingError ? <p className="form-error" role="alert">{bookingError}</p> : null}
            {!isLoadingCategories && !categoryError && rootCategories.length === 0 ? (
              <p className="empty-state">{user?.cashbook_role === "admin" ? "Noch keine Kategorien vorhanden. Lege in den Einstellungen eine Kategorie an." : "Noch keine Kategorien verfügbar."}</p>
            ) : null}
            {!isLoadingCategories && !categoryError && rootCategories.length > 0 ? (
              <div className="category-grid category-grid--selection">
                {rootCategories.map((category) => (
                  <CategoryTile
                    category={category}
                    isDisabled={!canBookCategory(category) || !category.is_active}
                    key={category.id}
                    onSelect={() => openRootCategory(category)}
                    variant="selection"
                  />
                ))}
              </div>
            ) : null}
          </section>

          <aside className="desktop-panel desktop-booking__composer" aria-label="Buchungserfassung">
            {isLoadingCashPeriod ? <div className="cash-skeleton" aria-label="Aktive Kasse wird geladen" /> : null}
            {!isLoadingCashPeriod && hasNoActiveCashPeriod ? (
              <div className="desktop-core-empty">
                <strong>Keine aktive Kasse</strong>
                <p>Eine Buchung ist erst möglich, sobald eine Kasse geöffnet ist.</p>
                {user?.cashbook_role === "admin" ? <Link className="primary-link" to="/cashbooks">Kassenverwaltung öffnen</Link> : null}
              </div>
            ) : null}
            {!isLoadingCashPeriod && !hasNoActiveCashPeriod && !selectedRootCategory && !selectedCategory ? (
              <div className="desktop-core-empty">
                <span className="desktop-core-empty__step">1</span>
                <strong>Kategorie auswählen</strong>
                <p>Wähle links eine Kategorie. Unterkategorie und Buchungsformular erscheinen anschließend hier.</p>
              </div>
            ) : null}
            {selectedRootCategory && !selectedCategory ? (
              <div className="desktop-booking__subcategories">
                <div className="desktop-panel__heading">
                  <div>
                    <span>Unterkategorie</span>
                    <h2>{selectedRootNames?.german || selectedRootNames?.thai ? <CategoryNameLabels {...selectedRootNames} /> : "Unterkategorien"}</h2>
                  </div>
                  <button aria-label="Kategorieauswahl schließen" className="desktop-icon-button" onClick={closeSubcategoryView} type="button"><X aria-hidden="true" /></button>
                </div>
                {selectedRootChildren.length > 6 ? (
                  <label className="dialog-search"><Search aria-hidden="true" /><span className="sr-only">Unterkategorie suchen</span><input onChange={(event) => setSubcategorySearch(event.target.value)} placeholder="Unterkategorie suchen" value={subcategorySearch} /></label>
                ) : null}
                {selectedRootChildren.length === 0 ? <p className="empty-state">Für diese Oberkategorie gibt es noch keine aktiven Unterkategorien.</p> : null}
                {selectedRootChildren.length > 0 && visibleRootChildren.length === 0 ? <p className="empty-state">Keine passende Unterkategorie gefunden.</p> : null}
                {visibleRootChildren.length > 0 ? (
                  <div className="category-grid category-grid--selection">
                    {visibleRootChildren.map((subcategory) => (
                      <CategoryTile category={subcategory} isDisabled={!canBookCategory(subcategory) || !subcategory.is_active} key={subcategory.id} onSelect={() => openExpenseDialog(subcategory, selectedRootCategory)} variant="selection" />
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            {selectedCategory ? (
              <div className="desktop-booking__form-wrap">
                <div className="desktop-panel__heading"><div><span>Buchungserfassung</span><h2>{isIncomeBooking ? "Einnahme" : "Ausgabe"}</h2></div></div>
                {renderBookingForm()}
              </div>
            ) : null}
          </aside>
        </div>
      </main>
    );
  }

  return (
    <PageContainer>
      <h1 className="sr-only">{user?.cashbook_name || "Nuam Kasse"}</h1>

      <AppCard ariaLabel="Kassenübersicht">
        {isLoadingCashPeriod ? (
          <div className="cash-skeleton" aria-label="Aktive Kasse wird geladen" />
        ) : null}
        {cashPeriodError ? (
          <div className="empty-state" role="alert">
            <p>{cashPeriodError}</p>
            <button className="secondary-action" type="button" onClick={() => void refreshCashPeriod(false)}>
              Erneut laden
            </button>
          </div>
        ) : null}
        {!isLoadingCashPeriod && hasNoActiveCashPeriod ? (
          <div className="cash-empty">
            <p>Für diese Kasse ist kein Buchungszeitraum geöffnet.</p>
            <Link className="primary-link" to="/cashbooks">Kassenverwaltung öffnen</Link>
          </div>
        ) : null}
        {!isLoadingCashPeriod && !cashPeriodError && cashPeriod && cashSummary ? (
          <div className="cash-summary-hero">
            <span><Wallet aria-hidden="true" /> Kassenstand</span>
            <div>
              <strong>{formatThaiBaht(cashSummary.remaining_amount, cashSummary.currency)}</strong>
            </div>
            <small>
              Zeitraum · {cashPeriod.name}
            </small>
          </div>
        ) : null}
      </AppCard>

      {quickBooking}
      {receipt}

      <AppCard className="category-card" ariaLabel="Kategoriesymbole">
        <div className="card-heading">
          <span>Kategorien</span>
          <small className="money-key"><b>−</b> Ausgabe <b>+</b> Einnahme</small>
        </div>
        {isLoadingCategories ? (
          <div className="category-grid category-grid--selection" aria-label="Kategorien werden geladen">
            {[1, 2, 3, 4].map((item) => (
              <div className="category-skeleton" key={item} />
            ))}
          </div>
        ) : null}
        {categoryError ? (
          <div className="empty-state" role="alert">
            <p>{categoryError}</p>
            <button className="secondary-action" type="button" onClick={() => void loadCategories()}>
              Erneut laden
            </button>
          </div>
        ) : null}
        {bookingError ? <p className="form-error" role="alert">{bookingError}</p> : null}
        {!isLoadingCategories && !categoryError && rootCategories.length === 0 ? (
          <p className="empty-state">
            {user?.cashbook_role === "admin"
              ? "Noch keine Kategorien vorhanden. Lege in den Einstellungen eine Kategorie an."
              : "Noch keine Kategorien verfügbar."}
          </p>
        ) : null}
        {!isLoadingCategories && !categoryError && rootCategories.length > 0 ? (
          <div className="category-grid category-grid--selection">
            {rootCategories.map((category) => (
              <CategoryTile
                category={category}
                isDisabled={!canBookCategory(category) || !category.is_active}
                key={category.id}
                onSelect={() => openRootCategory(category)}
                variant="selection"
              />
            ))}
          </div>
        ) : null}
      </AppCard>

      <AppDialog
        description={<>
          {selectedRootNames?.german && selectedRootNames.thai ? <CategoryNameLabels thai={selectedRootNames.thai} /> : null}
          {`Wähle den passenden Bereich für deine ${selectedRootCategory?.category_type === "income" ? "Einnahme" : "Ausgabe"}.`}
        </>}
        isOpen={Boolean(selectedRootCategory && !selectedCategory)}
        onClose={closeSubcategoryView}
        title={selectedRootNames?.german ?? (selectedRootNames?.thai ? <span lang="th">{selectedRootNames.thai}</span> : "Unterkategorie wählen")}
      >
        {selectedRootChildren.length > 6 ? (
          <label className="dialog-search">
            <Search aria-hidden="true" />
            <span className="sr-only">Unterkategorie suchen</span>
            <input onChange={(event) => setSubcategorySearch(event.target.value)} placeholder="Unterkategorie suchen" value={subcategorySearch} />
          </label>
        ) : null}
        {selectedRootChildren.length === 0 ? <p className="empty-state">Für diese Oberkategorie gibt es noch keine aktiven Unterkategorien.</p> : null}
        {selectedRootChildren.length > 0 && visibleRootChildren.length === 0 ? <p className="empty-state">Keine passende Unterkategorie gefunden.</p> : null}
        {visibleRootChildren.length > 0 ? (
          <div className="category-grid category-grid--dialog category-grid--selection">
            {visibleRootChildren.map((subcategory) => (
              <CategoryTile category={subcategory} isDisabled={!canBookCategory(subcategory) || !subcategory.is_active} key={subcategory.id} onSelect={() => openExpenseDialog(subcategory, selectedRootCategory)} variant="selection" />
            ))}
          </div>
        ) : null}
      </AppDialog>

      <AppDialog
        className="booking-dialog"
        description={bookingPathGerman || bookingPathThai ? <>
          {bookingPathGerman}
          <CategoryNameLabels thai={bookingPathThai} />
        </> : undefined}
        isOpen={Boolean(selectedCategory)}
        onClose={closeExpenseDialog}
        preventClose={isSavingExpense}
        title={`${isIncomeBooking ? "Einnahme" : "Ausgabe"} eintragen`}
      >
        {renderBookingForm()}
      </AppDialog>
    </PageContainer>
  );
}
