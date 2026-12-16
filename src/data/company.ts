/**
 * SAW Motors: every fact the site states about the company, in one place. Source: the
 * company's earlier one-page site, "SAW Motors.html". Nothing here is invented; the
 * founding year, founders and customer numbers are unknown and therefore never mentioned.
 */
export interface Service {
  id: 'sales' | 'parts' | 'service' | 'rental';
  name: string;
  /** What to send with an enquiry. */
  ask: string;
  action: string;
  /** Wording in the enquiry form. */
  need: string;
}

const SERVICES: readonly Service[] = [
  { id: 'sales', name: 'Machine sales', ask: 'Tell us the work, the site and your budget, and ask which machines are available.', action: 'Ask about buying', need: 'Machine purchase' },
  { id: 'parts', name: 'Spare parts', ask: 'Send the machine model, serial number and the part you need. A photo of the old part helps.', action: 'Request a part', need: 'Spare parts' },
  { id: 'service', name: 'Service and repair', ask: 'Describe the fault, the hours on the machine and where it is standing.', action: 'Report a fault', need: 'Service or repair' },
  { id: 'rental', name: 'Machine rental', ask: 'Give us your start date, how long you need the machine and the site location.', action: 'Ask to rent', need: 'Machine rental' },
];

export const COMPANY = {
  name: 'SAW Motors',
  motto: 'Built to perform',
  country: 'Nepal',
  role: 'Authorised partner for ACE Tractors and FORMA in Nepal',
  headline: 'ACE tractors and FORMA equipment in Nepal',
  overview:
    'SAW Motors is the authorised partner for ACE Tractors and FORMA in Nepal. We handle sales, spare parts, service and repair, and rental.',
  overviewMore: 'Brands built for farms and construction sites around the world are now sold, serviced and supported in Nepal.',
  services: SERVICES,
  corporateOffice: {
    address: 'Itahari, Purabaline Gachiya, Morang',
    lat: 26.6585652,
    lon: 87.3119297,
    mapUrl: 'https://maps.app.goo.gl/6tWbCppwYJwwcPVHA?g_st=ic',
  },
  headOffice: { address: 'Biratnagar-4, Morang' },
  phones: ['+977 9714637027', '+977 9714637032'],
  email: 'sales.sawmotors@gmail.com',
  hours: [
    { label: 'Office', value: '10 am to 5 pm' },
    { label: 'Online support', value: '24x7' },
  ],
  facebook: 'https://www.facebook.com/share/1F2rZKtmEv/?mibextid=wwXIfr',
  /** On the earlier page, but without a leaflet here: named, not specified. */
  onRequest: ['FE 150', 'FE 210', 'FE 250', 'FE 300', 'FEX 360', 'FETC 800 F'],
  parentLine: 'FORMA is a subsidiary of ACE, Action Construction Equipment Ltd.',
  ownership: 'ACE and FORMA names belong to their owners.',
} as const;

const digits = (phone: string) => phone.replace(/[^\d]/g, '');

export const telHref = (phone: string) => `tel:+${digits(phone)}`;
/** Opens WhatsApp with the message written out; nothing is sent until the visitor sends it. */
export const whatsApp = (text?: string, phone: string = COMPANY.phones[0]) => `https://wa.me/${digits(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const askAbout = (machine: string) => whatsApp(`Hello ${COMPANY.name},\nI would like the price and availability of the ${machine}.`);

const { lat, lon } = COMPANY.corporateOffice;
export const COORDINATES = `${lat}, ${lon}`;
export const DIRECTIONS_URL = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
export const MAP_EMBED_URL = `https://www.google.com/maps?q=${lat},${lon}&z=14&hl=en&output=embed`;
