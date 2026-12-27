const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { openStore } = require('./store.cjs');

let store;

function wasmDir() {
  return path.join(__dirname, 'vendor');
}

async function createWindow() {
  store = await openStore(path.join(app.getPath('userData'), 'caremate-lab.sqlite'), wasmDir());
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 680,
    title: 'CareMate Laboratory',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.CAREMATE_DESKTOP_URL) {
    await window.loadURL(process.env.CAREMATE_DESKTOP_URL);
  } else {
    await window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function handle(channel, fn) {
  ipcMain.handle(channel, async (_event, ...args) => fn(...args));
}

app.whenReady().then(async () => {
  handle('desktop:deviceCode', () => store.deviceCode());
  handle('desktop:status', () => store.status());
  handle('desktop:setOnline', (online) => store.setOnline(online));
  handle('desktop:getMeta', (key) => store.getMeta(key));
  handle('desktop:setMeta', (key, value) => store.setMeta(key, value));
  handle('desktop:upsert', (resource) => store.upsert(resource));
  handle('desktop:get', (resourceType, id) => store.get(resourceType, id));
  handle('desktop:list', (resourceType) => store.list(resourceType));
  handle('desktop:enqueue', (item) => store.enqueue(item));
  handle('desktop:outbox', () => store.outbox());
  handle('desktop:updateOutbox', (item) => store.updateOutbox(item));
  handle('desktop:removeOutbox', (id) => store.removeOutbox(id));
  handle('desktop:mapId', (localId, resourceType, serverId) => store.mapId(localId, resourceType, serverId));
  handle('desktop:mappedId', (localId) => store.mappedId(localId));
  try {
    await createWindow();
  } catch (error) {
    console.error(error);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createWindow();
  }
});
