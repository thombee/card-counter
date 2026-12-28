// Example numbers, the same ones as the video that inspired this. Never saved.
export const EXAMPLES = [
  { name: 'A single card: “Charizard ex 151 199/165 near mint”, asking nearly full price', text: 'Charizard ex 151 199/165 near mint', ask: 300 },
  { name: 'A small collection with bulk, no price given', text: 'Umbreon VMAX alt art evolving skies LP\nRayquaza VMAX 218/203\n2x Charizard ex 223/197 NM\nMew ex 205/165\n800 bulk commons', ask: null },
  { name: 'A vague one: “Charizard ex 151”', text: 'Charizard ex 151', ask: 25 },
];
export function exampleDb(d) {
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  let k = 0; const id = () => `ex${k++}`;
  const stock = [['Charizard ex 199/165', '151', 1, 220], ['Charmander 168/165', '151', 1, 60], ['Gardevoir ex 245/198', 'Scarlet & Violet', 1, 42], ['Charmeleon 169/165', '151', 1, 38], ['Mixed holos', '', 60, 1490 / 60]];
  const e = [['Umbreon ex 161/131', 420, 210, 50], ['Pikachu ex 238/191', 210, 105, 25], ['Mew ex 205/165', 90, 45, 11], ['Mixed singles', 210, 110, 24, 14]], s = [['Blastoise ex 200/165', 120, 58, 11], ['Mixed singles', 190, 92, 19, 5]];
  const mk = (l, source) => l.map(([name, price, cost, fees, qty = 1], i) => ({ id: id(), ref: id(), source, date: day(i * 4 + 1), name, price, ship: 0, cost, fees, post: 0, qty }));
  return { ...d, settings: { ...d.settings, start: 1850 }, stock: stock.map(([name, set, qty, cost]) => ({ id: id(), name, set, qty, cost, condition: 'NM', source: 'SortSwift' })), sales: [...mk(e, 'eBay'), ...mk(s, 'Shopify')], expenses: [{ id: id(), ref: id(), kind: 'post', amount: 38, date: day(3), note: 'Labels' }, { id: id(), ref: id(), kind: 'supplies', amount: 27, date: day(6), note: 'Toploaders and mailers' }] };
}
