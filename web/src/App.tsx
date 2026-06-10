import { useCallback, useEffect, useState } from 'react';
import { api, currentMonth, PinRequiredError } from './api';
import type { Collection } from './api';
import { Home } from './views/Home';
import { Record } from './views/Record';
import { Statement } from './views/Statement';
import { Reports } from './views/Reports';
import { PinModal } from './views/PinModal';

type Tab = 'home' | 'record' | 'statement' | 'reports';

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [month, setMonth] = useState(currentMonth());
  const [collections, setCollections] = useState<Collection[]>([]);
  const [needPin, setNeedPin] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setError('');
      setCollections(await api.listCollections(month));
    } catch (e) {
      if (e instanceof PinRequiredError) setNeedPin(true);
      else setError((e as Error).message);
    }
  }, [month]);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <div className="app">
      <header className="header">
        <h1>Congregation Accounts</h1>
        <input
          type="month"
          value={month}
          onChange={e => setMonth(e.target.value)}
          aria-label="Month"
        />
      </header>

      {error && <div className="banner error">{error}</div>}

      <main className="main">
        {tab === 'home' && <Home collections={collections} onChanged={refresh} />}
        {tab === 'record' && <Record onSaved={() => { refresh(); setTab('home'); }} />}
        {tab === 'statement' && <Statement month={month} onConfirmed={() => { refresh(); setTab('home'); }} />}
        {tab === 'reports' && <Reports month={month} />}
      </main>

      <nav className="tabbar">
        <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}>
          <span className="icon">🏠</span>Home
        </button>
        <button className={tab === 'record' ? 'active' : ''} onClick={() => setTab('record')}>
          <span className="icon">➕</span>Record
        </button>
        <button className={tab === 'statement' ? 'active' : ''} onClick={() => setTab('statement')}>
          <span className="icon">🏦</span>Statement
        </button>
        <button className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>
          <span className="icon">📄</span>Reports
        </button>
      </nav>

      {needPin && (
        <PinModal
          onSubmit={pin => {
            localStorage.setItem('app_pin', pin);
            setNeedPin(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}
