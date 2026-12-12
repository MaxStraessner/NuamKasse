import { Check, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useCategoryNameDisplay } from "../app/CategoryNameDisplayContext";
import { useNetworkStatus } from "../app/NetworkStatusContext";
import { ApiError, apiRequest } from "../services/apiClient";
import { formatCategoryChoice } from "../services/categoryNames";
import { buildCategoryTree } from "../services/categoryTree";
import { createExpense } from "../services/expensesApi";
import { decimalStringToMinorUnits, formatThaiBaht, normalizeMoneyInput } from "../services/money";
import { captureVoice } from "../services/voiceCapture";
import type { Category, CategoryType } from "../types/category";
import type { ExpenseMutationResponse } from "../types/expense";
import { AppDialog } from "./AppDialog";

type Draft = {
  transcript: string;
  amount: string;
  category_id: number;
  transaction_type: CategoryType;
};

type Props = {
  cashbookId: number;
  periodId: number;
  onSaved: (result: ExpenseMutationResponse) => void;
};

type Step = "idle" | "permission" | "recording" | "loading" | "error" | "review" | "saving";

export function VoiceBooking({ cashbookId, periodId, onSaved }: Props) {
  const { visibility } = useCategoryNameDisplay();
  const { status } = useNetworkStatus();
  const online = status.isOnline && status.isServerReachable;
  const [step, setStep] = useState<Step>("idle");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const active = useRef<AbortController>();
  const stop = useRef<() => void>();
  const saving = useRef(false);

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

  async function start() {
    if (active.current || saving.current || !online) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setReceipt("");
    setError("");
    setStep("permission");
    try {
      const body = await captureVoice(signal, (finish) => {
        stop.current = finish;
        setStep("recording");
      });
      signal.throwIfAborted();
      setStep("loading");
      const [proposal, catalog] = await Promise.all([
        apiRequest<Draft>(`/voice/draft?period_id=${periodId}`, { method: "POST", body, signal, cashbookId }),
        apiRequest<Category[]>("/categories", { signal, cashbookId }),
      ]);
      signal.throwIfAborted();
      const options = bookable(catalog);
      const match = options.find((option) => option.id === proposal.category_id);
      if (!match || match.type !== proposal.transaction_type) {
        throw new Error("Kategorie geändert. Bitte erneut sprechen. · กรุณาพูดอีกครั้ง");
      }
      setCategories(catalog);
      setDraft(proposal);
      setStep("review");
    } catch (err) {
      if (signal.aborted) return;
      setError((err instanceof DOMException || err instanceof Error) && err.name === "NotAllowedError"
        ? "Bitte den Mikrofonzugriff erlauben. · กรุณาอนุญาตให้ใช้ไมโครโฟน"
        : err instanceof Error && (err instanceof ApiError || err.name === "Error")
          ? err.message : "Aufnahme oder Verbindung fehlgeschlagen. · กรุณาลองอีกครั้ง");
      setStep("error");
    } finally {
      if (active.current === controller) active.current = undefined;
    }
  }

  function bookable(catalog: Category[]) {
    const name = (category: Category) => formatCategoryChoice(category, visibility);
    return buildCategoryTree(catalog).filter((root) => root.is_active).flatMap((root) => {
      const children = root.children.filter((child) => child.is_active);
      return children.length ? children.map((child) => ({
        id: child.id, label: `${name(root)} › ${name(child)}`, type: root.category_type,
      })) : [{ id: root.id, label: name(root), type: root.category_type }];
    });
  }

  const options = bookable(categories);
  const selected = options.find((option) => option.id === draft?.category_id);
  const income = selected?.type === "income";
  const valid = (decimalStringToMinorUnits(draft?.amount ?? "") ?? 0) > 0;
  async function confirm() {
    if (!draft || !valid || !selected || saving.current || !online) return;
    saving.current = true;
    setStep("saving");
    setError("");
    try {
      const result = await createExpense({
        category_id: selected.id, amount: normalizeMoneyInput(draft.amount),
        expected_period_id: periodId, expected_type: selected.type,
      }, cashbookId);
      close();
      setReceipt(`${selected.label} · ${income ? "+" : "−"}${formatThaiBaht(result.expense.amount)}`);
      onSaved(result);
    } catch (err) {
      if (err instanceof ApiError && err.status < 500) {
        setError(err.message);
        setStep("review");
      } else {
        setError("Speicherung unklar. Bitte zuerst die Buchungen prüfen. · โปรดตรวจสอบรายการก่อน");
        setDraft(null);
        setStep("error");
      }
    } finally {
      saving.current = false;
    }
  }

  return (
    <>
      <button className="voice-launch" type="button" disabled={!online || step !== "idle"} onClick={() => void start()}>
        <Mic aria-hidden="true" /> Per Sprache buchen <span lang="th">บันทึกด้วยเสียง</span>
      </button>
      {receipt && <div className="success-toast" role="status"><Check aria-hidden="true" />{receipt}</div>}
      <AppDialog className="voice-dialog" isOpen={step !== "idle"} onClose={close} preventClose={step === "saving"}
        title={draft ? <>Prüfen · <span lang="th">ตรวจสอบ</span></> : <>Sprachbuchung · <span lang="th">บันทึกด้วยเสียง</span></>}>
        <div className="voice-panel">
          {step === "permission" && <p role="status">Mikrofon wird aktiviert … · กำลังเปิดไมโครโฟน</p>}
          {step === "recording" && <>
            <div className="voice-listening"><Mic aria-hidden="true" /></div>
            <strong role="status">Jetzt sprechen · <span lang="th">พูดได้เลย</span></strong>
            <p>„Taxi 250 Baht“ · <span lang="th">ค่าแท็กซี่ 250 บาท</span></p>
            <button type="button" className="secondary-action" onClick={() => stop.current?.()}>
              <Square size={16} aria-hidden="true" /> Fertig · <span lang="th">เสร็จแล้ว</span>
            </button>
          </>}
          {step === "loading" && <p role="status">Buchung wird erkannt … · กำลังประมวลผล</p>}
          {!draft && <small>OpenAI verarbeitet Ton und Kategorien. Gespeichert wird erst nach Bestätigung.
            <br /><span lang="th">OpenAI ประมวลผลเสียงและหมวดหมู่ บันทึกเมื่อยืนยันเท่านั้น</span></small>}
          {draft && selected && <>
            <q>{draft.transcript}</q>
            <label className="form-field">
              <span>Kategorie · <span lang="th">หมวดหมู่</span></span>
              <select value={selected.id} disabled={step === "saving"}
                onChange={(event) => setDraft({ ...draft, category_id: Number(event.target.value) })}>
                {options.map((item) => <option key={item.id} value={item.id}>{item.type === "income" ? "+" : "−"} {item.label}</option>)}
              </select>
              {selected.label.length > 28 && <small>{selected.label}</small>}
            </label>
            <strong>{income ? "+ Einnahme · รายรับ" : "− Ausgabe · รายจ่าย"} · Heute / วันนี้</strong>
            <label className="form-field">
              <span>Betrag (฿) · <span lang="th">จำนวนเงิน (บาท)</span></span>
              <input inputMode="decimal" value={draft.amount} disabled={step === "saving"}
                onChange={(event) => setDraft({ ...draft, amount: event.target.value })} />
            </label>
            {!valid && <small>Bitte Betrag prüfen. · โปรดตรวจสอบจำนวนเงิน</small>}
            <button type="button" className="primary-action" disabled={!valid || !online || step === "saving"}
              onClick={() => void confirm()}>
              <Check aria-hidden="true" /> Bestätigen · <span lang="th">ยืนยัน</span>
            </button>
          </>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {step === "error" && <button className="secondary-action" type="button" disabled={!online}
            onClick={() => void start()}>Erneut sprechen · <span lang="th">พูดอีกครั้ง</span></button>}
          <button type="button" className="voice-cancel" disabled={step === "saving"} onClick={close}>
            Abbrechen · <span lang="th">ยกเลิก</span>
          </button>
        </div>
      </AppDialog>
    </>
  );
}
