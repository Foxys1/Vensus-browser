const { app, BrowserWindow, ipcMain, session, dialog, shell } = require('electron');
const fs = require('fs');
const path = require('path');

console.log('Ultra Browser: main v0.9');

const DEFAULT_SETTINGS = {
  theme: 'dark',
  searchEngine: 'duckduckgo',
  saveHistory: true,
  doNotTrack: true,
  blockThirdPartyCookies: false,
  blockTrackers: true,
  permissions: 'ask',
  dns: 'off',
  customDns: '',
  animSpeed: 1,
  hardwareAcceleration: true,
  backgroundThrottling: true,
  sleepEnabled: true,
  sleepTimeout: 300,
  clearCacheOnExit: false,
    restoreSession: true,
  autoplayBlocked: true,
  toolbar: { home: true, star: true, downloads: true, privateTab: true }
};

const DNS_PROVIDERS = {
  off: null,
  cloudflare: 'https://cloudflare-dns.com/dns-query',
  google: 'https://dns.google/dns-query',
  quad9: 'https://dns.quad9.net/dns-query',
  adguard: 'https://dns.adguard-dns.com/dns-query',
  xbox: 'https://xbox-dns.ru/dns-query'
};

const TRACKER_DOMAINS = [
  'google-analytics.com',
  'googletagmanager.com',
  'doubleclick.net',
  'scorecardresearch.com',
  'quantserve.com',
  'chartbeat.com',
  'hotjar.com',
  'krxd.net',
  'outbrain.com',
  'taboola.com',
  'facebook.net',
  'connect.facebook.net',
  'adservice.google.com',
  'pagead2.googlesyndication.com',
  'mc.yandex.ru'
];

let settings = { ...DEFAULT_SETTINGS };
let settingsPath = '';

function ensureSettingsPath() {
  if (!settingsPath) {
    settingsPath = path.join(app.getPath('userData'), 'ultra-browser-settings.json');
  }
  return settingsPath;
}

function loadSettings() {
  try {
    const file = ensureSettingsPath();
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8');
      settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (error) {
    settings = { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  try {
    fs.writeFileSync(ensureSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch (error) {
    console.error('Не удалось сохранить настройки:', error);
  }
}

loadSettings();

if (settings.hardwareAcceleration === false) {
  app.disableHardwareAcceleration();
}

if (settings.autoplayBlocked !== false) {
  app.commandLine.appendSwitch('autoplay-policy', 'user-gesture-required');
}

const dohTemplate =
  settings.dns === 'custom'
    ? typeof settings.customDns === 'string' && settings.customDns.startsWith('https://')
      ? settings.customDns
      : null
    : DNS_PROVIDERS[settings.dns] || null;

// Любая тёмная тема браузера автоматически делает сайты тёмными
if (settings.theme !== 'light') {
  app.commandLine.appendSwitch('force-dark-mode');
  app.commandLine.appendSwitch('enable-features', 'WebContentsForceDark');
}

let mainWindow = null;

function isSafeNavigation(url) {
  if (!url || url === 'about:blank') return true;

  try {
    const parsed = new URL(url);
    return ['http:', 'https:', 'about:', 'chrome-error:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function isTracker(url) {
  try {
    const hostname = new URL(url).hostname;
    return TRACKER_DOMAINS.some((d) => hostname === d || hostname.endsWith('.' + d));
  } catch {
    return false;
  }
}

function sendToUi(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function setupSessionSecurity(targetSession) {
  targetSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const requestHeaders = { ...details.requestHeaders };

    if (settings.doNotTrack) {
      requestHeaders['DNT'] = '1';
    } else {
      delete requestHeaders['DNT'];
    }

    callback({ requestHeaders });
  });

  targetSession.webRequest.onBeforeRequest((details, callback) => {
    if (settings.blockTrackers && isTracker(details.url)) {
      callback({ cancel: true });
    } else {
      callback({});
    }
  });

  targetSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (settings.permissions !== 'ask') {
      callback(false);
      return;
    }

    dialog
      .showMessageBox(mainWindow, {
        type: 'question',
        buttons: ['Разрешить', 'Запретить'],
        defaultId: 1,
        cancelId: 1,
        title: 'Запрос разрешения',
        message: `Сайт запрашивает: ${permission}`,
        detail: webContents.getURL()
      })
      .then(({ response }) => callback(response === 0))
      .catch(() => callback(false));
  });
}

function setupDownloads(targetSession) {
  targetSession.on('will-download', (event, item) => {
    const filename = item.getFilename();
    const dir = app.getPath('downloads');

    const ext = path.extname(filename);
    const base = path.basename(filename, ext);

    let savePath = path.join(dir, filename);
    let counter = 0;
    while (fs.existsSync(savePath)) {
      counter += 1;
      savePath = path.join(dir, `${base} (${counter})${ext}`);
    }

    item.setSavePath(savePath);
    sendToUi('download:event', { type: 'start', filename });

    item.on('updated', (e, state) => {
      if (state === 'progressing') {
        sendToUi('download:event', {
          type: 'progress',
          filename,
          received: item.getReceivedBytes(),
          total: item.getTotalBytes()
        });
      }
    });

    item.once('done', (e, state) => {
      if (state === 'completed') {
        sendToUi('download:event', { type: 'done', filename, path: savePath });
      } else {
        sendToUi('download:event', { type: 'cancelled', filename });
      }
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 940,
    minHeight: 600,
    backgroundColor: '#202124',
    title: 'Vensus',
    icon: fs.existsSync(path.join(__dirname, 'assets', 'icon.png'))
      ? path.join(__dirname, 'assets', 'icon.png')
      : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false
    }
  });

  mainWindow.removeMenu();

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') {
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  ensureSettingsPath();

  setupSessionSecurity(session.defaultSession);
  setupSessionSecurity(session.fromPartition('private'));

  setupDownloads(session.defaultSession);
  setupDownloads(session.fromPartition('private'));

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('web-contents-created', (event, contents) => {
  if (contents.getType() === 'webview') {
    contents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown' || !input.control || input.alt || input.meta) return;

      const map = {
        KeyH: 'h',
        KeyD: 'd',
        KeyL: 'l',
        KeyT: 't',
        KeyF: 'find',
        KeyP: 'print',
        KeyR: 'reload',
        F5: 'reload',
        KeyEqual: 'zoomin',
        KeyMinus: 'zoomout',
        Digit0: 'zoomreset'
      };

      if (input.shift && input.code !== 'KeyT') return;

      const key = map[input.code];
      if (key) {
        event.preventDefault();
        const action = input.shift && input.code === 'KeyT' ? 'restore' : key;
        sendToUi('ui:shortcut', action);
      }
    });
  }

  contents.setWindowOpenHandler(({ url }) => {
    if (mainWindow && !mainWindow.isDestroyed() && isSafeNavigation(url)) {
      sendToUi('browser:new-tab', url);
    }
    return { action: 'deny' };
  });

  contents.on('will-navigate', (event, url) => {
    if (!isSafeNavigation(url)) {
      event.preventDefault();
    }
  });

  contents.on('will-redirect', (event, url) => {
    if (!isSafeNavigation(url)) {
      event.preventDefault();
    }
  });
});

app.on('will-attach-webview', (event, webPreferences, params) => {
  if (params.src && !isSafeNavigation(params.src)) {
    event.preventDefault();
    return;
  }

  webPreferences.nodeIntegration = false;
  webPreferences.contextIsolation = true;
  webPreferences.sandbox = true;
  webPreferences.webSecurity = true;
  webPreferences.allowRunningInsecureContent = false;
  webPreferences.allowPopups = false;
  webPreferences.backgroundThrottling = settings.backgroundThrottling !== false;

  if (params.partition !== 'private') {
    delete webPreferences.partition;
  }
});

ipcMain.handle('settings:get', () => settings);

ipcMain.handle('settings:set', async (event, patch) => {
  const previous = { ...settings };

  if (patch && typeof patch === 'object') {
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (key in patch) {
        settings[key] = patch[key];
      }
    }
  }

  const allowedSearchEngines = ['duckduckgo', 'google', 'bing', 'startpage'];
  if (!allowedSearchEngines.includes(settings.searchEngine)) {
    settings.searchEngine = DEFAULT_SETTINGS.searchEngine;
  }

  if (!['ask', 'deny'].includes(settings.permissions)) {
    settings.permissions = 'ask';
  }

  const allowedThemes = ['dark', 'light', 'oled', 'ocean', 'sunset'];
  if (!allowedThemes.includes(settings.theme)) {
    settings.theme = 'dark';
  }

  const allowedDns = [...Object.keys(DNS_PROVIDERS), 'custom'];
  if (!allowedDns.includes(settings.dns)) {
    settings.dns = 'off';
  }
  if (typeof settings.customDns !== 'string') {
    settings.customDns = '';
  }

  const speed = Number(settings.animSpeed);
  settings.animSpeed = [1, 2, 3, 4].includes(speed) ? speed : 1;

  settings.blockTrackers = Boolean(settings.blockTrackers);
  settings.sleepEnabled = settings.sleepEnabled !== false;

  const timeout = Number(settings.sleepTimeout);
  settings.sleepTimeout = Number.isFinite(timeout) ? Math.min(3600, Math.max(30, timeout)) : 300;

  if (settings.toolbar && typeof settings.toolbar === 'object') {
    settings.toolbar = {
      home: settings.toolbar.home !== false,
      star: settings.toolbar.star !== false,
      downloads: settings.toolbar.downloads !== false,
      privateTab: settings.toolbar.privateTab !== false
    };
  } else {
    settings.toolbar = { ...DEFAULT_SETTINGS.toolbar };
  }

  saveSettings();

  const restartRequired =
    previous.hardwareAcceleration !== settings.hardwareAcceleration ||
    previous.backgroundThrottling !== settings.backgroundThrottling ||
    previous.autoplayBlocked !== settings.autoplayBlocked ||
    previous.dns !== settings.dns ||
    previous.customDns !== settings.customDns ||
    previous.theme !== settings.theme;

  sendToUi('settings:changed', settings);

  return { settings, restartRequired };
});

ipcMain.handle('privacy:clear', async (event, options = {}) => {
  const opts = {
    cache: false,
    cookies: false,
    storage: false,
    history: false,
    partitions: ['default', 'private'],
    ...options
  };

  const results = [];

  for (const partition of opts.partitions) {
    let targetSession;

    try {
      targetSession =
        partition === 'default' ? session.defaultSession : session.fromPartition(partition);
    } catch (error) {
      results.push({ partition, ok: false, error: String(error) });
      continue;
    }

    try {
      if (opts.cache) {
        await targetSession.clearCache();
      }

      const storages = [];
      if (opts.cookies) storages.push('cookies');
      if (opts.storage) {
        storages.push(
          'localstorage',
          'indexeddb',
          'websql',
          'serviceworkers',
          'cachestorage',
          'shadercache',
          'filesystem'
        );
      }

      if (storages.length > 0) {
        await targetSession.clearStorageData({ storages });
      }

      results.push({ partition, ok: true });
    } catch (error) {
      results.push({ partition, ok: false, error: String(error) });
    }
  }

  if (opts.history) {
    sendToUi('history:clear');
  }

  return results;
});

ipcMain.handle('downloads:openFolder', () => {
  shell.openPath(app.getPath('downloads'));
});

ipcMain.handle('downloads:openFile', (event, filePath) => {
  if (typeof filePath === 'string' && fs.existsSync(filePath)) {
    shell.openPath(filePath);
  }
});

ipcMain.handle('downloads:showInFolder', (event, filePath) => {
  if (typeof filePath === 'string' && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
  }
});

ipcMain.handle('downloads:deleteFile', (event, filePath) => {
  if (typeof filePath !== 'string') return false;

  const dir = app.getPath('downloads');
  const resolved = path.resolve(filePath);

  if (!resolved.startsWith(dir + path.sep)) return false;

  try {
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
      return true;
    }
  } catch (error) {
    console.error(error);
  }

  return false;
});

ipcMain.handle('app:restart', () => {
  app.relaunch();
  app.exit(0);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    if (settings.clearCacheOnExit) {
      try {
        session.defaultSession.clearCache();
        session.fromPartition('private').clearCache();
      } catch (error) {
        // ignore
      }
    }
    app.quit();
  }
});