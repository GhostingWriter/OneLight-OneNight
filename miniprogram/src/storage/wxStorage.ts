// wx.storage 适配器：同步 API 包装为 Promise
import { StorageAdapter } from '../domain/persist';

export const wxStorage: StorageAdapter = {
  get(key) { return Promise.resolve(wx.getStorageSync(key) || null); },
  set(key, value) { wx.setStorageSync(key, value); return Promise.resolve(); },
};
