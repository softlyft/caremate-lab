const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('caremateDesktop', {
  deviceCode: () => ipcRenderer.invoke('desktop:deviceCode'),
  status: () => ipcRenderer.invoke('desktop:status'),
  setOnline: (online) => ipcRenderer.invoke('desktop:setOnline', online),
  getMeta: (key) => ipcRenderer.invoke('desktop:getMeta', key),
  setMeta: (key, value) => ipcRenderer.invoke('desktop:setMeta', key, value),
  upsert: (resource) => ipcRenderer.invoke('desktop:upsert', resource),
  get: (resourceType, id) => ipcRenderer.invoke('desktop:get', resourceType, id),
  list: (resourceType) => ipcRenderer.invoke('desktop:list', resourceType),
  enqueue: (item) => ipcRenderer.invoke('desktop:enqueue', item),
  outbox: () => ipcRenderer.invoke('desktop:outbox'),
  updateOutbox: (item) => ipcRenderer.invoke('desktop:updateOutbox', item),
  removeOutbox: (id) => ipcRenderer.invoke('desktop:removeOutbox', id),
  mapId: (localId, serverType, serverId) => ipcRenderer.invoke('desktop:mapId', localId, serverType, serverId),
  mappedId: (localId) => ipcRenderer.invoke('desktop:mappedId', localId),
});
