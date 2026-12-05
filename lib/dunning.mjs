// Payment reminders: three levels, each with a new due date, and the German letter for it.
// A polite template, not legal advice (interest and fees under § 288 BGB are left to the owner).
export const LEVELS = [
  {level: 1, de: 'Zahlungserinnerung', mk: 'Потсетување', days: 7},
  {level: 2, de: '1. Mahnung', mk: 'Опомена', days: 7},
  {level: 3, de: 'Letzte Mahnung', mk: 'Последна опомена', days: 5}
];
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const de = iso => iso.split('-').reverse().join('.');

// The next level for an invoice, or why there is none.
export function nextReminder(doc, reminders, today) {
  if (doc.kind !== 'invoice' || doc.status !== 'sent') return {error: 'Само за испратени фактури'};
  if (doc.openCents <= 0) return {error: 'Фактурата е платена'};
  const last = reminders.at(-1), due = last ? last.new_due : doc.due_date;
  if (!due) return {error: 'Фактурата нема рок за плаќање'};
  if (due >= today) return {error: `Рокот уште не поминал (${de(due)})`};
  if (reminders.length >= 3) return {error: 'Испратени се сите три опомени'};
  const L = LEVELS[reminders.length];
  return {...L, date: today, new_due: addDays(today, L.days)};
}

export function reminderLetter(L, doc, open, issuer = {}) {
  const lines = {
    1: [`sicher ist es Ihnen entgangen: Unsere Rechnung ${doc.number} vom ${de(doc.issue_date)} über ${open} ist seit dem ${de(doc.due_date)} fällig.`, `Bitte überweisen Sie den offenen Betrag bis zum ${de(L.new_due)}.`, 'Sollte die Zahlung inzwischen erfolgt sein, betrachten Sie dieses Schreiben bitte als gegenstandslos.'],
    2: [`trotz unserer Zahlungserinnerung ist die Rechnung ${doc.number} vom ${de(doc.issue_date)} über ${open} weiterhin offen.`, `Wir bitten Sie, den Betrag bis spätestens ${de(L.new_due)} zu überweisen.`, 'Bei Fragen oder Unklarheiten zur Rechnung melden Sie sich bitte umgehend bei uns.'],
    3: [`leider ist die Rechnung ${doc.number} vom ${de(doc.issue_date)} über ${open} trotz Erinnerung und Mahnung noch nicht beglichen.`, `Wir setzen Ihnen hiermit eine letzte Frist bis zum ${de(L.new_due)}.`, 'Nach Ablauf der Frist behalten wir uns weitere Schritte vor, ohne nochmals zu erinnern.']
  }[L.level];
  const bank = issuer.iban ? `\n\nBankverbindung: IBAN ${issuer.iban}${issuer.bic ? ', BIC ' + issuer.bic : ''}\nVerwendungszweck: ${doc.number}` : `\n\nVerwendungszweck: ${doc.number}`;
  return {subject: `${L.de} – Rechnung ${doc.number}`, body: `Sehr geehrte Damen und Herren,\n\n${lines.join('\n\n')}${bank}\n\nMit freundlichen Grüßen\n${issuer.company || issuer.name || 'NAOMIX s.r.o.'}`};
}
