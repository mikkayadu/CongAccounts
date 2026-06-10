// ─── Types mirrored from the backend ───────────────────────────────────────

export interface Collection {
  id: string;
  date: string;          // ISO
  wwAmount: string;      // Prisma Decimal serialises as string
  lcAmount: string;
  monthYear: string;
  isPrevMonth: boolean;
  depositItems: { depositId: string }[];
}

export interface ParsedTransaction {
  date: string;
  description: string;
  amount: number;
  type: 'lodgement' | 'withdrawal';
}

export interface MatchedLodgement {
  lodgement: ParsedTransaction;
  collectionIds: string[];
  collections: { id: string; date: string; ww: number; lc: number }[];
}

export interface PendingWithdrawal {
  date: string;
  amount: number;
  rawDescription: string;
}

export interface AutoExpenditure {
  date: string;
  amount: number;
  description: string;
  type: 'CONGREGATION' | 'WW_FORWARD' | 'BANK_CHARGE';
}

export interface StatementAnalysis {
  monthYear: string;
  openingBalance: number;
  closingBalance: number;
  matched: MatchedLodgement[];
  unmatched: { lodgement: ParsedTransaction }[];
  pendingWithdrawals: PendingWithdrawal[];
  autoIdentified: AutoExpenditure[];
}

// ─── Fetch wrapper with PIN header ─────────────────────────────────────────

export class PinRequiredError extends Error {}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const pin = localStorage.getItem('app_pin') ?? '';
  return pin ? { 'x-app-pin': pin, ...extra } : extra;
}

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 401) throw new PinRequiredError('PIN required');
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Request failed (${res.status}): ${body.slice(0, 200)}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listCollections(month: string): Promise<Collection[]> {
    return fetch(`/api/collections?month=${month}`, { headers: headers() }).then(r => handle(r));
  },

  createCollection(body: { date: string; ww: string; lc: string }): Promise<Collection> {
    return fetch('/api/collections', {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    }).then(r => handle(r));
  },

  deleteCollection(id: string): Promise<unknown> {
    return fetch(`/api/collections/${id}`, { method: 'DELETE', headers: headers() }).then(r => handle(r));
  },

  uploadStatement(month: string, file: File): Promise<StatementAnalysis> {
    const form = new FormData();
    form.append('file', file);
    return fetch(`/api/statements/upload?month=${month}`, {
      method: 'POST',
      headers: headers(),
      body: form,
    }).then(r => handle(r));
  },

  confirmStatement(body: {
    monthYear: string;
    openingBalance: number;
    closingBalance: number;
    matched: { lodgement: ParsedTransaction; collectionIds: string[] }[];
    expenditures: AutoExpenditure[];
  }): Promise<{ ok: boolean }> {
    return fetch('/api/statements/confirm', {
      method: 'POST',
      headers: headers({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    }).then(r => handle(r));
  },

  async downloadReport(monthYear: string, kind: 'accounts-sheet' | 'congregation-report'): Promise<void> {
    const res = await fetch(`/api/reports/${monthYear}/${kind}.pdf`, { headers: headers() });
    if (res.status === 401) throw new PinRequiredError('PIN required');
    if (!res.ok) throw new Error(`Download failed (${res.status})`);

    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] ?? `${monthYear}-${kind}.pdf`;

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  },
};

// ─── Formatting helpers ────────────────────────────────────────────────────

export function ghs(n: number): string {
  return n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' });
}

export function fullDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}
