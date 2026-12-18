import { COMPANY, whatsApp } from '../../data/company';
import { HomeScroll } from '../scroll/HomeScroll';
import { WhatsAppIcon } from '../ui/icons';
import { MainNav } from '../ui/MainNav';
import { SawLogo } from '../ui/SawLogo';
import { SearchButton } from '../ui/Search';
import { HomeCompany } from './HomeCompany';
import { HomeHero } from './HomeHero';
import { HomeStory } from './HomeStory';

/** Front page of SAW Motors: hero, story, company. */
export function HomePage() {
  return (
    <>
      {/* Comes in once the hero, which has the same links, has left the screen. */}
      <header className="topbar topbar--home" id="home-bar">
        <a className="saw-plate" href="#top" aria-label={`${COMPANY.name}, top of the page`} onClick={(e) => (e.preventDefault(), window.scrollTo({ top: 0, behavior: 'smooth' }))}>
          <SawLogo />
        </a>
        <MainNav current={null} className="topbar__links">
          <a className="topbar__text" href="#company">
            Company
          </a>
          <a className="topbar__text" href="#enquiry">
            Enquiry
          </a>
        </MainNav>
        <div className="topbar__meta">
          <SearchButton look="bar" />
          <a className="ask" href={whatsApp(`Hello ${COMPANY.name},`)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
            <WhatsAppIcon />
            <span className="ask__long">WhatsApp</span>
          </a>
        </div>
      </header>
      <main className="scroller home" id="top">
        <HomeHero />
        <HomeStory />
        <HomeCompany />
      </main>
      <HomeScroll />
    </>
  );
}
