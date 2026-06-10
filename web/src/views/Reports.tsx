import { useState } from 'react';
import { api } from '../api';

export function Reports({ month }: { month: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [contact, setContact] = useState(localStorage.getItem('deposit_contact') ?? '');

  async function download(kind: 'accounts-sheet' | 'congregation-report') {
    setBusy(kind);
    setError('');
    try {
      await api.downloadReport(month, kind);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function saveContact(value: string) {
    setContact(value);
    localStorage.setItem('deposit_contact', value);
  }

  return (
    <div>
      <div className="card form">
        <h2>Monthly Reports — {month}</h2>
        <p className="muted">
          Generate after the bank statement has been processed for the month.
        </p>
        <button className="primary big" onClick={() => download('accounts-sheet')} disabled={busy !== null}>
          {busy === 'accounts-sheet' ? 'Generating…' : '⬇ Accounts Sheet (S-26)'}
        </button>
        <button className="primary big" onClick={() => download('congregation-report')} disabled={busy !== null}>
          {busy === 'congregation-report' ? 'Generating…' : '⬇ Congregation Report (S-30)'}
        </button>
        {error && <div className="banner error">{error}</div>}
      </div>

      <div className="card form">
        <h2>Settings</h2>
        <label>
          Deposit contact (WhatsApp number, e.g. 233241234567)
          <input
            type="tel"
            value={contact}
            onChange={e => saveContact(e.target.value)}
            placeholder="233XXXXXXXXX"
          />
        </label>
        <p className="muted">
          The weekly “Send to WhatsApp” button opens a chat with this number.
          Leave blank to pick the contact in WhatsApp each time.
        </p>
      </div>
    </div>
  );
}
