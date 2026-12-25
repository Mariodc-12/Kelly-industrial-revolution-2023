// Items added from the cousin's "available goods" list (Dec 2026). No photos yet:
// they show a "Photo coming soon" picture until real photos are uploaded in the admin.
const row = (name, category, tail = '') => ({ name, category, note: `${name}. Available now. Message us for the specification, price and delivery${tail}.` });
export const stock = [
  row('Ice crusher machine', 'juicers-and-slush'),
  row('Ice cube machine', 'juicers-and-slush'),
  row('Juice 2000P', 'juicers-and-slush'),
  row('Potato peeler', 'grinders-and-cutters'),
  row('Spice grinder (1000g)', 'grinders-and-cutters'),
  row('Spice grinder (1500g)', 'grinders-and-cutters'),
  row('Spice grinder (2000g)', 'grinders-and-cutters'),
  row('10-tray dehydrator', 'industrial-machines'),
  row('16-tray dehydrator', 'industrial-machines'),
  row('20-tray dehydrator', 'industrial-machines'),
  row('32-tray dehydrator', 'industrial-machines'),
  row('Bain marie (round glass)', 'buffet-and-stainless-steel'),
  row('Food warmer (8 plates)', 'buffet-and-stainless-steel'),
  row('Island freezer', 'fridges-and-showcases'),
  row('Double door display', 'fridges-and-showcases'),
  row('Impulse sealer', 'packaging-machines'),
  row('Tiger nut machine', 'snack-machines'),
  row('Chocolate fountain', 'snack-machines'),
  row('Egg waffle machine', 'snack-machines'),
  row('Contact grill (single)', 'cookers-and-grills'),
  row('Oven fan (spare part)', 'ovens'),
  row('Oven lighter (spare part)', 'ovens'),
  row('Oven control (spare part)', 'ovens'),
];
