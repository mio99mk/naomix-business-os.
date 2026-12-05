// XRechnung 3.0 (UBL 2.1 Invoice, EN 16931) from a NAOMIX invoice. Pure: no I/O.
// Checked against the KoSIT validator (configuration xrechnung-3.0.2, 2026-08-31). Not tax advice.
import {totals, lineCents, fromCents} from './billing.mjs';

export const CUSTOMIZATION = 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0';
export const PROFILE = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0';

// NAOMIX VAT modes -> EN 16931 VAT category
export const CATEGORY = {
  rc13b: {id: 'AE', percent: '0', reasonCode: 'VATEX-EU-AE', reason: 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)'},
  de19: {id: 'S', percent: '19'},
  zero12: {id: 'Z', percent: '0'},
  none: {id: 'E', percent: '0', reason: 'Ohne Umsatzsteuer'}
};

const UNITS = {stk: 'H87', 'stück': 'H87', st: 'H87', pcs: 'H87', h: 'HUR', std: 'HUR', stunde: 'HUR', stunden: 'HUR', m: 'MTR', 'm²': 'MTK', m2: 'MTK', kg: 'KGM', km: 'KMT', tag: 'DAY', tage: 'DAY', psch: 'LS', pauschal: 'LS', pausch: 'LS', kwp: 'C62', set: 'SET'};
export const unitCode = u => UNITS[String(u || '').trim().toLowerCase().replace(/\.$/, '')] || 'C62';

const COUNTRIES = {slovensko: 'SK', slovakia: 'SK', slowakei: 'SK', 'slovenská republika': 'SK', deutschland: 'DE', germany: 'DE', nemecko: 'DE', österreich: 'AT', austria: 'AT', česko: 'CZ', tschechien: 'CZ', 'czech republic': 'CZ'};

// "Musterstraße 1\n12345 Berlin\nDeutschland" or "Hlavná 5, 821 08 Bratislava" -> parts
export function parseAddress(text, {fallbackCountry = 'DE', drop = ''} = {}) {
  const lines = String(text || '').split(/\n|,/).map(s => s.trim()).filter(Boolean).filter(l => l.toLowerCase() !== String(drop).trim().toLowerCase());
  let country = fallbackCountry, zip = '', city = '';
  const street = [];
  for (const l of lines) {
    const c = COUNTRIES[l.toLowerCase()];
    if (c) { country = c; continue; }
    const m = /^(?:([A-Z]{2})[- ])?(\d{3}\s?\d{2}|\d{4,5})\s+(.+)$/.exec(l);
    if (m && !zip) { zip = m[2]; city = m[3]; if (m[1]) country = m[1]; continue; }
    street.push(l);
  }
  return {street: street.join(', '), zip, city, country};
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const vatCountry = v => /^[A-Z]{2}/.test(String(v || '').trim().toUpperCase()) ? String(v).trim().toUpperCase().slice(0, 2) : '';
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

// What is missing before an XRechnung can be built (messages in Macedonian, field keys for the UI).
export function missing(doc, issuer) {
  const out = [];
  const add = (field, text) => out.push({field, text});
  if (doc.kind !== 'invoice') add('kind', 'XRechnung се прави само од фактура');
  const s = parseAddress(issuer.address, {fallbackCountry: issuer.country || 'SK', drop: issuer.company});
  if (!s.zip || !s.city) add('settings.address', 'Твоја адреса: улица, па „поштенски број град“ (Поставки на фирмата)');
  if (!issuer.vat_id) add('settings.vat_id', 'Твој IČ DPH / USt-IdNr. (Поставки)');
  if (!emailOk(issuer.email)) add('settings.email', 'Твоја е-пошта (Поставки)');
  if (!issuer.phone) add('settings.phone', 'Твој телефон (Поставки)');
  if (!issuer.iban) add('settings.iban', 'IBAN за плаќање (Поставки)');
  const b = parseAddress(doc.client_address, {fallbackCountry: vatCountry(doc.client_vat_id) || 'DE', drop: doc.client});
  if (!b.zip || !b.city) add('client_address', 'Адреса на клиентот: улица, па „поштенски број град“');
  if (!emailOk(doc.client_email)) add('client_email', 'Е-пошта на клиентот за е-фактура');
  if (doc.vat_mode === 'rc13b' && !doc.client_vat_id) add('client_vat_id', 'USt-IdNr. на клиентот (задолжително кај §13b)');
  if (!servicePeriod(doc.service_date)) add('service_date', 'Период или датум на изведба, на пр. „01.12.2026 – 04.12.2026“ (§14 UStG)');
  if (!doc.lines?.length) add('lines', 'Барем една ставка');
  return out;
}

const amt = c => fromCents(c);
const qty = q => { const [w, f = ''] = String(q).split('.'); const t = f.replace(/0+$/, ''); return t ? `${w}.${t}` : w; };
const price = p => { const [w, f = ''] = String(p).split('.'); return `${w}.${(f + '00').slice(0, 2)}`; };
const de = d => d ? d.split('-').reverse().join('.') : '';
// "01.12.2026 – 04.12.2026", "2026-12-01 - 2026-12-04" or one date -> {start, end} / {date}
export function servicePeriod(text) {
  const dates = [...String(text || '').matchAll(/(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{2})-(\d{2})/g)]
    .map(m => m[4] ? `${m[4]}-${m[5]}-${m[6]}` : `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`)
    .filter(d => !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d);
  if (dates.length >= 2) return dates[0] <= dates[1] ? {start: dates[0], end: dates[1]} : null;
  if (dates.length === 1) return {date: dates[0]};
  return null;
}

function party({endpoint, name, address, vatId, taxNumber, legalName, legalId, contact}) {
  return `<cac:Party>
      <cbc:EndpointID schemeID="EM">${esc(endpoint)}</cbc:EndpointID>
      <cac:PostalAddress>${address.street ? `
        <cbc:StreetName>${esc(address.street)}</cbc:StreetName>` : ''}
        <cbc:CityName>${esc(address.city)}</cbc:CityName>
        <cbc:PostalZone>${esc(address.zip)}</cbc:PostalZone>
        <cac:Country><cbc:IdentificationCode>${esc(address.country)}</cbc:IdentificationCode></cac:Country>
      </cac:PostalAddress>${vatId ? `
      <cac:PartyTaxScheme><cbc:CompanyID>${esc(vatId)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ''}${taxNumber ? `
      <cac:PartyTaxScheme><cbc:CompanyID>${esc(taxNumber)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>FC</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>` : ''}
      <cac:PartyLegalEntity><cbc:RegistrationName>${esc(legalName || name)}</cbc:RegistrationName>${legalId ? `<cbc:CompanyID>${esc(legalId)}</cbc:CompanyID>` : ''}</cac:PartyLegalEntity>${contact ? `
      <cac:Contact><cbc:Name>${esc(contact.name)}</cbc:Name><cbc:Telephone>${esc(contact.phone)}</cbc:Telephone><cbc:ElectronicMail>${esc(contact.email)}</cbc:ElectronicMail></cac:Contact>` : ''}
    </cac:Party>`;
}

// Build the UBL document. Call missing() first; this assumes everything is present.
export function ubl(doc, issuer, paidCents = 0) {
  const cat = CATEGORY[doc.vat_mode] || CATEGORY.none;
  const t = totals(doc.lines, doc.vat_mode, paidCents);
  const netCents = doc.lines.reduce((s, l) => s + lineCents(l), 0), vatCents = t.grossCents - netCents;
  const seller = parseAddress(issuer.address, {fallbackCountry: issuer.country || 'SK', drop: issuer.company});
  const buyer = parseAddress(doc.client_address, {fallbackCountry: vatCountry(doc.client_vat_id) || 'DE', drop: doc.client});
  const period = servicePeriod(doc.service_date);
  const notes = [doc.service_date ? `Leistungszeitraum: ${doc.service_date}` : '', doc.project ? `Projekt: ${doc.project}` : '', doc.vat_mode === 'zero12' ? 'Nullsteuersatz für Photovoltaikanlagen gemäß § 12 Abs. 3 UStG.' : '', doc.notes || ''].filter(Boolean);
  const catXml = (tag = 'cac:TaxCategory', withReason = true) => `<${tag}><cbc:ID>${cat.id}</cbc:ID><cbc:Percent>${cat.percent}</cbc:Percent>${withReason && cat.reasonCode ? `<cbc:TaxExemptionReasonCode>${cat.reasonCode}</cbc:TaxExemptionReasonCode>` : ''}${withReason && cat.reason ? `<cbc:TaxExemptionReason>${esc(cat.reason)}</cbc:TaxExemptionReason>` : ''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></${tag}>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<ubl:Invoice xmlns:ubl="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>${CUSTOMIZATION}</cbc:CustomizationID>
  <cbc:ProfileID>${PROFILE}</cbc:ProfileID>
  <cbc:ID>${esc(doc.number)}</cbc:ID>
  <cbc:IssueDate>${doc.issue_date}</cbc:IssueDate>${doc.due_date ? `
  <cbc:DueDate>${doc.due_date}</cbc:DueDate>` : ''}
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>${notes.map(n => `
  <cbc:Note>${esc(n)}</cbc:Note>`).join('')}
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cbc:BuyerReference>${esc(doc.buyer_reference || doc.project || doc.number)}</cbc:BuyerReference>${period?.start ? `
  <cac:InvoicePeriod><cbc:StartDate>${period.start}</cbc:StartDate><cbc:EndDate>${period.end}</cbc:EndDate></cac:InvoicePeriod>` : ''}
  <cac:AccountingSupplierParty>
    ${party({endpoint: issuer.email.trim(), name: issuer.company, address: seller, vatId: issuer.vat_id, taxNumber: issuer.dic, legalName: issuer.company, legalId: issuer.ico, contact: {name: issuer.contact_name || issuer.company, phone: issuer.phone, email: issuer.email.trim()}})}
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    ${party({endpoint: doc.client_email.trim(), name: doc.client, address: buyer, vatId: doc.client_vat_id, legalName: doc.client})}
  </cac:AccountingCustomerParty>${period?.date ? `
  <cac:Delivery><cbc:ActualDeliveryDate>${period.date}</cbc:ActualDeliveryDate></cac:Delivery>` : ''}
  <cac:PaymentMeans>
    <cbc:PaymentMeansCode>58</cbc:PaymentMeansCode>
    <cbc:PaymentID>${esc(doc.number)}</cbc:PaymentID>
    <cac:PayeeFinancialAccount><cbc:ID>${esc(issuer.iban.replace(/\s+/g, ''))}</cbc:ID><cbc:Name>${esc(issuer.company)}</cbc:Name>${issuer.bic ? `<cac:FinancialInstitutionBranch><cbc:ID>${esc(issuer.bic.trim())}</cbc:ID></cac:FinancialInstitutionBranch>` : ''}</cac:PayeeFinancialAccount>
  </cac:PaymentMeans>${doc.due_date ? `
  <cac:PaymentTerms><cbc:Note>Zahlbar ohne Abzug bis ${de(doc.due_date)}.</cbc:Note></cac:PaymentTerms>` : ''}
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="EUR">${amt(vatCents)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="EUR">${amt(netCents)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="EUR">${amt(vatCents)}</cbc:TaxAmount>
      ${catXml()}
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="EUR">${amt(netCents)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="EUR">${amt(netCents)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="EUR">${amt(t.grossCents)}</cbc:TaxInclusiveAmount>${paidCents > 0 ? `
    <cbc:PrepaidAmount currencyID="EUR">${amt(paidCents)}</cbc:PrepaidAmount>` : ''}
    <cbc:PayableAmount currencyID="EUR">${amt(t.grossCents - paidCents)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>${doc.lines.map((l, i) => `
  <cac:InvoiceLine>
    <cbc:ID>${i + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${unitCode(l.unit)}">${qty(l.quantity)}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="EUR">${amt(lineCents(l))}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>${esc(String(l.description).split('\n')[0].slice(0, 200))}</cbc:Name>
      ${catXml('cac:ClassifiedTaxCategory', false)}
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">${price(l.unit_price)}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>`).join('')}
</ubl:Invoice>
`;
}
