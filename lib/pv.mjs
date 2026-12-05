// PV montage rules shared by server and browser: status flow, photo checklist gates and time totals.

export const statuses = [
  ['planned', 'Geplant', 'Планирано'],
  ['montage', 'Montage', 'Монтажа'],
  ['dc_done', 'DC fertig', 'DC готово'],
  ['ac_done', 'AC / Zählersetzung', 'AC / броило'],
  ['accepted', 'Abnahme', 'Примопредадено']
];

// Photo evidence per step. A status can only be reached when every required photo
// of the steps up to it exists. Labels in German (for the client) and Macedonian.
export const checklist = [
  {step: 'roof_before', de: 'Dach vorher (Übersicht)', mk: 'Покрив пред монтажа', gate: 'montage'},
  {step: 'hooks', de: 'Dachhaken / Befestigung', mk: 'Куки за покрив / прицврстување', gate: 'dc_done'},
  {step: 'rails', de: 'Schienen und Modulklemmen', mk: 'Шини и стеги', gate: 'dc_done'},
  {step: 'cable_route', de: 'Kabelführung DC', mk: 'Водење на DC кабли', gate: 'dc_done'},
  {step: 'equipotential', de: 'Potentialausgleich', mk: 'Изедначување на потенцијал', gate: 'dc_done'},
  {step: 'roof_after', de: 'Dach nachher (Übersicht)', mk: 'Покрив по монтажа', gate: 'dc_done'},
  {step: 'inverter', de: 'Wechselrichter montiert', mk: 'Монтиран инвертер', gate: 'ac_done'},
  {step: 'nameplate', de: 'Typenschild Wechselrichter', mk: 'Натписна плочка на инвертер', gate: 'ac_done'},
  {step: 'meter', de: 'Zähler / Zählerschrank', mk: 'Броило / орман', gate: 'ac_done'}
];

const order = statuses.map(s => s[0]);

export function missingFor(target, photosByStep) {
  if (!order.includes(target)) return [];
  const level = order.indexOf(target);
  return checklist.filter(c => order.indexOf(c.gate) <= level && !(photosByStep[c.step] > 0)).map(c => c.step);
}

// Moves only forward by one step (or back any number). Returns {ok, missing, reason}.
export function canMove(from, to, photosByStep, accepted = false) {
  if (to === 'cancelled') return {ok: true, missing: []};
  if (!order.includes(to)) return {ok: false, missing: [], reason: 'unknown'};
  const a = order.indexOf(from), b = order.indexOf(to);
  if (b > a + 1) return {ok: false, missing: [], reason: 'skip'};
  if (b <= a) return {ok: true, missing: []};
  const missing = missingFor(to, photosByStep);
  if (missing.length) return {ok: false, missing, reason: 'photos'};
  if (to === 'accepted' && !accepted) return {ok: false, missing: [], reason: 'signature'};
  return {ok: true, missing: []};
}

export function timeTotals(entries) {
  const t = {work: 0, travel: 0, break: 0, personHours: 0};
  for (const e of entries) {
    t[e.kind] += e.minutes * e.people;
    if (e.kind !== 'break') t.personHours += e.minutes * e.people;
  }
  t.personHours = Math.round(t.personHours / 6) / 10;
  return t;
}
