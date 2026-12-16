import { COMPANY, telHref, whatsApp } from '../../data/company';
import { HERO } from '../../data/homeStory';
import { follow } from '../../lib/navigate';
import { Arrow, PhoneIcon, WhatsAppIcon } from '../ui/icons';
import { Logo } from '../ui/Logo';
import { SawLogo } from '../ui/SawLogo';
import { LoopPicture } from './LoopPicture';

/**
 * First screen: the company between its two brands. Each brand shows two machines at work as
 * one group that looks towards the company name. Everything is a plain link, so it works before
 * the app has started.
 */
export function HomeHero() {
  return (
    <section className="hero on-saw" aria-labelledby="hero-title">
      <Side brand="forma" />
      <div className="hero__plate">
        <h1 id="hero-title" className="hero__name">
          <SawLogo className="hero__logo" />
        </h1>
        <p className="hero__motto t-display">{COMPANY.motto}</p>
        <p className="hero__lede">{COMPANY.headline}</p>
        <p className="hero__role">Sales, spare parts, service and repair, and rental.</p>
        <div className="hero__actions">
          <a className="button" href={whatsApp(`Hello ${COMPANY.name},`)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            WhatsApp us
          </a>
          <a className="button button--line" href={telHref(COMPANY.phones[0])} aria-label={`Call ${COMPANY.phones[0]}`}>
            <PhoneIcon />
            {COMPANY.phones[0]}
          </a>
        </div>
      </div>
      <a className="hero__story" href="#story">
        Our story <Arrow />
      </a>
      <Side brand="ace" />
    </section>
  );
}

function Side({ brand }: { brand: 'forma' | 'ace' }) {
  const all = brand === 'ace' ? 'tractors' : 'machines';
  return (
    <div className={`hero__side hero__side--${brand}`}>
      <a className="hero__brand" {...follow({ page: 'brand', brand })} aria-label={`All ${brand === 'ace' ? 'ACE tractors' : 'FORMA machines'}`}>
        <Logo brand={brand} />
        <span>
          All {all} <Arrow />
        </span>
      </a>
      <div className="hero__stage">
        <div className="group">
          <LoopPicture name={`group-${brand}`} width={960} height={1200} first />
          {/* The machines themselves can be clicked too; their names below carry the links for everyone. */}
          {HERO[brand].map((m) => (
            <a key={m.name} className="group__hit" style={m.place} {...follow(m.route)} tabIndex={-1} aria-hidden="true" />
          ))}
        </div>
      </div>
      <div className="hero__names">
        {HERO[brand].map((m) => (
          <a key={m.name} className="name" {...follow(m.route)}>
            <span className="name__model t-display">
              {m.name} <Arrow className="name__arrow" />
            </span>
            <span className="name__kind">
              <span>{m.kind}</span> <span>{m.figure}</span>
            </span>
          </a>
        ))}
      </div>
    </div>
  );
}
