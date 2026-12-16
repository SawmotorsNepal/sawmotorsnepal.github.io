import { useState, type ReactNode } from 'react';
import { COMPANY, telHref, whatsApp } from '../../data/company';
import { FORMA_ORDER, MACHINES } from '../../data/machines';
import { machineName } from '../../data/routes';
import { ALL_TRACTORS, productOfModel } from '../../data/tractors';
import { PhoneIcon, WhatsAppIcon } from '../ui/icons';

const MACHINE_NAMES = [...FORMA_ORDER.map((id) => MACHINES[id].name), ...ALL_TRACTORS.map((m) => machineName(productOfModel(m.id), m.id)), ...COMPANY.onRequest.map((m) => `FORMA ${m}`)];

const FIELDS = { machine: 'Machine', site: 'Site', note: 'Details', name: 'Name', phone: 'Phone' } as const;
type Field = keyof typeof FIELDS;

/** Writes a message and hands it to WhatsApp. The page itself sends and stores nothing. */
export function EnquiryForm({ need, onNeed }: { need: string; onNeed: (need: string) => void }) {
  const [values, setValues] = useState<Record<Field, string>>({ machine: '', site: '', note: '', name: '', phone: '' });
  const [copied, setCopied] = useState(false);
  const set = (field: Field) => (e: { target: { value: string } }) => {
    setCopied(false);
    setValues({ ...values, [field]: e.target.value });
  };
  const message = [`Hello ${COMPANY.name},`, `Enquiry: ${need}`, ...(Object.keys(FIELDS) as Field[]).filter((f) => values[f].trim()).map((f) => `${FIELDS[f]}: ${values[f].trim()}`)].join('\n');

  return (
    <form className="enquiry" id="enquiry" onSubmit={(e) => e.preventDefault()} aria-labelledby="enquiry-title">
      <div>
        <h2 id="enquiry-title" className="enquiry__title t-display">
          Send an enquiry
        </h2>
        <p className="enquiry__lede">Fill in what you know. WhatsApp opens with the message written out, and you send it from there.</p>
        <ul className="enquiry__direct">
          {COMPANY.phones.map((phone) => (
            <li key={phone}>
              <a href={telHref(phone)}>
                <PhoneIcon />
                {phone}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="enquiry__form">
        <div className="enquiry__fields">
          <Label text="I need">
            <select value={need} onChange={(e) => onNeed(e.target.value)}>
              {COMPANY.services.map((s) => (
                <option key={s.id}>{s.need}</option>
              ))}
            </select>
          </Label>
          <Label text="Machine or model">
            <input list="machine-names" value={values.machine} onChange={set('machine')} placeholder="ACE DI 450 NG" />
            <datalist id="machine-names">
              {MACHINE_NAMES.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </Label>
          <Label text="Your name">
            <input autoComplete="name" value={values.name} onChange={set('name')} />
          </Label>
          <Label text="Your phone">
            <input type="tel" autoComplete="tel" value={values.phone} onChange={set('phone')} />
          </Label>
          <Label text="Site location" wide>
            <input value={values.site} onChange={set('site')} />
          </Label>
          <Label text="Details" wide>
            <textarea rows={3} value={values.note} onChange={set('note')} />
          </Label>
        </div>
        <div className="enquiry__actions">
          <a className="button" href={whatsApp(message)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            Open in WhatsApp
          </a>
          <button type="button" className="button button--line" aria-live="polite" onClick={() => void navigator.clipboard?.writeText(message).then(() => setCopied(true), () => undefined)}>
            {copied ? 'Copied' : 'Copy message'}
          </button>
        </div>
      </div>
    </form>
  );
}

const Label = ({ text, wide, children }: { text: string; wide?: boolean; children: ReactNode }) => (
  <label className={wide ? 'is-wide' : undefined}>
    {text}
    {children}
  </label>
);
