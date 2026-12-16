import { useEffect, useRef, useState } from 'react';
import { COMPANY, whatsApp } from '../../data/company';
import { follow } from '../../lib/navigate';
import { ContactDetails } from '../ui/Contact';
import { Arrow } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { SawLogo } from '../ui/SawLogo';
import { EnquiryForm } from './EnquiryForm';
import { LocationMap } from './LocationMap';
import { LoopPicture } from './LoopPicture';

/** Bottom of the front page: who we are, what we do, where to find us, how to ask. */
export function HomeCompany() {
  const [need, setNeed] = useState<string>(COMPANY.services[0].need);
  const head = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  // The logo assembles itself once, when it comes into view.
  useEffect(() => {
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setSeen(true);
      },
      { threshold: 0.4 },
    );
    if (head.current) io.observe(head.current);
    return () => io.disconnect();
  }, []);

  const ask = (n: string) => {
    setNeed(n);
    const form = document.getElementById('enquiry');
    form?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    form?.querySelector('input')?.focus({ preventScroll: true });
  };

  return (
    <div className="company" id="company">
      <section className="company__head band on-saw" aria-labelledby="company-title">
        <div className="band__inner" ref={head}>
          <SawLogo className="company__logo" assemble={seen} />
          <div>
            <h2 id="company-title" className="company__motto t-display">
              {COMPANY.motto}
            </h2>
            <p className="company__overview">{COMPANY.overview}</p>
            <p className="company__more">{COMPANY.overviewMore}</p>
          </div>
        </div>
      </section>

      <section className="services band on-powder" aria-labelledby="services-title">
        <div className="band__inner">
          <h2 id="services-title" className="company__title t-display">
            What we do
          </h2>
          <ul className="services__list">
            {COMPANY.services.map((s) => (
              <li key={s.id}>
                <LoopPicture name={`service-${s.id}`} className="services__picture" width={720} height={480} />
                <h3 className="t-display">{s.name}</h3>
                <p>{s.ask}</p>
                <button className="services__ask" onClick={() => ask(s.need)}>
                  {s.action} <Arrow />
                </button>
              </li>
            ))}
          </ul>
          <p className="services__more">
            Also on request from FORMA: {COMPANY.onRequest.map((m) => m.replace(' ', '\u00a0')).join(', ')}.{' '}
            <a href={whatsApp(`Hello ${COMPANY.name},\nWhich of these FORMA machines can you supply? ${COMPANY.onRequest.join(', ')}`)} target="_blank" rel="noopener noreferrer">
              Ask about availability
            </a>
          </p>
        </div>
      </section>

      <section className="find band" aria-labelledby="find-title">
        <div className="band__inner">
          <h2 id="find-title" className="company__title t-display">
            Find us
          </h2>
          <LocationMap />
          <ContactDetails message={`Hello ${COMPANY.name},`} directions={false} />
        </div>
      </section>

      <section className="ask-us band on-powder">
        <div className="band__inner">
          <EnquiryForm need={need} onNeed={setNeed} />
        </div>
      </section>

      <footer className="footer footer--home band">
        <div className="band__inner">
          <p className="footer__owner">
            <strong>{COMPANY.name}</strong>
            Corporate office: {COMPANY.corporateOffice.address}
            <br />
            Head office: {COMPANY.headOffice.address}
          </p>
          <div className="footer__brands">
            <a {...follow({ page: 'brand', brand: 'forma' })} aria-label="FORMA machines">
              <Logo brand="forma" />
            </a>
            <a {...follow({ page: 'brand', brand: 'ace' })} aria-label="ACE tractors">
              <Logo brand="ace" />
            </a>
          </div>
          <p className="footer__legal">
            {COMPANY.parentLine} {COMPANY.ownership}
          </p>
        </div>
      </footer>
    </div>
  );
}
