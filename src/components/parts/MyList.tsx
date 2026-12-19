import { useEffect, useRef, useState } from 'react';
import { COMPANY, whatsApp } from '../../data/company';
import { WhatsAppIcon } from '../ui/icons';
import { useParts } from './partsState';

/** The parts a visitor collected, kept in the browser, sent as one WhatsApp message. */
export default function MyList() {
  const list = useParts((s) => s.list);
  const setQty = useParts((s) => s.setQty);
  const clear = useParts((s) => s.clear);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  if (!list.length) return null;
  const count = list.reduce((n, i) => n + i.qty, 0);
  const machines = [...new Set(list.map((i) => i.machine))];
  const message = [
    `Hello ${COMPANY.name},`,
    `I need these parts${machines.length === 1 ? ` for my ${machines[0]}` : ''}:`,
    ...list.map((i, k) => `${k + 1}. ${i.name}, ${i.number} × ${i.qty}${machines.length > 1 ? ` (${i.machine})` : ''}`),
  ].join('\n');
  return (
    <>
      <button type="button" className="mylist-button" onClick={() => setOpen(true)} aria-haspopup="dialog">
        My list <b>{count}</b>
      </button>
      <dialog ref={dialog} className="mylist" aria-label="My list of parts" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
        <div className="mylist__window">
          <header className="mylist__head">
            <h2 className="t-display">My list</h2>
            <button type="button" className="search__close" onClick={() => setOpen(false)}>
              Close
            </button>
          </header>
          <ul className="mylist__items">
            {list.map((i) => (
              <li key={i.number}>
                <span className="mylist__name">
                  <b>{i.name}</b>
                  <span>
                    {i.number} · {i.machine}
                  </span>
                </span>
                <span className="mylist__qty" role="group" aria-label={`Quantity of ${i.name}`}>
                  <button type="button" onClick={() => setQty(i.number, i.qty - 1)} aria-label="One less">
                    −
                  </button>
                  <output>{i.qty}</output>
                  <button type="button" onClick={() => setQty(i.number, i.qty + 1)} aria-label="One more">
                    +
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <div className="mylist__actions">
            <a className="button" href={whatsApp(message)} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon />
              Send the list on WhatsApp
            </a>
            <button type="button" className="button button--line" onClick={() => clear()}>
              Empty the list
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
