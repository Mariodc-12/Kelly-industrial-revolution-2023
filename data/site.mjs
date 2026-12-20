// ---------------------------------------------------------------------------
// SITE SETTINGS: change these, then run `node build.mjs`.
// ---------------------------------------------------------------------------
export const site = {
  name: 'Kelly Industrial Revolution',
  shortName: 'Kelly Industrial',
  // Change to your own domain once you connect one (no trailing slash).
  url: 'https://kelly-industrial-revolution.netlify.app',
  tagline: 'Commercial kitchen, bakery and factory equipment in Lagos',

  // Orders and quote requests go to this WhatsApp number (digits only, with 234).
  whatsapp: '2347045906030',
  whatsappDisplay: '0704 590 6030',
  phone: '2348096086659',
  phoneDisplay: '0809 608 6659',

  hours: 'Open Monday to Saturday, 6am to 11pm',

  address: {
    line: '10 Odic Plaza, Alaba International Market',
    area: 'Ojo',
    city: 'Lagos',
    country: 'NG',
  },

  // Leave a link empty ('') to hide it. Add TikTok after the page exists.
  social: {
    instagram: 'https://www.instagram.com/kelly_industrial_revolution',
    facebook: '',
    tiktok: '',
  },

  // false = show "Get price on WhatsApp" on every product.
  // true  = show the naira prices set in data/products.mjs.
  showPrices: false,

  // Analytics. Paste the IDs to switch them on. Leave '' to keep them off.
  googleAnalyticsId: '',   // e.g. 'G-XXXXXXXXXX'
  metaPixelId: '',         // Facebook/Instagram ads pixel

  // Products shown on the home page (slugs from data/products.mjs).
  featured: [
    '3-deck-6-tray-industrial-oven',
    '10kg-industrial-dough-mixer',
    '20-litre-commercial-double-deep-fryer',
    'standing-3-nozzle-ice-cream-machine',
    '2200w-high-performance-commercial-blender',
    'auto-defrost-upright-swing-glass-door-display-cooler',
    'pink-coated-cotton-candy-machine',
    'industrial-sachet-water-packing-machine',
  ],

  // Machines standing in the home page hero (slugs that have a cut-out in public/img/cut).
  heroLineup: [
    'stainless-steel-dehydrating-machine',
    '3-deck-6-tray-industrial-oven',
    'auto-defrost-upright-swing-glass-door-display-cooler',
    'heavy-duty-dough-mixer',
    'industrial-bread-slicer',
    'automatic-orange-juicer',
  ],
};
