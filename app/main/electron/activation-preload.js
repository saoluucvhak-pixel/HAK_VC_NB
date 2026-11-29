'use strict';
/** Cầu nối tối thiểu cho màn kích hoạt: chỉ 5 lệnh, không lộ khóa riêng của phiên (khóa ở lại tiến trình main). */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hakLicense', {
  begin: () => ipcRenderer.invoke('license:begin'),
  copy: () => ipcRenderer.invoke('license:copy'),
  confirm: (text) => ipcRenderer.invoke('license:confirm', String(text || '').slice(0, 512)),
  importFile: () => ipcRenderer.invoke('license:import'),
  close: () => ipcRenderer.send('license:close')
});
