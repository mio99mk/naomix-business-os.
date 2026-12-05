import { assessBid } from './lib/qualification.mjs';
const form = document.querySelector('form');
const currency = new Intl.NumberFormat('mk', {style:'currency',currency:'EUR'});
for (const criterion of ['Квалификации', 'Осигурување', 'Достапност', 'Опрема']) {
  const label = document.createElement('label');
  label.textContent = criterion;
  const select = document.createElement('select');
  for (const [value, text] of [['unknown','Непроверено'], ['verified','Потврдено'], ['missing','Недостасува']]) {
    select.add(new Option(text, value));
  }
  label.append(select);
  document.querySelector('#criteria').append(label);
}
const result = form.querySelector('output');
form.addEventListener('input', () => {result.textContent = '';});
form.addEventListener('submit', event => {
  event.preventDefault();
  const field = name => form.elements.namedItem(name).valueAsNumber;
  const cents = name => Math.round(field(name) * 100);
  try {
    const bid = assessBid([...form.querySelectorAll('select')].map(el => el.value),
      cents('rate'), field('team'), field('hours'), cents('fixed'), cents('quote'));
    const status = bid.eligible ? 'Сите наведени услови се потврдени.' : 'Партнерот има непотврдени или неисполнети услови.';
    result.textContent = status + ' Трошоци ' + currency.format(bid.cost/100) +
      ' · Добивка ' + currency.format(bid.profit/100) + ' · Маржа ' + (bid.margin*100).toFixed(1) + '%';
  } catch (error) {result.textContent = error.message;}
});
