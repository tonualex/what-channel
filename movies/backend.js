// Movie list backend. Paste this whole file into Extensions > Apps Script in a
// Google Sheet and deploy it as a web app (steps in README.md).
// The page also loads this file in practice mode, so both run the same rules.

// Optional. If set, only people who know this code can create a screening.
// Set it in Apps Script only, never in the public repository.
const ORGANISER_CODE = '';

const MOVIE_COLS = ['id', 'key', 'title', 'date', 'time', 'theatre', 'price', 'bizum', 'organiser', 'seats', 'note', 'closed', 'created'];
const PERSON_COLS = ['movie', 'id', 'device', 'name', 'size', 'paid', 'received', 'created'];
const MAX_PARTY = 20;
const MAX_ROWS = 400;

class Problem extends Error {}

// "size" is how many people come. "paid" is how many tickets the person says
// they paid for, "received" how many the organiser has seen arrive.
function handle(req, store) {
  if (req.action === 'create') return createMovie(req, store);
  const movie = store.movie(String(req.id || ''));
  if (!movie) throw new Problem('This list was not found. Ask the organiser for the link again.');
  const admin = !!req.key && req.key === movie.key;
  const device = cleanDevice(req.device);
  const people = store.people(movie.id);

  if (req.action !== 'get') {
    const action = { edit: editMovie, join, update: updatePerson, claim, remove: removePerson }[req.action];
    if (!action) throw new Problem('Unknown request.');
    action({ req, store, movie, admin, device, people });
  }
  return view(movie, store.people(movie.id), admin, device);
}

function createMovie(req, store) {
  if (ORGANISER_CODE && req.code !== ORGANISER_CODE) return { needCode: true, wrong: !!req.code };
  const movie = Object.assign({ id: 'm' + randomId(9), key: 'k' + randomId(24), closed: '', created: new Date().toISOString() }, cleanMovie(req.movie || {}));
  const people = (Array.isArray(req.people) ? req.people : []).slice(0, MAX_ROWS).map(p => {
    const size = cleanSize(p.size);
    return newPerson(movie.id, '', cleanName(p.name), size, p.paid ? size : 0);
  });
  store.addMovie(movie);
  if (people.length) store.addPeople(people);
  return Object.assign(view(movie, people, true, ''), { key: movie.key });
}

function editMovie({ req, store, movie, admin }) {
  needAdmin(admin);
  if (req.movie) Object.assign(movie, cleanMovie(req.movie));
  if ('closed' in req) movie.closed = req.closed ? 'yes' : '';
  store.saveMovie(movie);
}

function join({ req, store, movie, admin, device, people }) {
  if (!device) throw new Problem('Please reload the page and try again.');
  const name = cleanName(req.name), size = cleanSize(req.size);
  // A repeated tap or a retry after a lost reply must not add the person twice.
  if (!admin && people.some(p => p.device === device && p.name.toLowerCase() === name.toLowerCase())) return;
  if (movie.closed && !admin) throw new Problem('This list is closed. Message the organiser.');
  if (people.length >= MAX_ROWS) throw new Problem('This list is full.');
  checkSeats(movie, people, size);
  store.addPeople([newPerson(movie.id, req.forOther ? '' : device, name, size, 0)]);
}

function updatePerson({ req, store, movie, admin, device, people }) {
  const p = findPerson(people, req.person);
  if (!admin && !(device && p.device === device)) throw new Problem('Only this person or the organiser can change this.');
  if ('name' in req) p.name = cleanName(req.name);
  if ('size' in req) {
    const size = cleanSize(req.size);
    if (size !== p.size && !admin) {
      if (movie.closed) throw new Problem('This list is closed. Message the organiser to change it.');
      if (size < p.received) throw new Problem('The organiser already has your money for ' + p.received + '. Message them to bring fewer people.');
    }
    if (size > p.size) checkSeats(movie, people, size - p.size);
    p.size = size;
    p.paid = Math.min(p.paid, size);
    p.received = Math.min(p.received, size);
  }
  if ('paid' in req) p.paid = req.paid ? p.size : p.received;
  if ('received' in req) {
    needAdmin(admin);
    p.received = req.received ? p.size : 0;
    if (req.received) p.paid = p.size;
  }
  store.savePerson(p);
}

function claim({ req, store, device, people }) {
  const p = findPerson(people, req.person);
  if (!device) throw new Problem('Please reload the page and try again.');
  if (p.device && p.device !== device) throw new Problem('Someone already said this is them. Message the organiser.');
  p.device = device;
  store.savePerson(p);
}

function removePerson({ req, store, admin, device, people }) {
  const p = people.find(x => x.id === req.person);
  if (!p) return;
  if (!admin && !(device && p.device === device)) throw new Problem('Only this person or the organiser can do this.');
  if (!admin && p.received) throw new Problem('The organiser already has your money. Message them to cancel.');
  store.removePerson(p);
}

// Never send device ids or the organiser key back to the page.
function view(movie, people, admin, device) {
  const m = Object.assign({}, movie, { closed: !!movie.closed });
  delete m.key;
  return {
    movie: m, admin,
    people: people.map(p => ({ id: p.id, name: p.name, size: p.size, paid: p.paid, received: p.received, mine: !!device && p.device === device, free: !p.device })),
  };
}

function newPerson(movie, device, name, size, paid) {
  return { movie, id: 'p' + randomId(9), device, name, size, paid, received: 0, created: new Date().toISOString() };
}
function findPerson(people, id) {
  const p = people.find(x => x.id === id);
  if (!p) throw new Problem('That name is no longer on the list.');
  return p;
}
function needAdmin(admin) {
  if (!admin) throw new Problem('Only the organiser can do this.');
}
function checkSeats(movie, people, extra) {
  if (!movie.seats) return;
  const left = movie.seats - people.reduce((n, p) => n + p.size, 0);
  if (extra > left) throw new Problem(left > 0 ? 'Only ' + left + (left === 1 ? ' seat is' : ' seats are') + ' left.' : 'All seats are taken. Message the organiser.');
}
function cleanText(v, max) {
  // A leading = + - or @ would turn into a formula in the sheet.
  return Array.from(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s=+\-@']+/, '')).slice(0, max).join('').trim();
}
function cleanName(v) {
  const name = cleanText(v, 40);
  if (!name) throw new Problem('Please write a name.');
  return name;
}
function cleanSize(v) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > MAX_PARTY) throw new Problem('Choose between 1 and ' + MAX_PARTY + ' people.');
  return n;
}
function cleanDevice(v) {
  return /^[a-z0-9]{16,40}$/.test(v || '') ? v : '';
}
function cleanMovie(m) {
  const out = {
    title: cleanText(m.title, 80), date: String(m.date || ''), time: String(m.time || ''), theatre: cleanText(m.theatre, 80),
    price: Math.round(Number(m.price) * 100) / 100, bizum: String(m.bizum || '').replace(/\D/g, '').replace(/^(00)?34(?=\d{9}$)/, ''),
    organiser: cleanText(m.organiser, 40), seats: Number(m.seats) || 0, note: cleanText(m.note, 300),
  };
  if (!out.title) throw new Problem('Please write the movie name.');
  if (!/^\d{4}-\d\d-\d\d$/.test(out.date)) throw new Problem('Please choose the date.');
  if (!/^\d\d:\d\d$/.test(out.time)) throw new Problem('Please choose the time.');
  if (!out.theatre) throw new Problem('Please write the theatre.');
  if (!(out.price >= 0 && out.price <= 500)) throw new Problem('Please check the ticket price.');
  if (!/^\d{9}$/.test(out.bizum)) throw new Problem('The Bizum number needs 9 digits.');
  if (!Number.isInteger(out.seats) || out.seats < 0 || out.seats > 5000) throw new Problem('Please check the number of seats.');
  return out;
}
function randomId(n) {
  let s = '';
  if (typeof Utilities !== 'undefined') while (s.length < n) s += Utilities.getUuid().replace(/-/g, '');
  else while (s.length < n) s += crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Math.random().toString(16).slice(2);
  return s.slice(0, n);
}

// ---- Google Sheet storage ----

function doGet() {
  return reply({ ok: true, message: 'The movie list backend is running.' });
}

function doPost(e) {
  let lock;
  try {
    const req = JSON.parse(e.postData.contents);
    if (req.action !== 'get') {
      lock = LockService.getScriptLock();
      if (!lock.tryLock(20000)) throw new Problem('Lots of people are saving right now. Please try again.');
    }
    const result = handle(req, sheetStore());
    SpreadsheetApp.flush();
    return reply(result);
  } catch (err) {
    if (!(err instanceof Problem)) console.error(err);
    return reply({ error: err instanceof Problem ? err.message : 'Something went wrong. Please try again.' });
  } finally {
    if (lock) lock.releaseLock();
  }
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}

function sheetStore() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const table = (name, cols, numbers) => {
    const open = () => {
      let sheet = book.getSheetByName(name);
      if (!sheet) {
        sheet = book.insertSheet(name);
        sheet.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
        sheet.setFrozenRows(1);
      }
      return sheet;
    };
    // Everything is stored as plain text, so the sheet cannot reformat dates or phone numbers.
    const write = (sheet, row, items) => sheet.getRange(row, 1, items.length, cols.length).setNumberFormat('@').setValues(items.map(o => cols.map(c => String(o[c]))));
    return {
      all() {
        const sheet = book.getSheetByName(name);
        if (!sheet || sheet.getLastRow() < 2) return [];
        return sheet.getRange(2, 1, sheet.getLastRow() - 1, cols.length).getDisplayValues().map((r, i) => {
          const o = {};
          cols.forEach((c, j) => { o[c] = numbers.includes(c) ? Number(r[j]) || 0 : r[j]; });
          Object.defineProperty(o, 'row', { value: i + 2 });
          return o;
        });
      },
      add(items) {
        const sheet = open(), start = sheet.getLastRow() + 1, missing = start + items.length - 1 - sheet.getMaxRows();
        if (missing > 0) sheet.insertRowsAfter(sheet.getMaxRows(), missing);
        write(sheet, start, items);
      },
      save(o) { write(open(), o.row, [o]); },
      remove(o) { open().deleteRow(o.row); },
    };
  };
  const movies = table('Movies', MOVIE_COLS, ['price', 'seats']);
  const people = table('People', PERSON_COLS, ['size', 'paid', 'received']);
  return {
    movie: id => movies.all().find(m => m.id && m.id === id),
    addMovie: m => movies.add([m]),
    saveMovie: m => movies.save(m),
    people: id => people.all().filter(p => p.movie === id),
    addPeople: list => people.add(list),
    savePerson: p => people.save(p),
    removePerson: p => people.remove(p),
  };
}
