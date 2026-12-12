import type { CashPeriodSummary } from "./cashPeriod";
import type { CategoryColorKey, CategoryIconKey, CategoryType } from "./category";

export type ExpenseCategory = {
  id: number;
  name: string;
  name_thai?: string | null;
  icon_key: CategoryIconKey;
  color_key: CategoryColorKey;
  parent_category_id: number | null;
  category_type: CategoryType;
  has_custom_image?: boolean;
  image_url?: string | null;
  image_updated_at?: string | null;
};

export type ExpenseUser = {
  id: number;
  display_name: string;
};

export type Expense = {
  id: number;
  cash_period_id: number;
  category: ExpenseCategory;
  amount: string;
  transaction_type: CategoryType;
  currency: "THB";
  created_by: ExpenseUser;
  created_at: string;
  booking_date?: string;
  is_voided: boolean;
  voided_at: string | null;
  voided_by: ExpenseUser | null;
  void_reason: string | null;
  note: string | null;
};

export type ExpenseCreate = {
  expected_period_id?: number;
  expected_type?: CategoryType;
  category_id: number;
  amount: string;
  note?: string | null;
  booking_date?: string;
};

export type ExpenseUpdate = {
  category_id?: number;
  amount?: string;
  note?: string | null;
  booking_date?: string;
};

export type ExpenseVoid = {
  reason?: string | null;
};

export type ExpenseMutationResponse = {
  expense: Expense;
  summary: CashPeriodSummary;
};

export type ExpenseFilters = {
  limit?: number;
  offset?: number;
  category_id?: number;
  created_by_user_id?: number;
  include_voided?: boolean;
};
