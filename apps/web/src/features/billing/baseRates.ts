/**
 * Named base prices configured on the Billing Master screen and picked in the
 * Bill Builder. Persisted in localStorage (matching the custom roles pattern)
 * so no tenant DB migration is required.
 */

export interface BaseRate {
  id: string;
  name: string;
  /** Stored as text so decimals stay exact (e.g. "3000", "2.50"). */
  amount: string;
  description: string;
}

const STORAGE_KEY = "nf.billing.base_rates";

export function readBaseRates(): BaseRate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBaseRates(rates: BaseRate[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(rates));
  } catch {
    /* ignore storage quota errors */
  }
}

export function createBaseRateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `rate-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
