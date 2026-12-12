'use strict';
/** Danh sách lệnh GHI của giao diện (renderer/writeActions.js) phải bao trùm mọi lệnh có `writes` trong đặc tả API
 *  và chỉ chứa lệnh có thật trong bảng ROUTES — để D.api không nuốt kết quả của lệnh ghi khi đổi màn (STALE_CONTEXT). */
const test = require('node:test');
const assert = require('node:assert/strict');
const SPEC = require('../shared/api_spec.json');
const W = require('../renderer/writeActions');
const fs = require('node:fs');
const path = require('node:path');

test('writeActions: mọi lệnh có `writes` trong đặc tả đều là lệnh ghi', () => {
  const missing = SPEC.actions.filter((a) => Array.isArray(a.writes) && a.writes.length && !W.isWriteAction(a.action)).map((a) => a.action);
  assert.deepEqual(missing, []);
});
test('writeActions: không có lệnh lạ (mọi mục đều có trong đặc tả hoặc bảng ROUTES)', () => {
  const router = fs.readFileSync(path.join(__dirname, '../main/api/router.js'), 'utf8');
  const known = new Set(SPEC.actions.map((a) => a.action));
  const unknown = W.WRITE_ACTIONS.filter((a) => !known.has(a) && !router.includes(`'${a}'`));
  assert.deepEqual(unknown, []);
});
test('writeActions: lệnh đọc không bị coi là ghi; cờ kind ghi đè', () => {
  assert.equal(W.isWriteAction('contracts.list'), false);
  assert.equal(W.isWriteAction('contracts.save'), true);
  assert.equal(W.isWriteAction('contracts.list', 'write'), true);
  assert.equal(W.isWriteAction('contracts.save', 'read'), false);
});
test('index.html nạp writeActions.js trước app.js', () => {
  const html = fs.readFileSync(path.join(__dirname, '../renderer/index.html'), 'utf8');
  assert.ok(html.indexOf('writeActions.js') > 0 && html.indexOf('writeActions.js') < html.indexOf('"app.js"'));
});

// Mọi lệnh trong ROUTES phải được PHÂN LOẠI rõ: lệnh ghi (writeActions.js) hoặc lệnh chỉ đọc/phiên (danh sách dưới đây).
// Thêm lệnh mới vào router mà quên phân loại → test đỏ, tránh để một lệnh ghi bị nuốt kết quả khi STALE_CONTEXT.
const READ_OR_SESSION = new Set(["setup.status", "setup.units", "auth.openLocal", "auth.logout", "auth.me", "meta.bootstrap", "system.health", "dialog.openFile", "dialog.openFolder", "dialog.saveFile", "system.openPath", "units.list", "vehicles.list", "vehicles.previewImport", "vehicles.usage", "vehicleKm.list", "vehicles.resolvePlate", "routes.list", "routes.priceLines", "contracts.routeSources", "contracts.routePrices", "contracts.priceChoices", "contracts.fuelStats", "routes.nextCode", "prices.list", "prices.catalog", "forms.list", "forms.get", "pricecodes.list", "pricecodes.get", "prices.preview", "contracts.list", "archive.years", "archive.preview", "contracts.usage", "contracts.vehicles", "contracts.suggestVehicles", "contracts.resolveSigners", "sync.list", "tickets.list", "tickets.get", "tickets.previewBulkDescriptive", "fuel.list", "import.previewRows", "import.list", "import.template", "periods.list", "periods.preview", "periods.get", "calc.trace", "calc.tickets", "calc.fuel", "validation.run", "reports.bkvc", "reports.bkct", "reports.pricing", "reports.invoice", "reports.html", "reports.export", "reports.misa", "reports.contractBasis", "reports.reconciliationStatement", "reports.fleetTimeline", "reports.tickets", "reports.fuel", "reports.volume", "reports.vehicleLog", "reports.print", "dashboard.summary", "audit.list", "config.list", "data.listBackups", "data.inspectBackup", "data.exportJson", "storage.info", "storage.stats", "storage.exportJson", "subcontract.preview", "subcontract.list", "subcontract.get", "subcontract.report", "subcontract.reportDetail", "subcontract.reportExport", "exchange.list", "reconcile.audit", "reconcile.compare", "reconcile.transitLoss", "reconcile.export"]);
test('writeActions: mọi lệnh của router đều được phân loại ghi / đọc', () => {
  const router = fs.readFileSync(path.join(__dirname, '../main/api/router.js'), 'utf8');
  const acts = [...router.matchAll(/^\s*'([a-zA-Z]+\.[a-zA-Z0-9_]+)':/gm)].map((m) => m[1]);
  assert.ok(acts.length > 150, 'đọc được bảng ROUTES');
  const unclassified = acts.filter((a) => !W.isWriteAction(a) && !READ_OR_SESSION.has(a));
  assert.deepEqual(unclassified, []);
  const both = acts.filter((a) => W.isWriteAction(a) && READ_OR_SESSION.has(a));
  assert.deepEqual(both, []);
});
