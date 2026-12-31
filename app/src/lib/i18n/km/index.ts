import { KM_SHELL } from "./shell";
import { KM_UI } from "./ui";
import { KM_LANDING } from "./landing";
import { KM_DASHBOARD } from "./dashboard";
import { KM_ANALYTICS } from "./analytics";
import { KM_ACCOUNTS } from "./accounts";
import { KM_TRANSACTIONS } from "./transactions";
import { KM_PLANNING } from "./planning";
import { KM_DEBTS } from "./debts";
import { KM_SETTINGS } from "./settings";
import { KM_DOCS } from "./docs";
import { KM_MISC } from "./misc";

/**
 * Khmer translations keyed by the exact English source string passed to `t()`.
 * Each group file is owned by one feature area. Technical terms (SQLCipher, USD, KHR,
 * Argon2id, SHA-256, AES-256, etc.) intentionally stay in English.
 */
export const KM_DICTIONARY: Record<string, string> = {
  ...KM_SHELL,
  ...KM_UI,
  ...KM_LANDING,
  ...KM_DASHBOARD,
  ...KM_ANALYTICS,
  ...KM_ACCOUNTS,
  ...KM_TRANSACTIONS,
  ...KM_PLANNING,
  ...KM_DEBTS,
  ...KM_SETTINGS,
  ...KM_DOCS,
  ...KM_MISC,
};
