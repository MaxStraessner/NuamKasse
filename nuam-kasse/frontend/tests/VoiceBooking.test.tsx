import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import { VoiceBooking } from "../src/components/VoiceBooking";
import { captureVoice } from "../src/services/voiceCapture";

vi.mock("../src/services/voiceCapture", () => ({ captureVoice: vi.fn() }));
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

function setup() {
  const saved = vi.fn();
  const post = vi.fn();
  vi.mocked(captureVoice).mockResolvedValue(new Blob(["voice"], { type: "application/octet-stream" }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    expect(init.headers).toMatchObject({ "X-Cashbook-ID": "8" });
    if (url.endsWith("/categories")) return Response.json(categories);
    if (url.endsWith("/voice/draft?period_id=42")) {
      expect(init.body).toBeInstanceOf(Blob);
      return Response.json({ transcript: "ค่าแท็กซี่ 250 บาท", category_id: 2, amount: "250.00", transaction_type: "expense" });
    }
    post(url, JSON.parse(String(init.body)));
    return Response.json({ expense: { amount: "500.50" } });
  }));
  render(<VoiceBooking cashbookId={8} periodId={42} onSaved={saved} />);
  fireEvent.click(screen.getByRole("button", { name: /Per Sprache buchen/ }));
  return { saved, post };
}

test("Thai draft stays editable and only the confirmed amount and type are booked", async () => {
  const { saved, post } = setup();
  expect(await screen.findByText("ค่าแท็กซี่ 250 บาท")).toBeInTheDocument();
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
  await screen.findByText("ค่าแท็กซี่ 250 บาท");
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
