import { useState } from 'react';
import { api } from '../api';

export function Record({ onSaved }: { onSaved: () => void }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [ww, setWw] = useState('0');
  const [lc, setLc] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const total = (parseFloat(ww) || 0) + (parseFloat(lc) || 0);

  async function save() {
    if (!lc && !ww) { setError('Enter at least one amount'); return; }
    setBusy(true);
    setError('');
    try {
      await api.createCollection({ date, ww: ww || '0', lc: lc || '0' });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card form">
      <h2>Record Collection</h2>

      <label>
        Date
        <input type="date" value={date} onChange={e => setDate(e.target.value)} />
      </label>

      <label>
        WW Amount (GHS)
        <input
          type="number" inputMode="decimal" min="0" step="0.01"
          value={ww} onChange={e => setWw(e.target.value)} placeholder="0.00"
        />
      </label>

      <label>
        LC Amount (GHS)
        <input
          type="number" inputMode="decimal" min="0" step="0.01"
          value={lc} onChange={e => setLc(e.target.value)} placeholder="0.00"
        />
      </label>

      <div className="total-line">Total: <b>GHS {total.toFixed(2)}</b></div>

      {error && <div className="banner error">{error}</div>}

      <button className="primary big" onClick={save} disabled={busy}>
        {busy ? 'Saving…' : 'Save Collection'}
      </button>
    </div>
  );
}
