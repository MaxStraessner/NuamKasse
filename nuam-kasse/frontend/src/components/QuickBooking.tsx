import { Check, ChevronDown, ImagePlus, LoaderCircle, Mic, RotateCcw, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useCategoryNameDisplay } from "../app/CategoryNameDisplayContext";
import { useNetworkStatus } from "../app/NetworkStatusContext";
import { ApiError, apiRequest } from "../services/apiClient";
import { formatCategoryChoice } from "../services/categoryNames";
import { buildCategoryTree } from "../services/categoryTree";
import { createExpense } from "../services/expensesApi";
import { decimalStringToMinorUnits, formatThaiBaht, normalizeMoneyInput } from "../services/money";
import { captureVoice } from "../services/voiceCapture";
import { receiptImage } from "../services/receiptImage";
import type { Category, CategoryType } from "../types/category";
import type { ExpenseMutationResponse } from "../types/expense";
import { AppDialog } from "./AppDialog";
import { CategoryVisual } from "./CategoryVisual";

type Draft = {
  booking_date?: string | null;
  latest_date?: string;
  note?: string;
  amount: string;
  category_id: number | null;
  transaction_type: CategoryType | null;
  suggested_category_ids: number[];
};

type Props = {
  cashbookId: number;
  periodId: number;
  onSaved: (result: ExpenseMutationResponse) => void;
};

type Step = "idle" | "permission" | "recording" | "loading" | "error" | "review" | "saving";

export function QuickBooking({ cashbookId, periodId, onSaved }: Props) {
  const { visibility } = useCategoryNameDisplay();
  const thai = visibility.thai && (!visibility.german || navigator.language.startsWith("th"));
  const label = (de: string, th: string) => thai ? th : de;
  const { status } = useNetworkStatus();
  const online = status.isOnline && status.isServerReachable;
  const [step, setStep] = useState<Step>("idle");
  const [isPhoto, setIsPhoto] = useState(false);
  const upload = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const active = useRef<AbortController>();
  const stop = useRef<() => void>();
  const saving = useRef(false);
  const meter = useRef<HTMLSpanElement>(null);

  function close() {
    active.current?.abort();
    active.current = undefined;
    setStep("idle");
    setDraft(null);
    setError("");
  }

  useEffect(() => {
    function hide() {
      if (document.hidden && active.current) close();
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      active.current?.abort();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);

  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setReceipt(""), 5000);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  async function start(file?: File) {
    if (active.current || saving.current || !online) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setIsPhoto(Boolean(file));
    setDraft(null);
    setReceipt("");
    setError("");
    setStep(file ? "loading" : "permission");
    try {
      const body = file ? await receiptImage(file, signal) : await captureVoice(signal, (finish) => {
        stop.current = finish;
        setStep("recording");
      }, (level) => {
        meter.current?.style.setProperty("--level", String(level));
      });
      signal.throwIfAborted();
      setStep("loading");
      const source = file ? "receipt" : "voice";
      const [proposal, catalog] = await Promise.all([
        apiRequest<Draft>(`/${source}/draft?period_id=${periodId}`, { method: "POST", body, signal, cashbookId }),
        apiRequest<Category[]>("/categories", { signal, cashbookId }),
      ]);
      signal.throwIfAborted();
      const match = bookable(catalog, Boolean(file)).find((option) => option.id === proposal.category_id);
      if (proposal.category_id !== null && (!match || match.type !== proposal.transaction_type)) {
        throw new Error(label("Kategorie geändert", "หมวดหมู่เปลี่ยนแล้ว"));
      }
      setCategories(catalog);
      setDraft(proposal);
      setStep("review");
    } catch (err) {
      if (signal.aborted) return;
      if (!file && (err instanceof DOMException || err instanceof Error) && err.name === "NotAllowedError") {
        setError(label("Bitte Mikrofonzugriff erlauben", "กรุณาอนุญาตให้ใช้ไมโครโฟน"));
      } else if (!file && err instanceof ApiError && err.status === 422) {
        setError(label("Nicht verstanden", "ฟังไม่ชัด"));
      } else if (err instanceof Error && (err instanceof ApiError || err.name === "Error")) {
        const [de, th] = err.message.split(" · ");
        setError(label(de, th || de));
      } else {
        setError(file ? label("Bild nicht lesbar", "อ่านรูปไม่ได้") : label("Aufnahme fehlgeschlagen", "บันทึกเสียงไม่สำเร็จ"));
      }
      setStep("error");
    } finally {
      if (active.current === controller) active.current = undefined;
    }
  }

  function bookable(catalog: Category[], expensesOnly: boolean) {
    const name = (category: Category) => formatCategoryChoice(category, visibility);
    return buildCategoryTree(catalog).filter((root) => root.is_active && (!expensesOnly || root.category_type === "expense")).flatMap((root) => {
      const children = root.children.filter((child) => child.is_active);
      return children.length ? children.map((child) => ({
        id: child.id, label: `${name(root)} › ${name(child)}`, type: root.category_type, category: child,
      })) : [{ id: root.id, label: name(root), type: root.category_type, category: root }];
    });
  }

  const options = bookable(categories, isPhoto);
  const selected = options.find((option) => option.id === draft?.category_id);
  const suggestions = (draft?.suggested_category_ids ?? []).flatMap((id) => options.filter((item) => item.id === id));
  const income = selected?.type === "income";
  const minorUnits = decimalStringToMinorUnits(draft?.amount ?? "") ?? 0;
  const valid = minorUnits > 0 && minorUnits <= 99999999999;
  const dateValid = !isPhoto || Boolean(draft?.booking_date && draft.latest_date && draft.booking_date <= draft.latest_date);
  async function confirm() {
    if (!draft || !valid || !dateValid || !selected || saving.current || !online) return;
    saving.current = true;
    setStep("saving");
    setError("");
    try {
      const result = await createExpense({
        category_id: selected.id, amount: normalizeMoneyInput(draft.amount),
        expected_period_id: periodId, expected_type: selected.type,
        ...(isPhoto && { note: draft.note?.trim() || null, booking_date: draft.booking_date! }),
      }, cashbookId);
      close();
      setReceipt(`${selected.label} · ${income ? "+" : "−"}${formatThaiBaht(result.expense.amount)}`);
      onSaved(result);
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) {
        setError(err.message);
        setStep("review");
      } else {
        setError(label("Speicherung unklar. Bitte Buchungen prüfen.", "โปรดตรวจสอบรายการก่อน"));
        setDraft(null);
        setStep("error");
      }
    } finally {
      saving.current = false;
    }
  }

  const titles = {
    idle: "",
    permission: label("Mikrofon …", "กำลังเปิดไมโครโฟน"),
    recording: label("Jetzt sprechen", "พูดได้เลย"),
    loading: isPhoto ? label("Beleg wird gelesen …", "กำลังอ่านใบเสร็จ") : label("Einen Moment …", "รอสักครู่"),
    review: label("Vorschlag", "ตรวจสอบรายการ"),
    saving: label("Speichern …", "กำลังบันทึก"),
    error,
  };
  const picker = (
    <input ref={upload} hidden type="file" accept="image/*" aria-label={label("Belegfoto", "รูปใบเสร็จ")}
      onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void start(file);
      }} />
  );
  const retry = (
    <button className={draft ? "voice-retry" : "primary-action"} type="button" disabled={!online || step === "saving"}
      onClick={() => isPhoto ? upload.current?.click() : void start()}>
      <RotateCcw aria-hidden="true" /> {isPhoto ? label("Neues Bild", "รูปใหม่") : label("Neu aufnehmen", "พูดใหม่")}
    </button>
  );

  return (
    <>
      <div className="quick-booking">
        <button className="voice-launch" type="button" disabled={!online || step !== "idle"} onClick={() => void start()}>
          <Mic aria-hidden="true" /> {label("Sprache", "พูด")}
        </button>
        <button className="voice-launch" type="button" disabled={!online || step !== "idle"} onClick={() => upload.current?.click()}>
          <ImagePlus aria-hidden="true" /> {label("Bild hochladen", "อัปโหลดรูป")}
        </button>
        {step === "idle" && picker}
      </div>
      {receipt && <div className="success-toast" role="status"><Check aria-hidden="true" />{receipt}</div>}
      <AppDialog className="voice-dialog" isOpen={step !== "idle"} onClose={close} preventClose={step === "saving"}
        closeLabel={label("Abbrechen", "ยกเลิก")}
        title={<span role={step === "error" ? "alert" : "status"}>{titles[step]}</span>}>
        <div className="voice-panel" lang={thai ? "th" : "de"}>
          {isPhoto && picker}
          {(step === "permission" || step === "loading") && <LoaderCircle className="voice-spinner" aria-hidden="true" />}
          {step === "loading" && isPhoto && <small>{label("Beleg und Kategorien an OpenAI", "ส่งใบเสร็จและหมวดหมู่ให้ OpenAI")}</small>}
          {step === "recording" && <>
            <button type="button" className="voice-stop" onClick={() => stop.current?.()}>
              <span ref={meter}><Square fill="currentColor" aria-hidden="true" /></span>
              {label("Fertig", "เสร็จแล้ว")}
            </button>
            <small>{label("Ton und Kategorien an OpenAI", "ส่งเสียงและหมวดหมู่ให้ OpenAI")}</small>
          </>}
          {step === "error" && retry}
          {draft && <>
            <label className="voice-category">
              {selected && <CategoryVisual icon={selected.category.icon_key} imageUrl={selected.category.image_url} />}
              <span>{selected?.label ?? label("Kategorie wählen", "เลือกหมวดหมู่")}</span>
              <ChevronDown aria-hidden="true" />
              <select aria-label={label("Kategorie", "หมวดหมู่")} value={selected?.id ?? ""} disabled={step === "saving"}
                onChange={(event) => setDraft({ ...draft, category_id: Number(event.target.value) })}>
                <option value="" disabled>{label("Kategorie wählen", "เลือกหมวดหมู่")}</option>
                {options.map((item) => <option key={item.id} value={item.id}>{item.type === "income" ? "+" : "−"} {item.label}</option>)}
              </select>
            </label>
            {!selected && suggestions.length > 0 && (
              <div className="voice-suggestions">
                {suggestions.map((item) => (
                  <button type="button" key={item.id} onClick={() => setDraft({ ...draft, category_id: item.id })}>
                    {item.label}
                  </button>
                ))}
              </div>
            )}
            <label className="voice-amount">
              {selected && <span data-income={income}>
                {income ? label("+ Einnahme", "+ รายรับ") : label("− Ausgabe", "− รายจ่าย")}
              </span>}
              <input aria-label={label("Betrag", "จำนวนเงิน")} inputMode="decimal" value={draft.amount}
                placeholder={label("Betrag", "จำนวนเงิน")} disabled={step === "saving"} onFocus={(event) => event.target.select()}
                onChange={(event) => setDraft({ ...draft, amount: event.target.value })} />
              <b>฿</b>
            </label>
            {draft.amount && !valid && <small>{label("Betrag prüfen", "ตรวจสอบจำนวนเงิน")}</small>}
            {isPhoto && <div className="receipt-details">
              <input aria-label={label("Händler / Notiz", "ร้านค้า / หมายเหตุ")} value={draft.note ?? ""}
                placeholder={label("Händler / Notiz", "ร้านค้า / หมายเหตุ")} maxLength={500} disabled={step === "saving"}
                onChange={(event) => setDraft({ ...draft, note: event.target.value })} />
              <input type="date" aria-label={label("Belegdatum", "วันที่")} value={draft.booking_date ?? ""}
                max={draft.latest_date} disabled={step === "saving"}
                onChange={(event) => setDraft({ ...draft, booking_date: event.target.value })} />
            </div>}
            {!dateValid && <small>{label("Datum prüfen", "ตรวจสอบวันที่")}</small>}
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="voice-actions">
              {retry}
              <button type="button" className="primary-action" disabled={!selected || !valid || !dateValid || !online || step === "saving"}
                onClick={() => void confirm()}>
                <Check aria-hidden="true" /> {label("Bestätigen", "ยืนยัน")}
              </button>
            </div>
          </>}
        </div>
      </AppDialog>
    </>
  );
}
