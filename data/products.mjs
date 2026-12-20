// ---------------------------------------------------------------------------
// PRODUCT CATALOG: edit this file, then run `node build.mjs`.
//
// Each product: [ name, [photo files], price (naira) or null, options ]
// - photo files live in /product-pics (first one is the main photo)
// - price: the numbers below are the prices from the OLD website. Most of them
//   were only a few repeated placeholder values (64,000 / 85,000 / 150,000),
//   so the new site hides prices until you set  showPrices: true  in
//   data/site.mjs. Fix the real prices here first.
// - options.condition: "UK-used" shows a badge on the card.
// - options.specs: optional list of [label, value] pairs shown on the page.
// - options.note: optional sentence shown under the title.
// ---------------------------------------------------------------------------

import { categories } from './taxonomy.mjs';
export { categories };

const P = {
  'fancy-doors': [
    ['Wave pattern wood and metal entrance door', ['wave-pattern-wood-and-metal-entrance-door.jpg'], null, { note: "A flowing wave pattern in warm wood and dark metal slats, with a long recessed handle. Made to order: send the size, style and quantity for a quotation." }],
    ['Walnut pivot entrance door with long handle', ['walnut-pivot-entrance-door-with-long-handle.jpg'], null, { note: "A tall wood-grain pivot door with a clean panel design and a full-length handle. Made to order: send the size, style and quantity for a quotation." }],
    ['Carved geometric wooden entrance door', ['carved-geometric-wooden-entrance-door.jpg'], null, { note: "A deeply carved geometric pattern in a timber-framed door. Made to order: send the size, style and quantity for a quotation." }],
    ['Lattice carved dark wood pivot door', ['lattice-carved-dark-wood-pivot-door.jpg'], null, { note: "A dark wood pivot door with a carved lattice panel and a long steel handle. Made to order: send the size, style and quantity for a quotation." }],
    ['Walnut entrance door with side glass panel', ['walnut-entrance-door-with-side-glass-panel.jpg'], null, { note: "A wood-grain entrance door with a black frame and a matching side glass panel. Made to order: send the size, style and quantity for a quotation." }],
    ['Modern wood panel door with glass inset', ['modern-wood-panel-door-with-glass-inset.jpg'], null, { note: "Angled wood panels with a tall glass inset and a keypad-style lock. Made to order: send the size, style and quantity for a quotation." }],
    ['Wood door with gold geometric inlay', ['wood-door-with-gold-geometric-inlay.jpg'], null, { note: "A dark wood pivot door with a gold-toned geometric inlay pattern. Made to order: send the size, style and quantity for a quotation." }],
  ],
  'blenders': [
    ['2.5L commercial electric smoothie blender', ['blender 1.jpg'], 64000],
    ['2.7L commercial vacuum blender juicer', ['blender 2.jpg'], 85000],
    ['2200W high performance commercial blender', ['blender 3.jpg'], 150000],
    ['3.9L industrial smoothie blender', ['blender 4.jpg'], 85000],
    ['2200W large capacity commercial blender', ['blender 5.jpg'], 150000],
    ['Professional 1200W kitchen electric blender', ['blender 6.jpg'], 35000],
  ],
  'cookers-and-grills': [
    ['2 plate electric cooker', ['cooker 2.jpg'], 64000],
    ['4 burner gas range cooker with oven', ['cooker.jpg'], 85000],
    ['6 burner gas range cooker with oven', ['cooker3.jpg'], 150000],
    ['2 burner gas range cooker', ['cooker4.jpg'], 150000],
    ['Double-sided grill press', ['hot plate.jpg', 'hot plate 2.jpg'], 150000],
    ['Gas barbecue grill on trolley', ['griller.jpg'], null],
  ],
  'deep-fryers': [
    ['12 litre electric double deep fryer', ['deep fryer 2.jpg'], 64000],
    ['20 litre commercial double deep fryer', ['deep fryer 3.jpg'], 150000],
    ['10 litre each double deep fryer', ['deep fryer 6.jpg', 'deer fryer6.jpg'], 150000],
  ],
  'ovens': [
    ['2 deck 6 tray industrial oven', ['oven.jpg'], 64000],
    ['3 deck 6 tray industrial oven', ['oven-3.jpg'], 150000],
    ['3 deck 9 tray industrial oven', ['oven 2.jpg'], 700000],
  ],
  'mixers': [
    ['Heavy duty dough mixer', ['Mixer 1.jpg'], 64000],
    ['Cake cream mixing machine', ['Mixer 3.jpg'], 150000],
    ['10kg industrial dough mixer', ['Mixer 4.jpg'], 150000],
    ['Standing industrial dough mixer', ['mixer 5.jpg'], 150000],
    ['Commercial dough mixer', ['mixer6.jpg'], 150000],
    ['Manual dough mixer', ['mixer7.jpg'], 150000],
  ],
  'bakery-machines': [
    ['Industrial bread slicer', ['bread slicer.jpg'], 150000],
    ['Industrial dough divider', ['dough divider 2.jpg'], 150000],
    ['Large industrial dough divider', ['dough divider 1.jpg'], null],
    ['Manual dough sheeter and noodle cutter', ['dough divider.jpg', 'dough slicer.jpg'], null],
  ],
  'ice-cream-machines': [
    ['3 nozzle commercial ice cream machine', ['ice-cream 1.jpg', 'IMG_20231205_155614.jpg'], 64000],
    ['Standing 3 nozzle ice cream machine', ['ice-cream 3.jpg'], 150000],
    ['Pink 3 nozzle commercial ice cream machine', ['ice-cream 6.jpg'], 150000],
    ['Batch ice cream machine', ['ice-cream4.jpg'], 150000],
    ['Single round pan ice cream machine', ['ice -cream machine 6.jpg'], 150000],
  ],
  'juicers-and-slush': [
    ['Commercial juice extractor', ['juicer1.jpg'], 64000],
    ['Automatic orange juicer', ['juicer.jpg'], 150000],
    ['10kg juice extractor', ['juicer4.jpg'], 150000],
    ['Industrial juice blender (30 L)', ['jucier5.jpg'], 150000],
    ['Ice slush machine (2 flavours)', ['juicer 3.jpg'], 150000],
    ['Sugar cane juice extractor', ['sugar cane juice extractors.jpg'], 150000],
  ],
  'fridges-and-showcases': [
    ['Auto defrost upright swing glass door display cooler', ['fridge 1.jpg'], 64000],
    ['Single glass door display cooler', ['fridge 2.jpg'], 85000],
    ['Ice cream display freezer (UK-used)', ['fridge 3.jpg'], 150000, { condition: 'UK-used' }],
    ['Ice cream display freezer', ['fridge4.jpg'], 150000],
    ['Standing display drink and beverage freezer', ['fridge8.jpg'], 150000],
    ['Snacks display warmer', ['food warmer1.jpg'], 150000],
    ['Cakes display chiller', ['food warmer2.jpg'], 150000],
  ],
  'buffet-and-stainless-steel': [
    ['Stainless steel buffet pot set', ['display tray.jpg'], 64000],
    ['13 plate food display warmer', ['displaytray1.jpg'], 85000],
    ['Food trolley', ['display tray 3.jpg'], 150000],
    ['Stainless steel workbench', ['table.jpg'], 150000],
  ],
  'packaging-machines': [
    ['Vertical continuous band sealer', ['band sealing machine.jpg'], 64000],
    ['Heavy duty continuous band sealing machine', ['sealing machine.jpg'], 150000],
    ['Round semi-automatic labelling machine', ['labelling machine.jpg', 'round labeller.webp'], 85000],
    ['Granule filling machine', ['powder packaging machine.jpg'], 64000],
    ['Film sealing wrapping machine', ['food wrapper.jpg'], 150000],
    ['Plastic food wrapping machine', ['scale 2.jpg'], 150000],
    ['Industrial inkjet batch coding printer', ['batch coding machine.jpg'], 150000],
    ['Industrial bottle capping machine', ['bottle capping machine 2.jpg'], 150000],
    ['Industrial sachet water packing machine', ['pure water machine.jpg', 'pure water machine 1.jpg'], 150000],
  ],
  'snack-machines': [
    ['Pink coated cotton candy machine', ['cotton candy machine.jpg'], 150000],
    ['Popcorn machine', ['popcorn 1.jpg', 'Screenshot_2023-12-05-15-54-50-28_08626e35eb99698b0717ca70323a2481.jpg'], null],
    ['Commercial waffle maker', ['waffle 1.jpg', 'waffle 2.jpg'], 64000],
    ['Plantain chip making machine', ['plaintain chip making machine.jpg'], 150000],
    ['Peanut coating machine', ['peanut coating machine.jpg'], 150000],
  ],
  'grinders-and-cutters': [
    ['Industrial meat mincer', ['grinder 2.jpg'], 64000],
    ['Compact meat mincer', ['grinder 1.jpg'], null],
    ['Vevor potato cutter', ['hand driven cutter1.jpg', 'hand driven cutter2.jpg'], 64000],
    ['Vertical manual French fries cutter', ['pulley driven  cutter1.jpg'], 64000],
    ['Vertical fruit and vegetable cutter', ['pulley driven  cutter2.jpg'], null],
  ],
  'industrial-machines': [
    ['Heavy duty air compressor', ['air compressor 1.jpg'], 64000],
    ['Stainless steel dehydrating machine', ['dehydrator.jpg'], 150000],
    ['Oil extractor', ['oil extracter 1.jpg'], 150000],
    ['Industrial grinder', ['industrial grinder 1.jpg', 'industrial grinder 2.jpg'], 150000],
  ],
  'supermarket-equipment': [
    ['Supermarket display shelf', ['shelf.jpg'], 150000],
    ['Supermarket shopping trolley', ['trolley.jpg'], 150000],
    ['Digital scale', ['scale 1.jpg'], 150000],
  ],
};

export const slugify = (s) =>
  s.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

export const products = [];
for (const cat of categories) {
  for (const [name, photos, price, opts = {}] of P[cat.slug] || []) {
    products.push({ slug: slugify(name), name, category: cat.slug, photos, price, ...opts });
  }
}
// slugs must be unique
const seen = new Set();
for (const p of products) {
  if (seen.has(p.slug)) throw new Error('Duplicate product slug: ' + p.slug);
  seen.add(p.slug);
}
