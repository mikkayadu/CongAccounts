import { useState } from 'react';
import { api, ghs, shortDate } from '../api';
import type { StatementAnalysis, AutoExpenditure } from '../api';

/**
 * Upload bank statement → review matches → describe each withdrawal → confirm.
 */
export function Statement({ month, onConfirmed }: { month: string; onConfirmed: () => void }) {
  const [analysis, setAnalysis] = useState<StatementAnalysis | null>(null);
  const [descriptions, setDescriptions] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(file: File) {
    setBusy(true);
    setError('');
    try {
      setAnalysis(await api.uploadStatement(month, file));
      setDescriptions({});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!analysis) return;
    const missing = analysis.pendingWithdrawals.some((_, i) => !descriptions[i]?.trim());
    if (missing) { setError('Describe every withdrawal before confirming.'); return; }

    setBusy(true);
    setError('');
    try {
      const explained: AutoExpenditure[] = analysis.pendingWithdrawals.map((w, i) => ({
        date: w.date,
        amount: w.amount,
        description: descriptions[i].trim(),
        type: 'CONGREGATION',
      }));

      await api.confirmStatement({
        monthYear: analysis.monthYear,
        openingBalance: analysis.openingBalance,
        closingBalance: analysis.closingBalance,
        matched: analysis.matched.map(m => ({ lodgement: m.lodgement, collectionIds: m.collectionIds })),
        expenditures: [...analysis.autoIdentified, ...explained],
      });
      setAnalysis(null);
      onConfirmed();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!analysis) {
    return (
      <div className="card form">
        <h2>Bank Statement — {month}</h2>
        <p className="muted">
          Upload the month’s bank statement PDF. Deposits are matched to your
          recorded collections automatically.
        </p>
        <label className="filepick">
          {busy ? 'Analysing…' : 'Choose PDF'}
          <input
            type="file" accept="application/pdf" hidden disabled={busy}
            onChange={e => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </label>
        {error && <div className="banner error">{error}</div>}
      </div>
    );
  }

  return (
    <div>
      <div className="card stats">
        <div><span className="stat-label">Opening</span><span className="stat-value">{ghs(analysis.openingBalance)}</span></div>
        <div><span className="stat-label">Closing</span><span className="stat-value">{ghs(analysis.closingBalance)}</span></div>
      </div>

      <h2>Deposits</h2>
      <div className="list">
        {analysis.matched.map((m, i) => (
          <div key={i} className="row">
            <div className="row-body">
              <div className="row-title">{shortDate(m.lodgement.date)} — GHS {ghs(m.lodgement.amount)}</div>
              <div className="row-sub">
                covers {m.collections.map(c => shortDate(c.date)).join(' + ')}
              </div>
            </div>
            <span className="tag ok">matched</span>
          </div>
        ))}
        {analysis.unmatched.map((u, i) => (
          <div key={`u${i}`} className="row">
            <div className="row-body">
              <div className="row-title">{shortDate(u.lodgement.date)} — GHS {ghs(u.lodgement.amount)}</div>
              <div className="row-sub">no matching collections found</div>
            </div>
            <span className="tag warn">unmatched</span>
          </div>
        ))}
      </div>

      {analysis.autoIdentified.length > 0 && (
        <>
          <h2>Auto-identified</h2>
          <div className="list">
            {analysis.autoIdentified.map((a, i) => (
              <div key={i} className="row">
                <div className="row-body">
                  <div className="row-title">{a.description}</div>
                  <div className="row-sub">{shortDate(a.date)} — GHS {ghs(a.amount)}</div>
                </div>
                <span className="tag ok">auto</span>
              </div>
            ))}
          </div>
        </>
      )}

      {analysis.pendingWithdrawals.length > 0 && (
        <>
          <h2>Explain withdrawals</h2>
          {analysis.pendingWithdrawals.map((w, i) => (
            <div key={i} className="card form">
              <div className="row-title">GHS {ghs(w.amount)} on {shortDate(w.date)}</div>
              <div className="row-sub">{w.rawDescription}</div>
              <input
                type="text"
                placeholder="What was this for?"
                value={descriptions[i] ?? ''}
                onChange={e => setDescriptions(d => ({ ...d, [i]: e.target.value }))}
              />
            </div>
          ))}
        </>
      )}

      {error && <div className="banner error">{error}</div>}

      <div className="actions">
        <button className="secondary" onClick={() => setAnalysis(null)} disabled={busy}>
          Start over
        </button>
        <button className="primary" onClick={confirm} disabled={busy}>
          {busy ? 'Saving…' : 'Confirm & Save'}
        </button>
      </div>
    </div>
  );
}
