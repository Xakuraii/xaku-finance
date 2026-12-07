import { ipcInvoke } from "@/lib/ipc/client";

export interface Liability {
  id: string;
  name: string;
  liability_type: string;
  currency: string;
  minor_unit?: number;
  original_principal: string;
  original_principal_minor: number;
  outstanding_principal: string;
  outstanding_principal_minor: number;
  paid_principal: string;
  paid_principal_minor: number;
  progress_percent: number;
  interest_rate: string | null;
  interest_type: string;
  lender: string | null;
  due_day: number | null;
  next_due_date: string | null;
  linked_account_id: string | null;
  linked_account_name: string | null;
  ledger_account_id: string;
  status: "active" | "paid_off" | "archived";
  is_archived: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateLiabilityPayload {
  name: string;
  original_principal: string;
  currency: string;
  liability_type?: string;
  interest_rate?: string | null;
  interest_type?: string;
  lender?: string | null;
  due_day?: number | null;
  next_due_date?: string | null;
  linked_account_id?: string | null;
  initial_disbursement_account_id?: string | null;
  disbursement_date?: string | null;
  notes?: string | null;
}

export interface DebtRepayment {
  id: string;
  liability_id: string;
  transaction_id: string;
  principal_amount: string;
  principal_minor: number;
  interest_amount: string;
  interest_minor: number;
  fee_amount: string;
  fee_minor: number;
  total_amount: string;
  total_amount_minor: number;
  currency: string;
  paid_on: string;
  note: string | null;
  created_at: string;
}

export interface RecordRepaymentPayload {
  paying_account_id: string;
  principal_amount: string;
  interest_amount?: string;
  fee_amount?: string;
  paid_on?: string | null;
  note?: string | null;
}

export interface DebtProjection {
  liability_id: string;
  currency: string;
  outstanding_principal_minor: number;
  interest_rate: number | null;
  monthly_payment_minor: number | null;
  estimated_months_to_payoff: number | null;
  total_interest_minor: number | null;
  projected_payoff_date: string | null;
}

export async function fetchLiabilities(includeArchived = false): Promise<Liability[]> {
  return ipcInvoke<Liability[]>("list_liabilities", { includeArchived });
}

export async function createLiability(payload: CreateLiabilityPayload): Promise<Liability> {
  return ipcInvoke<Liability>("create_liability", { input: payload });
}

export async function updateLiability(
  id: string,
  payload: Partial<CreateLiabilityPayload> & { status?: string }
): Promise<Liability> {
  return ipcInvoke<Liability>("update_liability", { liabilityId: id, input: payload });
}

export async function archiveLiability(id: string): Promise<Liability> {
  return ipcInvoke<Liability>("archive_liability", { liabilityId: id });
}

export async function restoreLiability(id: string): Promise<Liability> {
  return ipcInvoke<Liability>("restore_liability", { liabilityId: id });
}

export async function fetchDebtRepayments(liabilityId: string): Promise<DebtRepayment[]> {
  return ipcInvoke<DebtRepayment[]>("list_debt_repayments", { liabilityId });
}

export async function recordDebtRepayment(
  liabilityId: string,
  payload: RecordRepaymentPayload
): Promise<DebtRepayment> {
  return ipcInvoke<DebtRepayment>("record_debt_repayment", { liabilityId, input: payload });
}

export async function fetchDebtProjection(
  liabilityId: string,
  monthlyPayment?: string
): Promise<DebtProjection> {
  return ipcInvoke<DebtProjection>("get_debt_projection", {
    liabilityId,
    monthlyPayment: monthlyPayment ?? null,
  });
}
