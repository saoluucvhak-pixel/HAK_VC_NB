'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hakPicker', {
  list: () => ipcRenderer.invoke('companyPicker:list'),
  choose: (choice) => ipcRenderer.invoke('companyPicker:choose', choice)
});
