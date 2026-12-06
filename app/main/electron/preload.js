'use strict';
/** Cầu nối an toàn giao diện ↔ main: chỉ lộ api(action, payload, token) và logError(msg) — gửi lỗi của giao diện về nhật ký, không trả dữ liệu. */
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('dgvc', { api: (action, payload, token) => ipcRenderer.invoke('api', action, payload, token), logError: (msg) => ipcRenderer.send('client-log', String(msg).slice(0, 2000)), platform: process.platform,
  // khôi phục mật khẩu quản trị bằng giấy phép HAK: khóa riêng của phiên chỉ ở tiến trình main
  // sửa thông tin pháp lý = cập nhật từ giấy phép HAK (HAK4 → HAKA4 + .haksetup mới)
  licenseUpdate: { begin: (token) => ipcRenderer.invoke('licenseUpdate:begin', token), copy: (token) => ipcRenderer.invoke('licenseUpdate:copy', token), confirm: (token, t) => ipcRenderer.invoke('licenseUpdate:confirm', token, String(t || '').slice(0, 512)), importFile: (token) => ipcRenderer.invoke('licenseUpdate:importFile', token) },
  installAdmin: { setup: (enroll) => ipcRenderer.invoke('installAdmin:setup', enroll === true), status: (token) => ipcRenderer.invoke('installAdmin:status', token), enroll: (token, password) => ipcRenderer.invoke('installAdmin:enroll', token, password) },
  recoveryQa: { status: () => ipcRenderer.invoke('recoveryQa:status'), begin: (username, renew) => ipcRenderer.invoke('recoveryQa:begin', { username, renew }), reset: (payload) => ipcRenderer.invoke('recoveryQa:reset', payload) },
  recovery: { begin: () => ipcRenderer.invoke('recovery:begin'), copy: () => ipcRenderer.invoke('recovery:copy'), confirm: (t) => ipcRenderer.invoke('recovery:confirm', String(t || '').slice(0, 512)), verifyFile: () => ipcRenderer.invoke('recovery:verifyFile') } });
