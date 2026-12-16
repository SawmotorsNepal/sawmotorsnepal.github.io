import { COMPANY, DIRECTIONS_URL, telHref, whatsApp } from '../../data/company';
import { FacebookIcon, WhatsAppIcon } from './icons';

/** Phones, email, offices, hours and social links of SAW Motors. `directions` is off where the map stands right above. */
export function ContactDetails({ message, directions = true }: { message?: string; directions?: boolean }) {
  return (
    <div className="contact">
      <div className="contact__cell">
        <h3>Phone and WhatsApp</h3>
        {COMPANY.phones.map((phone) => (
          <p key={phone} className="contact__phone">
            <a href={telHref(phone)}>{phone}</a>
            <a className="contact__chat" href={whatsApp(message, phone)} target="_blank" rel="noopener noreferrer" aria-label={`Chat on WhatsApp with ${phone}`}>
              <WhatsAppIcon />
              WhatsApp
            </a>
          </p>
        ))}
      </div>
      <div className="contact__cell">
        <h3>Email</h3>
        <p>
          <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
        </p>
        <h3>Follow us</h3>
        <p>
          <a className="contact__chat" href={COMPANY.facebook} target="_blank" rel="noopener noreferrer">
            <FacebookIcon />
            Facebook
          </a>
        </p>
      </div>
      <div className="contact__cell">
        <h3>Corporate office</h3>
        <p>{COMPANY.corporateOffice.address}</p>
        {directions && (
          <p>
            <a href={DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
              Get directions
            </a>
          </p>
        )}
        <h3>Head office</h3>
        <p>{COMPANY.headOffice.address}</p>
      </div>
      <div className="contact__cell">
        <h3>Opening hours</h3>
        <dl>
          {COMPANY.hours.map((h) => (
            <div key={h.label}>
              <dt>{h.label}</dt>
              <dd>{h.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
