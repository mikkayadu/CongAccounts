import { useState } from 'react';

export function PinModal({ onSubmit }: { onSubmit: (pin: string) => void }) {
  const [pin, setPin] = useState('');

  return (
    <div className="modal-backdrop">
      <div className="modal card form">
        <h2>Enter PIN</h2>
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={e => setPin(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && pin && onSubmit(pin)}
          placeholder="PIN"
        />
        <button className="primary big" disabled={!pin} onClick={() => onSubmit(pin)}>
          Unlock
        </button>
      </div>
    </div>
  );
}
