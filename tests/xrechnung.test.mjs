import test from 'node:test';
import assert from 'node:assert/strict';
import {ubl, missing, parseAddress, unitCode, servicePeriod, CUSTOMIZATION} from '../lib/xrechnung.mjs';

const issuer = {company: 'Beispiel s.r.o.', address: 'Beispiel s.r.o.\nHlavná 5\n821 08 Bratislava', country: 'SK', ico: '12345678', dic: '2020123456', vat_id: 'SK2020123456', iban: 'SK31 1200 0000 1987 4263 7541', bic: 'TATRSKBX', email: 'rechnung@example.invalid', phone: '+421 900 000 000', contact_name: 'Max Muster'};
const doc = {kind: 'invoice', number: 'RE-2026-0042', service_date: '01.12.2026 – 04.12.2026', client: 'Muster & Söhne GmbH', client_address: 'Musterstraße 12\n06108 Halle (Saale)', client_email: 'buchhaltung@example.invalid', client_vat_id: 'DE123456789', project: 'PV <Halle>', issue_date: '2026-12-05', due_date: '2026-12-19', vat_mode: 'rc13b',
  lines: [{description: 'Montage', quantity: '24', unit: 'Stk', unit_price: '38.50'}, {description: 'Kabel', quantity: '6.5', unit: 'Std', unit_price: '52'}, {description: 'Anfahrt', quantity: '1', unit: 'psch', unit_price: '180.00'}]};
const get = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, 'g'))].map(m => m[1]);
const cents = v => Math.round(Number(v) * 100);

test('address parsing', () => {
  assert.deepEqual(parseAddress('Hlavná 5\n821 08 Bratislava', {fallbackCountry: 'SK'}), {street: 'Hlavná 5', zip: '821 08', city: 'Bratislava', country: 'SK'});
  assert.deepEqual(parseAddress('Musterstraße 12, 06108 Halle (Saale), Deutschland'), {street: 'Musterstraße 12', zip: '06108', city: 'Halle (Saale)', country: 'DE'});
  assert.deepEqual(parseAddress('Firma X\nRingstr. 1\nAT-1010 Wien', {drop: 'Firma X'}), {street: 'Ringstr. 1', zip: '1010', city: 'Wien', country: 'AT'});
  assert.equal(parseAddress('nur Straße').zip, '');
});

test('unit codes (UN/ECE Rec 20)', () => {
  assert.deepEqual(['Stk', 'Std', 'h', 'psch', 'm²', 'kWp', 'xyz'].map(unitCode), ['H87', 'HUR', 'HUR', 'LS', 'MTK', 'C62', 'C62']);
});

test('missing data is listed, not guessed', () => {
  assert.deepEqual(missing(doc, issuer), []);
  const m = missing({...doc, kind: 'quote', service_date: 'Dezember', client_email: '', client_vat_id: '', client_address: 'Musterstraße 12'}, {...issuer, iban: '', phone: '', vat_id: '', email: 'x', address: 'Hlavná 5'}).map(x => x.field);
  assert.deepEqual(m.sort(), ['client_address', 'client_email', 'client_vat_id', 'kind', 'service_date', 'settings.address', 'settings.email', 'settings.iban', 'settings.phone', 'settings.vat_id'].sort());
  assert.ok(!missing({...doc, vat_mode: 'de19', client_vat_id: ''}, issuer).some(x => x.field === 'client_vat_id'), 'buyer VAT id only required for §13b');
});

test('UBL content: profile, parties, §13b category and EN 16931 sums', () => {
  const xml = ubl(doc, issuer, 0);
  assert.ok(xml.includes(`<cbc:CustomizationID>${CUSTOMIZATION}</cbc:CustomizationID>`));
  assert.ok(xml.includes('Muster &amp; Söhne GmbH') && xml.includes('PV &lt;Halle&gt;'), 'escaped');
  assert.deepEqual(get(xml, 'cbc:EndpointID'), ['rechnung@example.invalid', 'buchhaltung@example.invalid']);
  assert.deepEqual(get(xml, 'cbc:PostalZone'), ['821 08', '06108']);
  assert.deepEqual(get(xml, 'cbc:IdentificationCode'), ['SK', 'DE']);
  assert.deepEqual(get(xml, 'cbc:StreetName'), ['Hlavná 5', 'Musterstraße 12'], 'company line dropped from street');
  assert.deepEqual(get(xml, 'cbc:BuyerReference'), ['PV &lt;Halle&gt;']);
  assert.deepEqual(get(xml, 'cbc:ID').filter(x => ['AE', 'VAT', 'FC'].includes(x)).slice(0, 3), ['VAT', 'FC', 'VAT']);
  assert.ok(xml.includes('<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode>'));
  assert.ok(xml.includes('<cbc:ID>SK3112000000198742637541</cbc:ID>'), 'IBAN without spaces');
  // BR-CO-10: sum of line net amounts = LineExtensionAmount; BR-CO-13/15/16
  const [total, ...lines] = get(xml, 'cbc:LineExtensionAmount').map(cents);
  assert.deepEqual(lines, [92400, 33800, 18000]);
  assert.equal(lines.reduce((a, b) => a + b, 0), total);
  assert.deepEqual(get(xml, 'cbc:InvoicedQuantity'), ['24', '6.5', '1']);
  assert.deepEqual(get(xml, 'cbc:PriceAmount'), ['38.50', '52.00', '180.00']);
  assert.equal(get(xml, 'cbc:TaxExclusiveAmount')[0], '1442.00');
  assert.deepEqual(get(xml, 'cbc:TaxAmount'), ['0.00', '0.00']);
  assert.equal(get(xml, 'cbc:PayableAmount')[0], '1442.00');
});

test('19 % with a partial payment, 0 % PV and without VAT', () => {
  const s = ubl({...doc, vat_mode: 'de19'}, issuer, 50000);
  assert.deepEqual(get(s, 'cbc:TaxAmount'), ['273.98', '273.98']);
  assert.deepEqual([get(s, 'cbc:TaxInclusiveAmount')[0], get(s, 'cbc:PrepaidAmount')[0], get(s, 'cbc:PayableAmount')[0]], ['1715.98', '500.00', '1215.98']);
  assert.ok(s.includes('<cbc:ID>S</cbc:ID><cbc:Percent>19</cbc:Percent>'));
  const z = ubl({...doc, vat_mode: 'zero12'}, issuer, 0);
  assert.ok(z.includes('<cbc:ID>Z</cbc:ID><cbc:Percent>0</cbc:Percent><cac:TaxScheme>') && !z.includes('TaxExemptionReason'), 'Z has no exemption reason (BR-Z-10)');
  assert.ok(z.includes('§ 12 Abs. 3 UStG'));
  const e = ubl({...doc, vat_mode: 'none'}, issuer, 0);
  assert.ok(e.includes('<cbc:ID>E</cbc:ID><cbc:Percent>0</cbc:Percent><cbc:TaxExemptionReason>'), 'E needs an exemption reason (BR-E-10)');
});

test('service period becomes BG-14 or BT-72 (BR-DE-TMP-32)', () => {
  assert.deepEqual(servicePeriod('01.12.2026 – 04.12.2026'), {start: '2026-12-01', end: '2026-12-04'});
  assert.deepEqual(servicePeriod('8.12.2026'), {date: '2026-12-08'});
  assert.deepEqual(servicePeriod('2026-12-01 - 2026-12-03'), {start: '2026-12-01', end: '2026-12-03'});
  assert.equal(servicePeriod('Dezember'), null);
  assert.equal(servicePeriod('04.12.2026 – 01.12.2026'), null, 'reversed range');
  assert.equal(servicePeriod('31.02.2026'), null, 'invalid date');
  const p = ubl({...doc, service_date: '01.12.2026 – 04.12.2026'}, issuer);
  assert.ok(p.includes('<cac:InvoicePeriod><cbc:StartDate>2026-12-01</cbc:StartDate><cbc:EndDate>2026-12-04</cbc:EndDate></cac:InvoicePeriod>'));
  assert.ok(ubl({...doc, service_date: '08.12.2026'}, issuer).includes('<cbc:ActualDeliveryDate>2026-12-08</cbc:ActualDeliveryDate>'));
});
