'use strict';
/** Chuẩn bị giấy phép THỬ cho các test Electron chưa đóng gói: khóa thử + thư mục riêng; giấy phép dựng bằng chính mã sản xuất. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { LicenseManager } = require('../main/licensing/manager');
const { LicenseStore } = require('../main/licensing/store');
const { currentMachine } = require('../main/licensing/machineId');
const { parseCompany } = require('../main/licensing/company');
const L = require('./licensing-lib');

const plain = { protect: (b) => Buffer.from(b), unprotect: (b) => Buffer.from(b) };

/** @returns {{env:object, dir:string, issuer:object}} env gộp vào env của electron.launch */
/** Người cấp thử: khóa do CI sinh cho bản nghiệm thu đóng gói (DGVC_QA_ISSUER_PRIVATE) hoặc khóa ngẫu nhiên khi chạy bản chưa đóng gói. */
const testIssuer = () => (process.env.DGVC_QA_ISSUER_PRIVATE ? L.issuerFromPkcs8(process.env.DGVC_QA_ISSUER_PRIVATE) : L.makeIssuer());

function licensedEnv({ unit = 'DH', company = L.COMPANIES[unit], issuer = testIssuer(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dgvc-lic-e2e-')), seed = true, expiresInSec = 86400, clock = Date.now } = {}) {
  if (seed) {
    const m = new LicenseManager({ parseConfig: parseCompany, issuerKey: issuer.publicRaw, store: new LicenseStore(dir, plain), machine: currentMachine, now: clock });
    const { request } = m.begin();
    m.confirmResponse(L.responseCode(issuer, request));
    const now = Math.floor(clock() / 1000);
    m.importFile(L.setupFile(issuer, request, { config: company, issuedAt: now - 60, expiresAt: now + expiresInSec }));
  }
  return { dir, issuer, env: { DGVC_LICENSE_DIR: dir, DGVC_LICENSE_TEST_KEY: issuer.publicRaw } };
}

module.exports = { licensedEnv, testIssuer };
