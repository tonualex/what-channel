// A small stand-in for the Google Apps Script services backend.js uses.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto');

module.exports = function fakeGoogle({ code = '' } = {}) {
  const sheets = {};
  const makeSheet = () => {
    const rows = [];
    let max = 5;
    return {
      rows, getLastRow: () => rows.length, getMaxRows: () => max, setFrozenRows() {},
      insertRowsAfter: (_, n) => { max += n; }, deleteRow: r => { rows.splice(r - 1, 1); max--; },
      getRange(r, c, h, w) {
        if (r + h - 1 > max) throw new Error('Range is outside the sheet');
        const range = {
          setNumberFormat: () => range, setFontWeight: () => range,
          setValues(v) {
            if (v.length !== h || v.some(x => x.length !== w)) throw new Error('Wrong size');
            v.forEach((x, i) => { rows[r - 1 + i] = x.slice(); }); return range;
          },
          getDisplayValues: () => rows.slice(r - 1, r - 1 + h).map(x => x.slice(c - 1, c - 1 + w)),
        };
        return range;
      },
    };
  };
  const ctx = vm.createContext({
    console, Utilities: { getUuid: () => crypto.randomUUID() },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = makeSheet()) }) },
  });
  const src = fs.readFileSync(path.join(__dirname, '../backend.js'), 'utf8').replace("ORGANISER_CODE = ''", 'ORGANISER_CODE = ' + JSON.stringify(code));
  vm.runInContext(src, ctx);
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text);
  return { post, sheets };
};
