/**
 * ACE logo: the original vector artwork from the cover of the ACE 9000 leaflet, converted
 * path for path. The same file as an image lives in `assets/brand/ace-logo.svg`; these
 * paths are for drawing the mark onto the tractors at any resolution.
 */
export const ACE_LOGO = {
  width: 1000,
  height: 413.6,
  /** Newer leaflets print it orange on black, older ones red on white. */
  orange: '#f7931d',
  red: '#e31e26',
  faces: [
    'M0 413.6L92.8 74.1L123.6 236.1L159.1 236.1L113.5 0L261.2 0L341.4 413.6L194.1 413.6L166.7 273.3L131.2 273.3L158.5 413.6Z',
    'M532.2 0L663.3 0L663.3 156.3Z',
    'M532.2 413.6L663.3 257.3L663.3 413.6Z',
    'M519.6 413.6C465.1 409.3 423.8 389.7 395.7 354.4C367.5 319.3 353.5 270.1 353.5 206.9C353.5 143.6 367.5 94.4 395.7 59.5C423.8 24.4 465.1 4.7 519.6 0Z',
    'M697.7 413.6L842.6 413.6L842.6 0L697.7 0Z',
    'M854.6 0L997.8 0L997.8 159.4Z',
    'M943.2 283.6L852.9 198.3L943.2 113Z',
    'M854.6 413.6L1000 227.4L1000 413.6Z',
  ],
} as const;
