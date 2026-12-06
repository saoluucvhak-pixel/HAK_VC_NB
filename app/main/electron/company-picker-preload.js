'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hakPicker', {
  list: () => ipcRenderer.invoke('companyPicker:list'),
  relink: (mst) => ipcRenderer.invoke('companyPicker:relink', String(mst)),
  remove: (mst) => ipcRenderer.invoke('companyPicker:remove', String(mst)),
  choose: (choice) => ipcRenderer.invoke('companyPicker:choose', choice)
});
