// Partner eligibility: mandatory evidence is a hard gate before any ranking.
// Unknown, unverified or expired mandatory evidence blocks the partner.
// This is an internal checklist, not legal approval.

export const evidenceTypes = {
  trade_license: {mk: 'Дозвола за дејност (Živnostenský list / Gewerbe / Handelsregister)', de: 'Gewerbenachweis'},
  liability_insurance: {mk: 'Осигурување од одговорност (Betriebshaftpflicht)', de: 'Betriebshaftpflichtversicherung'},
  a1: {mk: 'A1 потврда (социјално осигурување при работа во DE)', de: 'A1-Bescheinigung'},
  freistellung: {mk: 'Freistellungsbescheinigung §48b EStG (Bauabzugsteuer)', de: 'Freistellungsbescheinigung § 48b EStG'},
  safety_training: {mk: 'Обука за безбедност / работа на висина', de: 'Arbeitsschutz / Absturzsicherung'},
  electrician: {mk: 'Електричар (Elektrofachkraft) за AC работи', de: 'Elektrofachkraft'},
  first_aid: {mk: 'Прва помош', de: 'Ersthelfer'},
  vat: {mk: 'ДДВ регистрација (IČ DPH / USt-IdNr.)', de: 'USt-IdNr.'}
};

// What a job needs. Roof PV work in Germany by a foreign partner: trade licence,
// liability insurance, A1 for each worker, safety training; Freistellung for
// subcontracting in German construction; an electrician only for AC work.
export function requiredEvidence(job = {}, partner = {}) {
  const req = ['trade_license', 'liability_insurance', 'safety_training'];
  if ((job.country || 'DE') === 'DE' && partner.country && partner.country !== 'DE') req.push('a1');
  if ((job.country || 'DE') === 'DE' && (job.model || 'subcontract') === 'subcontract') req.push('freistellung');
  if (job.needs_ac) req.push('electrician');
  return req;
}

export function evaluate(partner, evidence, job = {}, today = new Date().toISOString().slice(0, 10)) {
  const end = job.end_date || job.start_date || today;
  const missing = [], expired = [], unverified = [], expiring = [];
  for (const type of requiredEvidence(job, partner)) {
    const items = evidence.filter(e => e.type === type);
    if (!items.length) { missing.push(type); continue; }
    const verified = items.filter(e => e.verified);
    if (!verified.length) { unverified.push(type); continue; }
    const valid = verified.filter(e => !e.valid_until || e.valid_until >= end);
    if (!valid.length) { expired.push(type); continue; }
    if (valid.every(e => e.valid_until && daysBetween(today, e.valid_until) <= 30)) expiring.push(type);
  }
  const languages = String(partner.languages || '').split(',').filter(Boolean);
  const languageOk = !job.needs_language || languages.includes(job.needs_language);
  const active = partner.status !== 'inactive';
  const eligible = active && !missing.length && !expired.length && !unverified.length && languageOk;
  return {eligible, missing, expired, unverified, expiring, languageOk, active};
}

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);

// Ranking among eligible partners only (0–100). Busy partners are not excluded,
// but lose points; the owner decides.
export function score(partner, job = {}, busy = false) {
  let s = 40;
  if (partner.rating) s += (partner.rating - 3) * 8;
  const region = String(partner.regions || '').toLowerCase();
  const address = String(job.address || '').toLowerCase();
  if (region && address && region.split(/[,;]\s*/).some(r => r && address.includes(r.trim()))) s += 15;
  if (partner.has_vehicle) s += 5;
  if (partner.has_tools) s += 5;
  if (partner.has_scaffold) s += 3;
  if (job.modules && partner.team_size >= (job.modules > 40 ? 4 : 2)) s += 7;
  if (job.price_per_kwp && partner.kwp_rate) {
    const margin = (job.price_per_kwp - Number(partner.kwp_rate)) / job.price_per_kwp;
    s += margin >= 0.25 ? 15 : margin >= 0.1 ? 8 : margin >= 0 ? 2 : -20;
  }
  if (busy) s -= 25;
  return Math.max(0, Math.min(100, Math.round(s)));
}
