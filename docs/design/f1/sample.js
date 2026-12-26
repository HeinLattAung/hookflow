// Sample data for the F1 design directions. Invented, but made with HookFlow's
// real retry schedule: 5 attempts, waiting 5 s, 30 s, 2 min and 10 min, each
// up to half longer. The receiver "warehouse" is down from 05:30 to 05:54.
const at = (h, m, s = 0) => h * 3600 + m * 60 + s;
const START = at(5, 20);
const NOW = at(6, 12);
const DOWN = [at(5, 30, 30), at(5, 54, 10)];
const ENDPOINTS = {
  warehouse: 'https://warehouse.example.com/hooks',
  email: 'https://email.example.com/hooks',
  billing: 'https://billing.example.com/hooks',
};

let seed = 11;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

const deliveries = [];
for (let time = START + 20, n = 1801; time < NOW - 40; n++) {
  const type = ['order.created', 'order.paid', 'order.shipped'][n % 3];
  for (const endpoint of Object.keys(ENDPOINTS)) {
    if (endpoint === 'billing' && type !== 'order.paid') continue;
    const slip = endpoint === 'email' && n % 13 === 0;
    const attempts = [];
    let when = time;
    for (const wait of [5, 30, 120, 600, 0]) {
      const down = endpoint === 'warehouse' && when > DOWN[0] && when < DOWN[1];
      const failed = down || (slip && attempts.length === 0);
      attempts.push({
        at: when,
        ok: !failed,
        status: failed ? 503 : 200,
        ms: Math.round(40 + 80 * random()),
      });
      if (!failed) break;
      when += Math.round(wait * (1 + random() / 2));
    }
    const last = attempts.at(-1);
    deliveries.push({
      id: `${n}-${endpoint}`,
      order: `ord_${n}`,
      type,
      endpoint,
      created: time,
      attempts,
      finished: last.at,
      state: last.ok ? 'delivered' : 'failed',
    });
  }
  time += 70 + Math.round(40 * random());
}
deliveries.reverse();
const failed = deliveries.filter((d) => d.state === 'failed');
const recovered = deliveries.filter(
  (d) => d.state === 'delivered' && d.attempts.length > 1,
);

const two = (n) => String(n).padStart(2, '0');
const clock = (t, seconds = true) =>
  `${two(Math.floor(t / 3600))}:${two(Math.floor(t / 60) % 60)}` +
  (seconds ? `:${two(t % 60)}` : '');
const span = (s) =>
  s < 60
    ? `${s} s`
    : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
const host = (d) => new URL(ENDPOINTS[d.endpoint]).host;
const payload = (d) => JSON.stringify({ orderId: d.order }, null, 2);

const mark = (ok) =>
  `<svg class="mark ${ok ? 'ok' : 'bad'}" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9"/><path d="${ok ? 'm6 10.3 2.8 2.7L14 7.4' : 'm7 7 6 6m0-6-6 6'}"/></svg>`;
const LOGO =
  '<svg class="logo" viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3v10a6 6 0 0 0 12 0V6" stroke="currentColor"/><path d="m13.5 9.5 4.5-4.5 4.5 4.5" stroke="var(--tip)"/></svg>';

/** Pretends to send again, so that the button can be tried. */
function replayButton(label, done) {
  const button = document.querySelector('[data-replay]');
  const result = document.querySelector('[data-result]');
  button.onclick = () => {
    button.disabled = true;
    button.textContent = 'Sending';
    setTimeout(() => {
      button.textContent = label;
      result.textContent = done;
    }, 900);
  };
}

const PAGES = {
  a: 'A, Route',
  b: 'B, Timetable',
  c: 'C, Night desk',
  overview: 'Chosen: Overview',
};
const current = document.documentElement.dataset.direction;
document.querySelector('#review').innerHTML =
  `<b>Design directions</b>${Object.entries(PAGES)
    .map(
      ([key, name]) =>
        `<a href="${key}.html"${key === current ? ' aria-current="page"' : ''}>${name}</a>`,
    )
    .join('')}<span>Sample data</span>`;
