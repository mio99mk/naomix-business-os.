import test from 'node:test';
import assert from 'node:assert/strict';
import {parseIcs, workDays} from '../server/journey-ext.mjs';

const ICS = `BEGIN:VCALENDAR
BEGIN:VEVENT
SUMMARY:Montage Berlin
DTSTART:20261201T060000Z
DTEND:20261201T150000Z
END:VEVENT
BEGIN:VEVENT
SUMMARY:Arbeit\\, Dach
DTSTART;TZID=Europe/Berlin:20260701T070000
DTEND;TZID=Europe/Berlin:20260701T163000
END:VEVENT
BEGIN:VEVENT
SUMMARY:Zahnarzt
DTSTART:20261202T090000Z
DTEND:20261202T100000Z
END:VEVENT
BEGIN:VEVENT
SUMMARY:Baustelle
DTSTART;VALUE=DATE:20261210
DTEND;VALUE=DATE:20261211
END:VEVENT
BEGIN:VEVENT
SUMMARY:EKD Woche
DTSTART;TZID=Europe/Berlin:20261207T070000
DTEND;TZID=Europe/Berlin:20261207T153000
RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261217T000000Z
EXDATE;TZID=Europe/Berlin:20261209T070000
END:VEVENT
BEGIN:VEVENT
SUMMARY:EKD Woche
RECURRENCE-ID;TZID=Europe/Berlin:20261214T070000
DTSTART;TZID=Europe/Berlin:20261214T070000
DTEND;TZID=Europe/Berlin:20261214T153000
STATUS:CANCELLED
END:VEVENT
END:VCALENDAR`;

test('iCal: times in Berlin (winter UTC, summer local), hours, escapes', () => {
  const ev = parseIcs(ICS);
  assert.equal(ev.length, 6);
  assert.deepEqual([ev[0].d, ev[0].st, ev[0].en, ev[0].h], ['2026-12-01', '07:00', '16:00', 9]);
  assert.deepEqual([ev[1].s, ev[1].st, ev[1].en, ev[1].h], ['Arbeit, Dach', '07:00', '16:30', 9.5]);
  assert.deepEqual([ev[3].d, ev[3].st, ev[3].h], ['2026-12-10', '', 0]);
  assert.deepEqual(ev[4].ex, ['2026-12-09']);
  assert.equal(ev[5].x, 1);
});

test('iCal: work days by words, weekly repeats with exceptions and a cancelled day', () => {
  const days = workDays(parseIcs(ICS), 'Работа|Arbeit|Montage|EKD|Baustelle|🔧', '2026-12-05');
  assert.deepEqual(Object.keys(days).sort(), ['2026-12-01', '2026-12-07', '2026-12-10', '2026-12-16']);
  assert.equal(days['2026-12-07'].h, 8.5);
  assert.ok(!('2026-12-02' in days), 'dentist is not work');
  assert.ok(!('2026-07-01' in days), 'outside ±120 days');
  assert.deepEqual(workDays(parseIcs(ICS), '(', '2026-12-05'), {}, 'broken pattern matches nothing');
});
