// Reads and writes the WhatsApp messages the groups already use.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function readMessage(text, today = new Date()) {
  const movie = {}, people = [];
  const lines = String(text).replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, '').split(/\r?\n/);
  for (const raw of lines) {
    const row = raw.trim().match(/^\*?\d{1,3}\s*[).]\s*(.+)$/);
    if (row) {
      const paid = /[✅✔☑]/u.test(row[1]);
      const rest = row[1].replace(/[✅✔☑\ufe0f*_]/gu, '').trim();
      const plus = rest.match(/^(.*?)\s*\+\s*(\d{1,2})\s*$/);
      const name = (plus ? plus[1] : rest).trim();
      if (name) people.push({ name, size: plus ? Number(plus[2]) + 1 : 1, paid });
      continue;
    }
    const line = raw.replace(/[*_~]/g, '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
    const field = line.match(/^(movie|film|date|day|theatre|theater|cinema|venue|time|ticket price|price|ticket|bizum|organiser|organizer)(?:\s*(?:name|number|no\.?))?\s*[-–:]\s*(.+)$/i);
    if (field) {
      const label = field[1].toLowerCase(), value = field[2].trim();
      if (/movie|film/.test(label)) movie.title = value;
      else if (/date|day/.test(label)) movie.date = readDate(value, today) || movie.date;
      else if (/theat|cinema|venue/.test(label)) movie.theatre = value;
      else if (label === 'time') movie.time = readTime(value) || movie.time;
      else if (/price|ticket/.test(label)) { const n = value.match(/\d+(?:[.,]\d{1,2})?/); if (n) movie.price = Number(n[0].replace(',', '.')); }
      else if (label === 'bizum') movie.bizum = value.replace(/\D/g, '').replace(/^(00)?34(?=\d{9}$)/, '');
      else movie.organiser = value;
    } else if (!movie.title) {
      const t = line.match(/\bour\s+(.+?)(?:\s+(?:movie|film))?\s+(?:screening|show)\b/i) || line.match(/\bour\s+(.+?)\s+(?:movie|film)\b/i);
      if (t) movie.title = t[1];
    }
  }
  return { movie, people };
}

function readDate(s, today) {
  let d, m, y, x;
  if ((x = s.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/))) { d = +x[1]; m = +x[2]; y = +x[3]; }
  else {
    const month = MONTHS.findIndex(n => new RegExp('\\b' + n + '[a-z]*\\b', 'i').test(s.replace(/\d+(st|nd|rd|th)?/gi, ' ')));
    const day = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\b/i);
    if (month < 0 || !day) return '';
    d = +day[1]; m = month + 1; y = +(s.match(/\b20\d\d\b/) || [0])[0];
  }
  if (y && y < 100) y += 2000;
  if (!y) {
    // No year in the message means the next time this date comes round.
    y = today.getFullYear();
    if (new Date(y, m - 1, d + 1) <= today) y++;
  }
  const check = new Date(y, m - 1, d);
  if (check.getMonth() !== m - 1) return '';
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

function readTime(s) {
  const x = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*([ap])?\.?m?/i);
  if (!x) return '';
  let h = +x[1];
  if (x[3]) h = h % 12 + (/p/i.test(x[3]) ? 12 : 0);
  if (h > 23 || +(x[2] || 0) > 59) return '';
  return String(h).padStart(2, '0') + ':' + (x[2] || '00');
}

const money = n => '€' + (Number.isInteger(n) ? n : n.toFixed(2));
const niceDate = d => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
const niceTime = t => { const h = +t.slice(0, 2); return (h % 12 || 12) + t.slice(2) + (h < 12 ? ' AM' : ' PM'); };
const headcount = people => people.reduce((n, p) => n + p.size, 0);
const plus = p => p.size > 1 ? ' + ' + (p.size - 1) : '';
const isPaid = p => p.paid >= p.size;

function movieLines(m) {
  return ['🎬 *' + m.title + '*', '', '📅 ' + niceDate(m.date), '🕚 ' + niceTime(m.time), '🏢 ' + m.theatre, '💶 ' + money(m.price) + ' per person', '💳 Bizum: ' + m.bizum + (m.organiser ? ' (' + m.organiser + ')' : '')].join('\n');
}
function inviteMessage(m, link) {
  return movieLines(m) + (m.note ? '\n\n' + m.note : '') + '\n\nAdd your name here, pay by Bizum, then tap "I\'ve paid":\n' + link;
}
function listMessage(m, people, link) {
  return movieLines(m) + '\n\n' + people.map((p, i) => (i + 1) + ') ' + p.name + plus(p) + (isPaid(p) ? ' ✅' : '')).join('\n') + '\n\n👥 Total: ' + headcount(people) + '\n\n' + link;
}
function reminderMessage(m, people, link) {
  const due = people.filter(p => !isPaid(p));
  return '⏰ *' + m.title + '*, ' + niceDate(m.date) + '\n\nStill waiting for a Bizum from:\n' + due.map(p => '• ' + p.name + plus(p) + ': ' + money((p.size - p.paid) * m.price)).join('\n') + '\n\n💳 Bizum: ' + m.bizum + '\nThen tap "I\'ve paid" here:\n' + link;
}
