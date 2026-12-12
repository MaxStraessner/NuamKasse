import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { QuickBooking } from "../src/components/QuickBooking";
import { receiptImage } from "../src/services/receiptImage";
import { captureVoice } from "../src/services/voiceCapture";

vi.mock("../src/services/voiceCapture", () => ({ captureVoice: vi.fn() }));
vi.mock("../src/services/receiptImage", () => ({ receiptImage: vi.fn() }));
vi.mock("../src/app/NetworkStatusContext", () => ({
  useNetworkStatus: () => ({ status: { isOnline: true, isServerReachable: true } }),
}));

const categories = [
  { id: 1, name: "Fahrt", is_active: true, category_type: "expense", parent_category_id: null, sort_order: 1 },
  { id: 2, name: "Taxi", is_active: true, category_type: "expense", parent_category_id: 1, sort_order: 1 },
  { id: 3, name: "Gehalt", is_active: true, category_type: "income", parent_category_id: null, sort_order: 2 },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const taxi = {
  transcript: "ค่าแท็กซี่ 250 บาท", category_id: 2, amount: "250.00", transaction_type: "expense",
  suggested_category_ids: [],
};

function setup(first = Response.json(taxi), photo = false) {
  const saved = vi.fn();
  const post = vi.fn();
  let attempts = 0;
  vi.mocked(captureVoice).mockResolvedValue(new Blob(["voice"], { type: "application/octet-stream" }));
  vi.mocked(receiptImage).mockResolvedValue(new Blob(["photo"], { type: "image/jpeg" }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    expect(init.headers).toMatchObject({ "X-Cashbook-ID": "8" });
    if (url.endsWith("/categories")) return Response.json(categories);
    if (url.endsWith(photo ? "/receipt/draft?period_id=42" : "/voice/draft?period_id=42")) {
      expect(init.body).toBeInstanceOf(Blob);
      return attempts++ === 0 ? first : Response.json(taxi);
    }
    post(url, JSON.parse(String(init.body)));
    return Response.json({ expense: { amount: "500.50" } });
  }));
  render(<QuickBooking cashbookId={8} periodId={42} onSaved={saved} />);
  if (photo) {
    fireEvent.change(screen.getByLabelText("Belegfoto"), { target: { files: [new File(["photo"], "receipt.jpg")] } });
  } else {
    fireEvent.click(screen.getByRole("button", { name: "Sprache" }));
  }
  return { saved, post };
}

test("Thai draft stays editable and only the confirmed amount and type are booked", async () => {
  const { saved, post } = setup();
  await screen.findByRole("combobox");
  expect(screen.queryByText(taxi.transcript)).toBeNull();
  expect(screen.getByText(/− Ausgabe/)).toBeInTheDocument();
  expect(screen.getByRole("combobox")).toHaveValue("2");
  expect(screen.getByRole("textbox")).toHaveValue("250.00");
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "3" } });
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "500,50" } });
  expect(screen.getByText(/\+ Einnahme/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Bestätigen/ }));
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  expect(post).toHaveBeenCalledExactlyOnceWith("/api/v1/expenses", {
    amount: "500.50", category_id: 3, expected_type: "income", expected_period_id: 42,
  });
});

test("cancel discards a proposal", async () => {
  const { post } = setup();
  await screen.findByRole("combobox");
  fireEvent.click(screen.getByRole("button", { name: /Abbrechen/ }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(post).not.toHaveBeenCalled();
});

test("abort stops recording and does not upload", async () => {
  vi.mocked(captureVoice).mockImplementationOnce((signal, ready) => new Promise((_, reject) => {
    ready(vi.fn());
    signal.addEventListener("abort", () => reject(signal.reason));
  }));
  setup();
  fireEvent.click(await screen.findByRole("button", { name: /Abbrechen/ }));
  expect(vi.mocked(captureVoice).mock.calls[0][0].aborted).toBe(true);
  expect(fetch).not.toHaveBeenCalled();
});

test("denied permission leaves manual input available", async () => {
  vi.mocked(captureVoice).mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
  setup();
  expect(await screen.findByRole("alert")).toHaveTextContent("Mikrofonzugriff");
  expect(fetch).not.toHaveBeenCalled();
});

test("missing category keeps the amount and offers unselected matches", async () => {
  const { post } = setup(Response.json({ ...taxi, category_id: null, transaction_type: null, suggested_category_ids: [2, 3] }));
  expect(await screen.findByRole("combobox")).toHaveValue("");
  expect(screen.getByRole("textbox")).toHaveValue("250.00");
  const confirm = screen.getByRole("button", { name: "Bestätigen" });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: /Taxi/ }));
  expect(confirm).toBeEnabled();
  expect(screen.getByRole("combobox")).toHaveValue("2");
  expect(post).not.toHaveBeenCalled();
});

test("missing amount keeps the category, retry replaces the entire draft without saving", async () => {
  const { post } = setup(Response.json({ ...taxi, amount: "", category_id: 3, transaction_type: "income" }));
  expect(await screen.findByRole("combobox")).toHaveValue("3");
  expect(screen.getByRole("button", { name: "Bestätigen" })).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "500" } });
  expect(screen.getByRole("button", { name: "Bestätigen" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Neu aufnehmen" }));
  expect(await screen.findByRole("combobox")).toHaveValue("2");
  expect(screen.getByRole("textbox")).toHaveValue("250.00");
  expect(captureVoice).toHaveBeenCalledTimes(2);
  expect(post).not.toHaveBeenCalled();
});

test("unclear speech offers one-tap retry without a booking", async () => {
  const { post } = setup(Response.json({ detail: "unusable" }, { status: 422 }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Nicht verstanden");
  expect(screen.queryByRole("button", { name: "Bestätigen" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Neu aufnehmen" }));
  expect(await screen.findByRole("combobox")).toHaveValue("2");
  expect(post).not.toHaveBeenCalled();
});

const receipt = {
  category_id: 2, amount: "250.00", transaction_type: "expense", suggested_category_ids: [],
  booking_date: "2026-07-14", latest_date: "2026-07-16", note: "Taxi Bangkok",
};

test("photo opens an editable draft with merchant and date, never books before confirmation", async () => {
  const { saved, post } = setup(Response.json(receipt), true);
  expect(await screen.findByLabelText("Händler / Notiz")).toHaveValue("Taxi Bangkok");
  expect(screen.getByLabelText("Belegdatum")).toHaveValue("2026-07-14");
  expect(screen.getByLabelText("Betrag")).toHaveValue("250.00");
  expect(screen.getByRole("combobox")).toHaveValue("2");
  expect(screen.queryByRole("option", { name: /Gehalt/ })).toBeNull();
  expect(captureVoice).not.toHaveBeenCalled();
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Belegdatum"), { target: { value: "2026-07-17" } });
  const confirm = screen.getByRole("button", { name: "Bestätigen" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Belegdatum"), { target: { value: "2026-07-15" } });
  fireEvent.change(screen.getByLabelText("Händler / Notiz"), { target: { value: "Fahrt" } });
  fireEvent.click(confirm);
  await waitFor(() => expect(saved).toHaveBeenCalledOnce());
  expect(post).toHaveBeenCalledExactlyOnceWith("/api/v1/expenses", {
    amount: "250.00", category_id: 2, expected_type: "expense", expected_period_id: 42,
    booking_date: "2026-07-15", note: "Fahrt",
  });
});

test("unreadable photo can be replaced without saving", async () => {
  const { post } = setup(Response.json({ detail: "Bild unscharf" }, { status: 422 }), true);
  expect(await screen.findByRole("alert")).toHaveTextContent("Bild unscharf");
  const picker = vi.spyOn(screen.getByLabelText("Belegfoto"), "click");
  fireEvent.click(screen.getByRole("button", { name: "Neues Bild" }));
  expect(picker).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));
  expect(screen.getByRole("button", { name: "Bild hochladen" })).toBeEnabled();
  expect(post).not.toHaveBeenCalled();
});
