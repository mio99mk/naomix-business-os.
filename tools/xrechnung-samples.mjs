// Writes sample XRechnung files (made-up data) for each VAT mode, for validation against the KoSIT rules.
import {writeFileSync, mkdirSync} from 'node:fs';
import {ubl, missing} from '../lib/xrechnung.mjs';
const out = process.argv[2] || '/tmp/xr';
mkdirSync(out, {recursive: true});
const issuer = {company: 'Beispiel s.r.o.', address: 'Hlavná 5\n821 08 Bratislava', country: 'SK', ico: '12345678', dic: '2020123456', vat_id: 'SK2020123456', iban: 'SK31 1200 0000 1987 4263 7541', bic: 'TATRSKBX', email: 'rechnung@example.invalid', phone: '+421 900 000 000', contact_name: 'Max Muster'};
const base = {kind: 'invoice', number: 'RE-2026-0042', client: 'Muster Solar GmbH', client_address: 'Musterstraße 12\n06108 Halle (Saale)', client_email: 'buchhaltung@example.invalid', client_vat_id: 'DE123456789', project: 'PV EFH Halle 9,9 kWp', issue_date: '2026-12-05', due_date: '2026-12-19', service_date: '01.12.2026 – 04.12.2026', notes: 'Vielen Dank für den Auftrag.',
  lines: [{description: 'Montage PV-Module inkl. Unterkonstruktion', quantity: '24', unit: 'Stk', unit_price: '38.50'}, {description: 'DC-Verkabelung', quantity: '6.5', unit: 'Std', unit_price: '52.00'}, {description: 'Anfahrt pauschal', quantity: '1', unit: 'psch', unit_price: '180.00'}]};
for (const [mode, paid] of [['rc13b', 0], ['de19', 50000], ['zero12', 0], ['none', 0]]) {
  const doc = {...base, vat_mode: mode, number: base.number + '-' + mode};
  const m = missing(doc, issuer);
  if (m.length) throw Error(mode + ': ' + JSON.stringify(m));
  writeFileSync(`${out}/${mode}.xml`, ubl(doc, issuer, paid));
}
console.log('written', out);
