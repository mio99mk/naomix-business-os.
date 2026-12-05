// Quote and invoice arithmetic in integer cents (no floating point money), VAT modes and statuses.

export const vatModes = {
  rc13b: {rate: 0, label: 'Reverse Charge §13b UStG', note: 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG). Der Leistungsempfänger schuldet die Umsatzsteuer.'},
  de19: {rate: 19, label: 'USt. 19 %', note: ''},
  zero12: {rate: 0, label: '0 % (§12 Abs. 3 UStG)', note: 'Nullsteuersatz für Photovoltaikanlagen gemäß § 12 Abs. 3 UStG.'},
  none: {rate: 0, label: 'ohne USt.', note: ''}
};

const amount = /^\d{1,10}(\.\d{1,2})?$/;
const qty = /^\d{1,9}(\.\d{1,3})?$/;
export const validMoney = v => amount.test(String(v ?? ''));
export const validQty = v => qty.test(String(v ?? '')) && Number(v) > 0;

// "12.5" -> 1250 cents; exact for up to two decimals.
export function toCents(v) {
  const [whole, frac = ''] = String(v).split('.');
  return Number(whole) * 100 + Number((frac + '00').slice(0, 2));
}
// quantity with up to 3 decimals as thousandths
const toMilli = v => { const [w, f = ''] = String(v).split('.'); return Number(w) * 1000 + Number((f + '000').slice(0, 3)); };
export const fromCents = c => (c < 0 ? '-' : '') + Math.floor(Math.abs(c) / 100) + '.' + String(Math.abs(c) % 100).padStart(2, '0');

// Line total = round(quantity × unit price) to the cent, half up.
export function lineCents(line) {
  return Math.round(toMilli(line.quantity) * toCents(line.unit_price) / 1000);
}

export function totals(lines, vatMode = 'rc13b', paidCents = 0) {
  const net = lines.reduce((s, l) => s + lineCents(l), 0);
  const rate = (vatModes[vatMode] || vatModes.none).rate;
  const vat = Math.round(net * rate / 100);
  const gross = net + vat;
  return {net: fromCents(net), vat: fromCents(vat), gross: fromCents(gross), rate, paid: fromCents(paidCents), open: fromCents(Math.max(0, gross - paidCents)), grossCents: gross, openCents: Math.max(0, gross - paidCents)};
}

export function isOverdue(doc, today) {
  return doc.kind === 'invoice' && ['sent', 'draft'].includes(doc.status) && doc.due_date && doc.due_date < today;
}

export const formatEUR = s => {
  const [w, f] = String(s).split('.');
  return w.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + (f || '00') + ' €';
};
