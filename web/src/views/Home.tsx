import { useMemo, useState } from 'react';
import { api, ghs, shortDate } from '../api';
import type { Collection } from '../api';

/**
 * Month overview + weekly WhatsApp share.
 * Select entries (usually Friday + Sunday) → "Send to WhatsApp" opens
 * WhatsApp with the deposit summary pre-filled for the deposit contact.
 */
export function Home({ collections, onChanged }: { collections: Collection[]; onChanged: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const undeposited = useMemo(
    () => collections.filter(c => c.depositItems.length === 0),
    [collections],
  );

  const totals = useMemo(() => {
    const ww = collections.reduce((s, c) => s + Number(c.wwAmount), 0);
    const lc = collections.reduce((s, c) => s + Number(c.lcAmount), 0);
    return { ww, lc, all: ww + lc };
  }, [collections]);

  const sel = useMemo(() => {
    const rows = collections.filter(c => selected.has(c.id));
    const ww = rows.reduce((s, c) => s + Number(c.wwAmount), 0);
    const lc = rows.reduce((s, c) => s + Number(c.lcAmount), 0);
    return { rows, ww, lc, total: ww + lc };
  }, [collections, selected]);

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function shareToWhatsApp() {
    const phone = (localStorage.getItem('deposit_contact') ?? '').replace(/\D/g, '');
    const dates = sel.rows
      .slice()
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map(c => shortDate(c.date))
      .join(' & ');

    const lines = [
      `*Deposit — ${dates}*`,
      ...sel.rows.map(c => `${shortDate(c.date)}: WW ${ghs(Number(c.wwAmount))} + LC ${ghs(Number(c.lcAmount))}`),
      `*Total to deposit: GHS ${ghs(sel.total)}*`,
    ];
    const text = encodeURIComponent(lines.join('\n'));
    const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank');
  }

  async function remove(id: string) {
    if (!confirm('Delete this entry?')) return;
    await api.deleteCollection(id);
    onChanged();
  }

  return (
    <div>
      <div className="card stats">
        <div><span className="stat-label">WW</span><span className="stat-value">{ghs(totals.ww)}</span></div>
        <div><span className="stat-label">LC</span><span className="stat-value">{ghs(totals.lc)}</span></div>
        <div><span className="stat-label">Total</span><span className="stat-value">{ghs(totals.all)}</span></div>
      </div>

      <h2>Collections</h2>
      {collections.length === 0 && <p className="muted">No entries this month yet.</p>}

      <div className="list">
        {collections.map(c => {
          const deposited = c.depositItems.length > 0;
          return (
            <div key={c.id} className={`row ${deposited ? 'deposited' : ''}`}>
              {!deposited && (
                <input
                  type="checkbox"
                  checked={selected.has(c.id)}
                  onChange={() => toggle(c.id)}
                  aria-label="Select for deposit"
                />
              )}
              <div className="row-body" onClick={() => !deposited && toggle(c.id)}>
                <div className="row-title">{shortDate(c.date)}</div>
                <div className="row-sub">
                  WW {ghs(Number(c.wwAmount))} · LC {ghs(Number(c.lcAmount))}
                  {deposited && <span className="tag">deposited</span>}
                </div>
              </div>
              <div className="row-amount">{ghs(Number(c.wwAmount) + Number(c.lcAmount))}</div>
              {!deposited && (
                <button className="link danger" onClick={() => remove(c.id)}>✕</button>
              )}
            </div>
          );
        })}
      </div>

      {undeposited.length > 0 && (
        <div className="sharebar">
          <div>
            {sel.rows.length === 0
              ? 'Select the week’s entries to share'
              : `${sel.rows.length} selected · GHS ${ghs(sel.total)}`}
          </div>
          <button className="primary" disabled={sel.rows.length === 0} onClick={shareToWhatsApp}>
            Send to WhatsApp
          </button>
        </div>
      )}
    </div>
  );
}
