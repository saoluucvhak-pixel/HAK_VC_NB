'use strict';
/** Cầu nối tối thiểu cho màn kích hoạt: lệnh cấp phép và khôi phục QA đã giới hạn ở tiến trình main. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hakLicense', {
  begin: () => ipcRenderer.invoke('license:begin'),
  copy: () => ipcRenderer.invoke('license:copy'),
  confirm: (text) => ipcRenderer.invoke('license:confirm', String(text || '').slice(0, 512)),
  importFile: () => ipcRenderer.invoke('license:import'),
  recoveryBegin: (username, renew) => ipcRenderer.invoke('license:expiredRecovery', 'begin', { username, renew }),
  recoveryReset: (payload) => ipcRenderer.invoke('license:expiredRecovery', 'reset', payload),
  close: () => ipcRenderer.send('license:close')
});
