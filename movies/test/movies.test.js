const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const fakeGoogle = require('./fake-google.js');

const wa = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../whatsapp.js'), 'utf8'), wa);
const read = (t, d) => JSON.parse(JSON.stringify(wa.readMessage(t, d)));

const movie = { title: 'Test Film', date: '2027-01-03', time: '10:50', theatre: 'Test Cinema', price: 12, bizum: '600 000 000', seats: 0 };
const A = 'a'.repeat(32), B = 'b'.repeat(32);
const setup = (extra = {}, opts) => {
  const g = fakeGoogle(opts), d = g.post({ action: 'create', movie: { ...movie, ...extra } });
  return { ...g, id: d.movie.id, key: d.key };
};

test('a person joins, pays and is confirmed', () => {
  const { post, id, key } = setup();
  let p = post({ action: 'join', id, device: A, name: 'Asha', size: 4 }).people[0];
  assert.deepEqual([p.size, p.paid, p.mine], [4, 0, true]);
  p = post({ action: 'update', id, device: A, person: p.id, paid: true }).people[0];
  assert.deepEqual([p.paid, p.received], [4, 0]);
  p = post({ action: 'update', id, key, person: p.id, received: true }).people[0];
  assert.deepEqual([p.paid, p.received, p.mine], [4, 4, false]);
  // Two more people: only the extra two are owed.
  p = post({ action: 'update', id, device: A, person: p.id, size: 6 }).people[0];
  assert.deepEqual([p.size, p.paid, p.received], [6, 4, 4]);
  assert.match(post({ action: 'update', id, device: A, person: p.id, size: 2 }).error, /already has your money/);
  assert.match(post({ action: 'remove', id, device: A, person: p.id }).error, /already has your money/);
});

test('people cannot change each other or use organiser actions', () => {
  const { post, id } = setup();
  const d = post({ action: 'join', id, device: A, name: 'Asha', size: 1 }), person = d.people[0].id;
  for (const req of [{ action: 'update', person, paid: true }, { action: 'remove', person }, { action: 'claim', person }, { action: 'edit', closed: true }])
    assert.ok(post({ ...req, id, device: B, key: 'wrong' }).error, req.action);
  assert.ok(post({ action: 'update', id, device: A, person, received: true }).error);
  assert.ok(!JSON.stringify(post({ action: 'get', id, device: B })).match(/"key"|aaaaaaaa/));
});

test('limits: seats, closed list, double taps, organiser code', () => {
  const { post, id, key } = setup({ seats: 3 });
  post({ action: 'join', id, device: A, name: 'Asha', size: 2 });
  assert.equal(post({ action: 'join', id, device: A, name: 'asha', size: 2 }).people.length, 1);
  assert.match(post({ action: 'join', id, device: B, name: 'Bala', size: 2 }).error, /Only 1 seat is left/);
  post({ action: 'edit', id, key, closed: true });
  assert.match(post({ action: 'join', id, device: B, name: 'Bala', size: 1 }).error, /closed/);
  const g = fakeGoogle({ code: 'secret' });
  assert.equal(g.post({ action: 'create', movie }).needCode, true);
  assert.ok(g.post({ action: 'create', movie, code: 'secret' }).key);
});

test('an imported list grows the sheet and can be claimed once', () => {
  const g = fakeGoogle();
  const d = g.post({ action: 'create', movie, people: Array.from({ length: 60 }, (_, i) => ({ name: 'P' + i, size: 2, paid: i % 2 === 0 })) });
  assert.equal(g.sheets.People.rows.length, 61);
  const id = d.movie.id, person = d.people[1].id;
  assert.equal(g.post({ action: 'claim', id, device: A, person }).people[1].mine, true);
  assert.ok(g.post({ action: 'claim', id, device: B, person }).error);
  const after = g.post({ action: 'remove', id, device: A, person }).people;
  assert.equal(after.length, 59);
  assert.ok(!after.some(p => p.name === 'P1'));
});

test('bad input is refused and formulas are defused', () => {
  const { post, id } = setup();
  for (const size of [0, -1, 1.5, 21, 'x']) assert.ok(post({ action: 'join', id, device: A, name: 'X', size }).error);
  assert.ok(post({ action: 'join', id, device: A, name: ' = ', size: 1 }).error);
  assert.equal(post({ action: 'join', id, device: A, name: '=HYPERLINK("x")', size: 1 }).people[0].name, 'HYPERLINK("x")');
  assert.ok(post({ action: 'nope', id }).error);
  assert.ok(post({ action: 'get', id: 'gone' }).error);
  assert.ok(post({ action: 'create', movie: { ...movie, bizum: '123' } }).error);
});

test('reads both WhatsApp styles', () => {
  const now = new Date(2026, 11, 31);
  const a = read('🎬 Hi all!\n\nOur Test Film movie screening is confirmed! 😊\n\n📅 *Date: Sunday, 3rd January* \n🏢 Theatre: Test Cinema\n🕚 *Time: 10:50 AM* \n💶 *Ticket Price: €12 per person* \n💳 *Bizum: 600000000* \n\nCurrent List:\n\n1) Asha + 3 ✅\n2) Bala\n3) Chitra✅️\n👥 Total: 6 Members', now);
  assert.deepEqual(a.movie, { title: 'Test Film', date: '2027-01-03', theatre: 'Test Cinema', time: '10:50', price: 12, bizum: '600000000' });
  assert.deepEqual(a.people, [{ name: 'Asha', size: 4, paid: true }, { name: 'Bala', size: 1, paid: false }, { name: 'Chitra', size: 1, paid: true }]);
  const b = read('Movie - Second Film 3\nDate - May 30th\nTheatre - Verdi\nTime - 7:15 PM\nPrice - 13,50€\nBizum - +34 600 000 001\n\n1. Asha Rao +1✅\n2. Bala +2 ', now);
  assert.deepEqual(b.movie, { title: 'Second Film 3', date: '2027-05-30', theatre: 'Verdi', time: '19:15', price: 13.5, bizum: '600000001' });
  assert.deepEqual(b.people, [{ name: 'Asha Rao', size: 2, paid: true }, { name: 'Bala', size: 3, paid: false }]);
});
