'use strict';

const { newStore } = require('../repo/createStore');
const { AuthService } = require('../services/AuthService');
const { RecoveryQa } = require('./recoveryQa');
const { AppError } = require('../../shared/errors');

function createExpiredRecoveryQa({ probe, manager, protector, publicKey, root, clock = Date.now }) {
  const unavailable = () => new AppError('FORBIDDEN', 'Cần đúng giấy phép đã hết hạn và hồ sơ công ty để khôi phục QA.');
  return {
    available() {
      const mst = publicKey && protector.isEncryptionAvailable() && manager.expiredOwner();
      if (!mst) return false;
      try {
        probe.verifyExpiredRecoveryProfile(mst);
        return true;
      } catch { return false; }
    },

    async run(action, payload, assertCaller) {
      if (!['begin', 'reset'].includes(action)) throw unavailable();
      assertCaller();
      const mst = publicKey && protector.isEncryptionAvailable() && manager.expiredOwner();
      if (!mst) throw unavailable();
      const profile = probe.verifyExpiredRecoveryProfile(mst);
      const store = newStore(profile.folder, {}, profile.kind).open({ credentialRecovery: true });
      try {
        if (store.installId !== profile.installId) throw unavailable();
        const auth = new AuthService(store);
        const assertBound = () => {
          assertCaller();
          const cfg = probe.readConfig();
          if (manager.expiredOwner() !== mst || cfg.dataFolder !== profile.folder || cfg.licenseBinding?.mst !== mst) {
            throw unavailable();
          }
        };
        const recovery = new RecoveryQa({ root, protector, publicKey, clock, context: () => {
          assertBound();
          return { license: { mstKey: mst }, machine: manager.machine(), store, auth };
        } });
        if (action === 'begin') return recovery.begin(payload.username, payload.renew === true);
        return await recovery.reset(payload, assertBound);
      } finally { store.close(); }
    },
  };
}

module.exports = { createExpiredRecoveryQa };
