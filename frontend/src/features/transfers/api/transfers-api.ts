import { ipcInvoke } from "@/lib/ipc/client";

export interface AccountBrief {
  id: string;
  name: string;
  currency: string;
  account_type?: string;
}

export interface CategoryBrief {
  id: string;
  name: string;
  kind: string;
}

export interface ConversionInfo {
  rate: string;
  reference_rate: string | null;
  spread_amount: string;
  spread_currency: string;
  spread_amount_minor: number;
  policy_note: string;
}

export interface Transfer {
  id: string;
  transaction_id: string;
  source_account: AccountBrief;
  destination_account: AccountBrief;
  amount: string;
  amount_minor: number;
  currency: string;
  destination_amount: string;
  destination_amount_minor: number;
  destination_currency: string;
  rate: string;
  reference_rate: string | null;
  transfer_fee: string;
  transfer_fee_minor: number;
  transfer_fee_category: CategoryBrief | null;
  conversion_fee: string;
  conversion_fee_minor: number;
  conversion_fee_category: CategoryBrief | null;
  conversion: ConversionInfo | null;
  occurred_on: string;
  notes: string;
  status: string;
  is_archived: boolean;
  created_at: string;
}

export interface CreateTransferPayload {
  source_account_id: string;
  destination_account_id: string;
  amount: string;
  destination_amount?: string;
  rate?: string;
  reference_rate?: string;
  transfer_fee?: string;
  transfer_fee_category_id?: string;
  conversion_fee_category_id?: string;
  occurred_on: string;
  notes?: string;
}

interface RustTransferRecord {
  id: string;
  transaction_id: string;
  source_account: { id: string; name: string; currency: string };
  destination_account: { id: string; name: string; currency: string };
  source_amount_minor: number;
  source_amount: string;
  destination_amount_minor: number;
  destination_amount: string;
  rate: string;
  reference_rate: string | null;
  conversion_fee_minor: number;
  conversion_fee: string;
  transfer_fee_minor: number;
  transfer_fee: string;
  occurred_on: string;
  notes: string | null;
  is_archived: boolean;
  archived_at: string | null;
  created_at: string;
}

function mapTransfer(r: RustTransferRecord): Transfer {
  return {
    id: r.id,
    transaction_id: r.transaction_id,
    source_account: r.source_account,
    destination_account: r.destination_account,
    amount: r.source_amount,
    amount_minor: r.source_amount_minor,
    currency: r.source_account.currency,
    destination_amount: r.destination_amount,
    destination_amount_minor: r.destination_amount_minor,
    destination_currency: r.destination_account.currency,
    rate: r.rate,
    reference_rate: r.reference_rate,
    transfer_fee: r.transfer_fee,
    transfer_fee_minor: r.transfer_fee_minor,
    transfer_fee_category: null,
    conversion_fee: r.conversion_fee,
    conversion_fee_minor: r.conversion_fee_minor,
    conversion_fee_category: null,
    conversion:
      r.source_account.currency !== r.destination_account.currency
        ? {
            rate: r.rate,
            reference_rate: r.reference_rate,
            spread_amount: r.conversion_fee,
            spread_currency: r.source_account.currency,
            spread_amount_minor: r.conversion_fee_minor,
            policy_note: "Recorded at historical exchange rate.",
          }
        : null,
    occurred_on: r.occurred_on,
    notes: r.notes || "",
    status: r.is_archived ? "cancelled" : "completed",
    is_archived: r.is_archived,
    created_at: r.created_at,
  };
}

export const getTransfers = async (includeArchived = false): Promise<Transfer[]> => {
  const rows = await ipcInvoke<RustTransferRecord[]>("list_transfers", { includeArchived });
  return rows.map(mapTransfer);
};

export const createTransfer = async (payload: CreateTransferPayload): Promise<Transfer> => {
  const row = await ipcInvoke<RustTransferRecord>("create_transfer", {
    input: {
      source_account_id: payload.source_account_id,
      destination_account_id: payload.destination_account_id,
      source_amount: payload.amount,
      destination_amount: payload.destination_amount ?? null,
      rate: payload.rate ?? null,
      reference_rate: payload.reference_rate ?? null,
      transfer_fee: payload.transfer_fee ?? null,
      transfer_fee_category_id: payload.transfer_fee_category_id ?? null,
      conversion_fee_category_id: payload.conversion_fee_category_id ?? null,
      occurred_on: payload.occurred_on,
      notes: payload.notes ?? null,
    },
  });
  return mapTransfer(row);
};

export const archiveTransfer = async ({
  transferId,
  reason,
}: {
  transferId: string;
  reason: string;
}): Promise<{ id: string; is_archived: boolean; archived_at: string }> => {
  const row = await ipcInvoke<RustTransferRecord>("archive_transfer", { transferId, reason });
  return {
    id: row.id,
    is_archived: row.is_archived,
    archived_at: row.archived_at || new Date().toISOString(),
  };
};
