const { app, BrowserWindow, Menu, ipcMain, protocol, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const DIST = path.join(__dirname, '..', 'dist');
const dataDir = () => path.join(app.getPath('userData'), 'phyce');
// Keys become file names, so only plain ones are allowed.
const fileFor = (key) => {
  if (!/^[a-z0-9_-]{1,64}$/i.test(key)) throw new Error('Bad save key');
  return path.join(dataDir(), key + '.json');
};
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

// VSync can only be chosen before the window exists, so it is read from the saved settings here.
let launch = {};
try { launch = readJson(fileFor('settings')) || {}; } catch { /* first run */ }
if (launch.vsync === false) {
  app.commandLine.appendSwitch('disable-frame-rate-limit');
  app.commandLine.appendSwitch('disable-gpu-vsync');
}
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 600,
    show: false, backgroundColor: '#f2f4ef', autoHideMenuBar: true,
    fullscreen: launch.fullscreen !== false,
    icon: path.join(DIST, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false },
  });
  // Alt+F4 quits, from fullscreen too.
  win.webContents.on('before-input-event', (e, k) => { if (k.type !== 'keyUp' && k.alt && k.key === 'F4') { e.preventDefault(); app.quit(); } });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://phyce/')) e.preventDefault(); });
  win.loadURL('app://phyce/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null); // its hidden shortcuts closed the window on Ctrl+W and reloaded it on Ctrl+R
    fs.mkdirSync(dataDir(), { recursive: true });
    protocol.handle('app', (req) => {
      const rel = decodeURIComponent(new URL(req.url).pathname);
      const file = path.normalize(path.join(DIST, rel));
      if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('Not found', { status: 404 });
      return net.fetch(pathToFileURL(file).toString());
    });
    ipcMain.handle('store:get', (_e, key) => readJson(fileFor(key)));
    ipcMain.handle('store:set', (_e, key, value) => {
      const file = fileFor(key), tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(value)); // write then rename, so a crash can't leave half a save
      fs.renameSync(tmp, file);
      return true;
    });
    ipcMain.handle('store:del', (_e, key) => { fs.rmSync(fileFor(key), { force: true }); return true; });
    ipcMain.handle('app:fullscreen', (_e, on) => { win.setFullScreen(!!on); });
    ipcMain.handle('app:quit', () => app.quit());
    ipcMain.handle('app:relaunch', () => { app.relaunch(); app.quit(); });
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
