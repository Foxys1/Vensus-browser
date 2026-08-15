console.log('%cVensus: renderer v1.1 загружен', 'color:#8ab4f8;font-weight:bold;');

let settings = {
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

const SHORTCUTS = [
  { name: 'YouTube', url: 'https://www.youtube.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Википедия', url: 'https://ru.wikipedia.org' },
  { name: 'Хабр', url: 'https://habr.com' }
];

const ENGINE_NAMES = {
  duckduckgo: 'DuckDuckGo',
  google: 'Google',
  bing: 'Bing',
  startpage: 'Startpage'
};

const tabs = new Map();
const downloads = [];
const closedTabs = [];
let downloadCounter = 0;
let activeTabId = null;
let tabCounter = 0;
let dragTab = null;
let elements = {};

document.addEventListener('DOMContentLoaded', init);

function $(id) {
  return document.getElementById(id);
}

function on(el, type, fn) {
  if (el) el.addEventListener(type, fn);
}

function animMs(base) {
  return base * (Number(settings.animSpeed) || 1);
}

function showEl(el) {
  if (!el) return;
  el.classList.remove('closing-menu', 'closing-fade', 'closing-panel', 'hidden');
}

function animateHide(el, cls) {
  if (!el || el.classList.contains('hidden')) return;
  el.classList.add(cls);
  setTimeout(() => {
    el.classList.remove(cls);
    el.classList.add('hidden');
  }, animMs(170));
}

function applyAnimSpeed() {
  document.documentElement.style.setProperty('--as', String(Number(settings.animSpeed) || 1));
}

async function init() {
  elements = {
    tabs: $('tabs'),
    newTab: $('newTab'),
    back: $('back'),
    forward: $('forward'),
    reload: $('reload'),
    home: $('home'),
    url: $('url'),
    star: $('star'),
    downloadsButton: $('downloadsButton'),
    downloadsBadge: $('downloadsBadge'),
    downloadsPanel: $('downloadsPanel'),
    downloadsList: $('downloadsList'),
    downloadsOpenFolder: $('downloadsOpenFolder'),
    downloadsClear: $('downloadsClear'),
    downloadsClose: $('downloadsClose'),
    privateTab: $('privateTab'),
    menuButton: $('menuButton'),
    menu: $('menu'),
    menuNewTab: $('menuNewTab'),
    menuNewPrivate: $('menuNewPrivate'),
    menuHistory: $('menuHistory'),
    menuDownloads: $('menuDownloads'),
    menuSettings: $('menuSettings'),
    menuRestart: $('menuRestart'),
    webviews: $('webviews'),
    errorOverlay: $('errorOverlay'),
    errorUrl: $('errorUrl'),
    errorRetry: $('errorRetry'),
    findBar: $('findBar'),
    findInput: $('findInput'),
    findCount: $('findCount'),
    findPrev: $('findPrev'),
    findNext: $('findNext'),
    findClose: $('findClose'),
    newtab: $('newtab'),
    newtabSearch: $('newtabSearch'),
    newtabShortcuts: $('newtabShortcuts'),
    bookmarksBar: $('bookmarksBar'),
    settingsOverlay: $('settingsOverlay'),
    closeSettings: $('closeSettings'),
    settingsNav: $('settingsNav'),
    themeSelect: $('themeSelect'),
    animSpeed: $('animSpeed'),
    searchEngineSelect: $('searchEngineSelect'),
    toolbarHome: $('toolbarHome'),
    toolbarStar: $('toolbarStar'),
    toolbarDownloads: $('toolbarDownloads'),
    toolbarPrivate: $('toolbarPrivate'),
    saveHistory: $('saveHistory'),
    doNotTrack: $('doNotTrack'),
    blockTrackers: $('blockTrackers'),
    blockThirdPartyCookies: $('blockThirdPartyCookies'),
    dnsSelect: $('dnsSelect'),
    customDns: $('customDns'),
    customDnsRow: $('customDnsRow'),
    permissionsSelect: $('permissionsSelect'),
    hardwareAcceleration: $('hardwareAcceleration'),
    backgroundThrottling: $('backgroundThrottling'),
    sleepEnabled: $('sleepEnabled'),
    sleepTimeout: $('sleepTimeout'),
    clearCacheOnExit: $('clearCacheOnExit'),
    restoreSession: $('restoreSession'),
    autoplayBlocked: $('autoplayBlocked'),
    clearCache: $('clearCache'),
    clearCookies: $('clearCookies'),
    clearStorage: $('clearStorage'),
    clearHistory: $('clearHistory'),
    clearMemory: $('clearMemory'),
    historyOverlay: $('historyOverlay'),
    closeHistory: $('closeHistory'),
    historySearch: $('historySearch'),
    historyList: $('historyList'),
    clearHistoryAll: $('clearHistoryAll')
  };

  if (!window.browser) {
    showToast('Browser API недоступен. Запускай проект через Electron.');
    return;
  }

  try {
    settings = await window.browser.getSettings();
  } catch (error) {
    console.error('Не удалось получить настройки:', error);
  }

  applyAnimSpeed();
  applyTheme();
  applyToolbar();
  populateSettings();
  buildShortcuts();
  updateNewtabPlaceholder();
  renderBookmarksBar();
  renderDownloads();
  bindEvents();

  window.addEventListener('beforeunload', saveSession);

  let restored = false;
  if (settings.restoreSession !== false) {
    try {
      const sess = JSON.parse(localStorage.getItem('vensusSession') || 'null');
      if (sess && Array.isArray(sess.tabs) && sess.tabs.length > 0) {
        for (const t of sess.tabs.slice(0, 15)) {
          createTab(t.url, Boolean(t.isPrivate));
        }
        const ids = [...tabs.keys()];
        const target = ids[Math.min(sess.activeIndex || 0, ids.length - 1)];
        if (target) activateTab(target);
        restored = true;
      }
    } catch {
      // ignore
    }
  }

  if (!restored) {
    createTab();
  }

  if (window.browser.onNewTab) {
    window.browser.onNewTab((url) => createTab(url));
  }

  if (window.browser.onSettingsChanged) {
    window.browser.onSettingsChanged((newSettings) => {
      settings = newSettings;
      applyAnimSpeed();
      applyTheme();
      applyToolbar();
      populateSettings();
      updateNewtabPlaceholder();

      tabs.forEach((state) => {
        if (state.id === activeTabId) clearSleepTimer(state);
        else scheduleSleep(state);
      });
    });
  }

  if (window.browser.onHistoryClear) {
    window.browser.onHistoryClear(() => {
      localStorage.removeItem('history');
      renderHistory(elements.historySearch ? elements.historySearch.value : '');
    });
  }

  if (window.browser.onShortcut) {
    window.browser.onShortcut((key) => {
      if (key === 'h') openHistory();
      if (key === 'd') toggleBookmark();
      if (key === 'l' && elements.url) elements.url.focus();
      if (key === 't') createTab();
      if (key === 'restore') restoreTab();
      if (key === 'reload') reloadPage();
      if (key === 'find') openFind();
      if (key === 'print') printActive();
      if (key === 'zoomin') zoomActive('in');
      if (key === 'zoomout') zoomActive('out');
      if (key === 'zoomreset') zoomActive('reset');
      if (key === 'tabnext') cycleTab(1);
      if (key === 'tabprev') cycleTab(-1);
    });
  }

  if (window.browser.onNav) {
    window.browser.onNav((dir) => {
      if (dir === 'back') goBack();
      if (dir === 'forward') goForward();
    });
  }

  if (window.browser.onDownloadEvent) {
    window.browser.onDownloadEvent((ev) => {
      if (ev.type === 'start') {
        downloadCounter += 1;
        downloads.unshift({
          id: downloadCounter,
          filename: ev.filename,
          status: 'active',
          percent: 0,
          path: null
        });
        if (downloads.length > 50) downloads.pop();
        renderDownloads();
        showToast(`Загрузка: ${ev.filename}`);
      }

      if (ev.type === 'progress') {
        const d = downloads.find((x) => x.filename === ev.filename && x.status === 'active');
        if (d) {
          d.percent = ev.total > 0 ? Math.round((ev.received / ev.total) * 100) : -1;
          renderDownloads();
        }
      }

      if (ev.type === 'done') {
        const d = downloads.find((x) => x.filename === ev.filename && x.status === 'active');
        if (d) {
          d.status = 'done';
          d.path = ev.path;
        }
        renderDownloads();
        showToast(`Сохранено: ${ev.filename}`);
      }

      if (ev.type === 'cancelled') {
        const d = downloads.find((x) => x.filename === ev.filename && x.status === 'active');
        if (d) d.status = 'cancelled';
        renderDownloads();
      }
    });
  }
}

function bindEvents() {
  on(elements.newTab, 'click', () => createTab());

  on(elements.back, 'click', goBack);
  on(elements.forward, 'click', goForward);
  on(elements.reload, 'click', reloadPage);
  on(elements.home, 'click', goHome);
  on(elements.star, 'click', toggleBookmark);
  on(elements.privateTab, 'click', () => createTab(null, true));

  on(elements.downloadsButton, 'click', (event) => {
    event.stopPropagation();
    if (elements.downloadsPanel && elements.downloadsPanel.classList.contains('hidden')) {
      showEl(elements.downloadsPanel);
    } else {
      animateHide(elements.downloadsPanel, 'closing-menu');
    }
  });

  on(elements.downloadsOpenFolder, 'click', () => {
    if (window.browser.openDownloads) window.browser.openDownloads();
  });

  on(elements.downloadsClear, 'click', () => {
    downloads.length = 0;
    renderDownloads();
  });

  on(elements.downloadsClose, 'click', () => {
    closeDownloads();
  });

  on(elements.errorRetry, 'click', () => {
    hideError();
    const s = getActive();
    if (s && s.view) {
      try { s.view.reload(); } catch { /* ignore */ }
    }
  });

  on(elements.url, 'keydown', (event) => {
    if (event.key === 'Enter') {
      navigate(elements.url.value);
    }
  });

  on(elements.url, 'focus', () => elements.url.select());

  on(elements.newtabSearch, 'keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      const query = elements.newtabSearch.value.trim();
      if (!query) return;
      navigate(query);
      elements.newtabSearch.value = '';
    }
  });

  on(elements.findInput, 'input', () => runFind(true, false));
  on(elements.findInput, 'keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      runFind(!event.shiftKey, true);
    }
    if (event.key === 'Escape') {
      closeFind();
    }
  });
  on(elements.findNext, 'click', () => runFind(true, true));
  on(elements.findPrev, 'click', () => runFind(false, true));
  on(elements.findClose, 'click', closeFind);

  on(elements.menuButton, 'click', (event) => {
    event.stopPropagation();
    toggleMenu();
  });

  document.addEventListener('click', (event) => {
    const t = event.target;
    const inMenu = elements.menu && elements.menu.contains(t);

    if (!inMenu && t !== elements.menuButton) {
      hideMenu();
    }

    const inDl = t.closest ? t.closest('#downloadsPanel') : null;
    if (!inDl && t !== elements.downloadsButton && !inMenu) {
      closeDownloads();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.shiftKey && event.code === 'KeyT') {
      event.preventDefault();
      restoreTab();
      return;
    }

    if (event.key === 'F5' || (event.ctrlKey && event.code === 'KeyR')) {
      event.preventDefault();
      reloadPage();
      return;
    }

    if (event.ctrlKey && event.code === 'Tab') {
      event.preventDefault();
      cycleTab(event.shiftKey ? -1 : 1);
      return;
    }

    if (event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
      if (event.code === 'KeyH') {
        event.preventDefault();
        openHistory();
        return;
      }
      if (event.code === 'KeyD') {
        event.preventDefault();
        toggleBookmark();
        return;
      }
      if (event.code === 'KeyL') {
        event.preventDefault();
        if (elements.url) elements.url.focus();
        return;
      }
      if (event.code === 'KeyT') {
        event.preventDefault();
        createTab();
        return;
      }
      if (event.code === 'KeyF') {
        event.preventDefault();
        openFind();
        return;
      }
      if (event.code === 'KeyP') {
        event.preventDefault();
        printActive();
        return;
      }
      if (event.code === 'KeyEqual') {
        event.preventDefault();
        zoomActive('in');
        return;
      }
      if (event.code === 'KeyMinus') {
        event.preventDefault();
        zoomActive('out');
        return;
      }
      if (event.code === 'Digit0') {
        event.preventDefault();
        zoomActive('reset');
        return;
      }
    }

    if (event.key === 'Escape') {
      closeFind();
      closeHistoryPanel();
      closeDownloads();
      closeSettings();
      hideMenu();
    }
  });

  on(elements.menuNewTab, 'click', () => {
    createTab();
    hideMenu();
  });

  on(elements.menuNewPrivate, 'click', () => {
    createTab(null, true);
    hideMenu();
  });

  on(elements.menuHistory, 'click', () => {
    openHistory();
    hideMenu();
  });

  on(elements.menuDownloads, 'click', () => {
    showEl(elements.downloadsPanel);
    hideMenu();
  });

  on(elements.menuSettings, 'click', () => {
    openSettings();
    hideMenu();
  });

  on(elements.menuRestart, 'click', async () => {
    await window.browser.restart();
  });

  on(elements.closeSettings, 'click', closeSettings);

  on(elements.settingsOverlay, 'click', (event) => {
    if (event.target === elements.settingsOverlay) {
      closeSettings();
    }
  });

  if (elements.settingsNav) {
    elements.settingsNav.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        const target = button.dataset.section;
        elements.settingsNav.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('active', b === button);
        });
        document.querySelectorAll('.settings-content section').forEach((sec) => {
          sec.classList.toggle('hidden', sec.id !== target);
        });
      });
    });
  }

  on(elements.closeHistory, 'click', closeHistoryPanel);

  on(elements.historyOverlay, 'click', (event) => {
    if (event.target === elements.historyOverlay) {
      closeHistoryPanel();
    }
  });

  on(elements.historySearch, 'input', () => {
    renderHistory(elements.historySearch.value);
  });

  on(elements.clearHistoryAll, 'click', () => {
    localStorage.removeItem('history');
    renderHistory('');
    if (elements.historySearch) elements.historySearch.value = '';
    showToast('История очищена');
  });

  on(elements.toolbarHome, 'change', () => toolbarSetting('home', elements.toolbarHome.checked));
  on(elements.toolbarStar, 'change', () => toolbarSetting('star', elements.toolbarStar.checked));
  on(elements.toolbarDownloads, 'change', () => toolbarSetting('downloads', elements.toolbarDownloads.checked));
  on(elements.toolbarPrivate, 'change', () => toolbarSetting('privateTab', elements.toolbarPrivate.checked));

  on(elements.themeSelect, 'change', () => {
    setSetting({ theme: elements.themeSelect.value });
  });

  on(elements.animSpeed, 'change', () => {
    setSetting({ animSpeed: Number(elements.animSpeed.value) });
  });

  on(elements.searchEngineSelect, 'change', () => {
    setSetting({ searchEngine: elements.searchEngineSelect.value });
  });

  on(elements.saveHistory, 'change', () => {
    setSetting({ saveHistory: elements.saveHistory.checked });
  });

  on(elements.doNotTrack, 'change', () => {
    setSetting({ doNotTrack: elements.doNotTrack.checked });
  });

  on(elements.blockTrackers, 'change', () => {
    setSetting({ blockTrackers: elements.blockTrackers.checked });
  });

  on(elements.blockThirdPartyCookies, 'change', () => {
    setSetting({ blockThirdPartyCookies: elements.blockThirdPartyCookies.checked });
  });

  on(elements.dnsSelect, 'change', () => {
    if (elements.customDnsRow) {
      elements.customDnsRow.classList.toggle('hidden', elements.dnsSelect.value !== 'custom');
    }
    setSetting({ dns: elements.dnsSelect.value });
  });

  on(elements.customDns, 'change', () => {
    setSetting({ customDns: elements.customDns.value.trim() });
  });

  on(elements.permissionsSelect, 'change', () => {
    setSetting({ permissions: elements.permissionsSelect.value });
  });

  on(elements.hardwareAcceleration, 'change', () => {
    setSetting({ hardwareAcceleration: elements.hardwareAcceleration.checked });
  });

  on(elements.backgroundThrottling, 'change', () => {
    setSetting({ backgroundThrottling: elements.backgroundThrottling.checked });
  });

  on(elements.sleepEnabled, 'change', () => {
    setSetting({ sleepEnabled: elements.sleepEnabled.checked });
  });

  on(elements.sleepTimeout, 'change', () => {
    setSetting({ sleepTimeout: Number(elements.sleepTimeout.value) });
  });

  on(elements.clearCacheOnExit, 'change', () => {
    setSetting({ clearCacheOnExit: elements.clearCacheOnExit.checked });
  });

  on(elements.restoreSession, 'change', () => {
    setSetting({ restoreSession: elements.restoreSession.checked });
  });

  on(elements.autoplayBlocked, 'change', () => {
    setSetting({ autoplayBlocked: elements.autoplayBlocked.checked });
  });

  on(elements.clearCache, 'click', async () => {
    await window.browser.clearData({ cache: true, partitions: ['default', 'private'] });
    showToast('Кэш очищен');
  });

  on(elements.clearCookies, 'click', async () => {
    await window.browser.clearData({ cookies: true, partitions: ['default', 'private'] });
    showToast('Cookie очищены');
  });

  on(elements.clearStorage, 'click', async () => {
    await window.browser.clearData({ storage: true, partitions: ['default', 'private'] });
    showToast('Данные сайтов очищены');
  });

  on(elements.clearHistory, 'click', () => {
    localStorage.removeItem('history');
    renderHistory(elements.historySearch ? elements.historySearch.value : '');
    showToast('История очищена');
  });

  on(elements.clearMemory, 'click', async () => {
    await window.browser.clearData({
      cache: true,
      storage: true,
      partitions: ['default', 'private']
    });

    tabs.forEach((state) => {
      if (state.id !== activeTabId && state.view && !state.sleeping) {
        sleepTab(state);
      }
    });

    showToast('Память очищена, неактивные вкладки усыплены');
  });
}

/* ---------- Сессии (восстановление вкладок) ---------- */

function saveSession() {
  try {
    if (settings.restoreSession === false) {
      localStorage.removeItem('vensusSession');
      return;
    }

    const data = [];
    let activeIndex = 0;

    tabs.forEach((state) => {
      if (state.url && state.url !== 'about:blank') {
        data.push({ url: state.url, isPrivate: state.isPrivate });
        if (state.id === activeTabId) {
          activeIndex = data.length - 1;
        }
      }
    });

    localStorage.setItem('vensusSession', JSON.stringify({ tabs: data.slice(-15), activeIndex }));
  } catch {
    // ignore
  }
}

/* ---------- Поиск по странице и печать ---------- */

function openFind() {
  showEl(elements.findBar);
  if (elements.findInput) {
    elements.findInput.focus();
    elements.findInput.select();
  }
}

function closeFind() {
  const state = getActive();
  if (state && state.view) {
    try { state.view.stopFindInPage('clearSelection'); } catch { /* ignore */ }
  }
  if (elements.findCount) elements.findCount.textContent = '';
  if (elements.findBar) elements.findBar.classList.add('hidden');
}

function runFind(forward, findNext) {
  const state = getActive();
  if (!state || !state.view || !elements.findInput) return;

  const query = elements.findInput.value;
  if (!query) return;

  try {
    state.view.findInPage(query, { forward: forward !== false, findNext: Boolean(findNext) });
  } catch {
    // ignore
  }
}

function printActive() {
  const state = getActive();
  if (!state || !state.view) {
    showToast('Нет открытой страницы');
    return;
  }

  try {
    state.view.print();
  } catch {
    showToast('Печать недоступна');
  }
}

/* ---------- Страница ошибки и переключение вкладок ---------- */

function showError(state, failedUrl) {
  if (state.id !== activeTabId) return;
  if (elements.errorUrl) elements.errorUrl.textContent = failedUrl || '';
  if (elements.errorOverlay) elements.errorOverlay.classList.remove('hidden');
}

function hideError() {
  if (elements.errorOverlay) elements.errorOverlay.classList.add('hidden');
}

function cycleTab(dir) {
  if (!elements.tabs) return;
  const ids = [...elements.tabs.children].map((el) => Number(el.dataset.id));
  if (ids.length < 2) return;
  let idx = ids.indexOf(activeTabId);
  if (idx === -1) idx = 0;
  idx = (idx + dir + ids.length) % ids.length;
  activateTab(ids[idx]);
}

/* ---------- Сон вкладок ---------- */

function clearSleepTimer(state) {
  if (state.sleepTimer) {
    clearTimeout(state.sleepTimer);
    state.sleepTimer = null;
  }
}

function scheduleSleep(state) {
  clearSleepTimer(state);

  if (settings.sleepEnabled === false) return;
  if (!state.view || state.sleeping || !state.url) return;

  const seconds = Number(settings.sleepTimeout) || 300;

  state.sleepTimer = setTimeout(() => {
    if (state.id !== activeTabId && state.view && !state.sleeping) {
      sleepTab(state);
    }
  }, seconds * 1000);
}

function sleepTab(state) {
  state.sleeping = true;
  clearSleepTimer(state);

  if (state.view) {
    state.view.remove();
    state.view = null;
  }

  state.element.classList.add('sleeping');
}

function wakeTab(state) {
  state.sleeping = false;
  state.element.classList.remove('sleeping');

  if (state.url) {
    attachView(state, state.url);
    state.view.classList.add('active');
  }
}

/* ---------- Панель инструментов ---------- */

function applyToolbar() {
  const tb = settings.toolbar || {};
  if (elements.home) elements.home.classList.toggle('hidden', tb.home === false);
  if (elements.star) elements.star.classList.toggle('hidden', tb.star === false);
  if (elements.downloadsButton) elements.downloadsButton.classList.toggle('hidden', tb.downloads === false);
  if (elements.privateTab) elements.privateTab.classList.toggle('hidden', tb.privateTab === false);
}

function toolbarSetting(key, value) {
  const tb = {
    home: true,
    star: true,
    downloads: true,
    privateTab: true,
    ...(settings.toolbar || {}),
    [key]: value
  };
  setSetting({ toolbar: tb });
}

/* ---------- Домашняя страница ---------- */

function buildShortcuts() {
  if (!elements.newtabShortcuts) return;
  elements.newtabShortcuts.innerHTML = '';

  for (const shortcut of SHORTCUTS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'newtab-shortcut';
    button.textContent = shortcut.name;
    button.addEventListener('click', () => navigate(shortcut.url));
    elements.newtabShortcuts.appendChild(button);
  }
}

function updateNewtabPlaceholder() {
  if (!elements.newtabSearch) return;
  const engine = ENGINE_NAMES[settings.searchEngine] || 'DuckDuckGo';
  elements.newtabSearch.placeholder = `Поиск в ${engine} или адрес сайта`;
}

/* ---------- Вкладки ---------- */

function createTab(url = null, isPrivate = false) {
  tabCounter += 1;
  const id = tabCounter;

  const tab = document.createElement('div');
  tab.className = 'tab' + (isPrivate ? ' private' : '');
  tab.dataset.id = String(id);
  tab.draggable = true;

  const favicon = document.createElement('img');
  favicon.className = 'tab-favicon';
  favicon.alt = '';

  const titleElement = document.createElement('span');
  titleElement.className = 'tab-title';
  titleElement.textContent = 'Новая вкладка';

  const closeButton = document.createElement('button');
  closeButton.className = 'tab-close';
  closeButton.textContent = '×';
  closeButton.title = 'Закрыть вкладку';
  closeButton.addEventListener('click', (event) => {
    event.stopPropagation();
    closeTab(id);
  });

  tab.appendChild(favicon);
  tab.appendChild(titleElement);
  tab.appendChild(closeButton);
  tab.addEventListener('click', () => activateTab(id));

  tab.addEventListener('dragstart', (event) => {
    dragTab = tab;
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  });

  tab.addEventListener('dragover', (event) => {
    if (!dragTab || dragTab === tab || !elements.tabs) return;
    event.preventDefault();
    const rect = tab.getBoundingClientRect();
    const before = event.clientX - rect.left < rect.width / 2;
    elements.tabs.insertBefore(dragTab, before ? tab : tab.nextSibling);
  });

  tab.addEventListener('dragend', () => {
    dragTab = null;
  });

  if (elements.tabs) {
    elements.tabs.appendChild(tab);

    const target = tab.offsetWidth;
    tab.style.width = '0px';
    tab.style.opacity = '0';
    tab.classList.add('tab-anim');
    void tab.offsetWidth;

    requestAnimationFrame(() => {
      tab.style.width = target + 'px';
      tab.style.opacity = '1';
    });

    setTimeout(() => {
      tab.style.width = '';
      tab.style.opacity = '';
      tab.classList.remove('tab-anim');
    }, animMs(360));
  }

  const state = {
    id,
    element: tab,
    favicon,
    titleElement,
    view: null,
    url: null,
    isPrivate,
    zoom: 1,
    sleeping: false,
    sleepTimer: null
  };

  tabs.set(id, state);

  if (url) {
    attachView(state, normalizeInput(url));
  }

  activateTab(id);
  return id;
}

function attachView(state, url) {
  const view = document.createElement('webview');
  view.className = 'browser-view';

  if (state.isPrivate) {
    view.setAttribute('partition', 'private');
  }

  view.setAttribute('src', url);
  if (elements.webviews) elements.webviews.appendChild(view);

  state.view = view;
  state.url = url;
  state.sleeping = false;

  try {
    view.setZoomFactor(state.zoom || 1);
  } catch {
    // ignore
  }

  view.addEventListener('did-navigate', (event) => updateTabState(state, event.url));
  view.addEventListener('did-navigate', () => hideError());
  view.addEventListener('did-navigate-in-page', (event) => updateTabState(state, event.url));
  view.addEventListener('page-title-updated', (event) => {
    if (event.title) {
      state.titleElement.textContent = event.title;
      updateBookmarkStar();
      updateHistoryTitle(state.url, event.title);
    }
  });
  view.addEventListener('page-favicon-updated', (event) => {
    if (event.favicons && event.favicons[0]) {
      state.favicon.src = event.favicons[0];
      state.favicon.classList.add('has');
    }
  });
  view.addEventListener('found-in-page', (event) => {
    const matches = (event.result && event.result.matches) || event.matches || 0;
    if (elements.findCount) {
      elements.findCount.textContent = String(matches);
    }
  });
  view.addEventListener('did-fail-load', (event) => {
    if (event.errorCode === -3) return;
    state.titleElement.textContent = 'Не удалось загрузить';
    showError(state, state.url || url);
  });
  view.addEventListener('dom-ready', () => {
    hideError();
    updateNavButtons();
  });
}

function closeTab(id) {
  const state = tabs.get(id);
  if (!state) return;

  tabs.delete(id);
  clearSleepTimer(state);
  if (state.view) state.view.remove();

  if (state.url && state.url !== 'about:blank') {
    closedTabs.push({ url: state.url, isPrivate: state.isPrivate });
    if (closedTabs.length > 20) closedTabs.shift();
  }

  const el = state.element;

  el.style.width = el.offsetWidth + 'px';
  void el.offsetWidth;
  el.classList.add('tab-closing');

  requestAnimationFrame(() => {
    el.style.width = '0px';
  });

  setTimeout(() => {
    el.remove();
  }, animMs(320));

  if (activeTabId === id) {
    const remaining = [...tabs.keys()];
    if (remaining.length > 0) {
      activateTab(remaining[remaining.length - 1]);
    } else {
      createTab();
    }
  }

  saveSession();
}

function restoreTab() {
  const last = closedTabs.pop();
  if (last) {
    createTab(last.url, last.isPrivate);
  } else {
    showToast('Нет закрытых вкладок');
  }
}

function activateTab(id) {
  activeTabId = id;

  tabs.forEach((state) => {
    const isActive = state.id === id;
    state.element.classList.toggle('active', isActive);
    if (state.view) {
      state.view.classList.toggle('active', isActive);
    }

    if (isActive) clearSleepTimer(state);
    else scheduleSleep(state);
  });

  const state = tabs.get(id);
  if (!state) return;

  hideError();

  if (state.sleeping && state.url) {
    wakeTab(state);
    showToast('Вкладка восстановлена из сна');
  }

  const isNewTab = !state.view && !state.sleeping;
  if (elements.newtab) elements.newtab.classList.toggle('hidden', !isNewTab);
  if (elements.url) elements.url.value = state.url || '';
  updateNavButtons();
  updateBookmarkStar();

  if (isNewTab && elements.newtabSearch) {
    elements.newtabSearch.focus();
  }
}

function getActive() {
  return tabs.get(activeTabId) || null;
}

function navigate(input) {
  const state = getActive();
  if (!state) return;

  const url = normalizeInput(input);

  hideError();

  if (!state.view) {
    attachView(state, url);
    state.view.classList.add('active');
    if (elements.newtab) elements.newtab.classList.add('hidden');
  } else {
    state.view.loadURL(url);
  }

  state.url = url;
  if (elements.url) elements.url.value = url;
  updateTitleFromUrl(state, url);
  updateNavButtons();
  updateBookmarkStar();
}

function goBack() {
  const state = getActive();
  if (state && state.view) {
    try { state.view.goBack(); } catch (e) { console.error(e); }
  }
}

function goForward() {
  const state = getActive();
  if (state && state.view) {
    try { state.view.goForward(); } catch (e) { console.error(e); }
  }
}

function reloadPage() {
  const state = getActive();
  if (!state) return;

  if (state.sleeping && state.url) {
    wakeTab(state);
    return;
  }

  if (!state.view) return;

  try {
    if (typeof state.view.reload === 'function') {
      state.view.reload();
    } else {
      state.view.loadURL(state.url || state.view.getURL());
    }
  } catch (e) {
    console.error('reload error:', e);
    try {
      state.view.loadURL(state.url || 'about:blank');
    } catch {
      // ignore
    }
  }
}

function goHome() {
  const state = getActive();
  if (!state) return;

  clearSleepTimer(state);

  if (state.view) {
    state.view.remove();
    state.view = null;
  }

  state.url = null;
  state.sleeping = false;
  state.element.classList.remove('sleeping');
  state.titleElement.textContent = 'Новая вкладка';

  hideError();
  if (elements.newtab) elements.newtab.classList.remove('hidden');
  if (elements.url) elements.url.value = '';
  updateNavButtons();
  updateBookmarkStar();
  if (elements.newtabSearch) elements.newtabSearch.focus();
}

/* ---------- Зум ---------- */

function zoomActive(mode) {
  const state = getActive();
  if (!state || !state.view) {
    showToast('Нет открытой страницы');
    return;
  }

  if (mode === 'in') state.zoom = Math.min(3, (state.zoom || 1) + 0.1);
  if (mode === 'out') state.zoom = Math.max(0.5, (state.zoom || 1) - 0.1);
  if (mode === 'reset') state.zoom = 1;

  try {
    state.view.setZoomFactor(state.zoom);
  } catch {
    // ignore
  }

  showToast(`Масштаб: ${Math.round(state.zoom * 100)}%`);
}

function updateTabState(state, url) {
  if (!url) return;

  state.url = url;

  if (state.id === activeTabId) {
    if (elements.url) elements.url.value = url;
    if (elements.newtab) elements.newtab.classList.add('hidden');
  }

  updateTitleFromUrl(state, url);
  updateNavButtons();
  updateBookmarkStar();
  maybeSaveHistory(state, url);
}

function updateTitleFromUrl(state, url) {
  if (state.titleElement.textContent === 'Новая вкладка' || state.titleElement.textContent === '') {
    try {
      state.titleElement.textContent = new URL(url).hostname;
    } catch {
      // ignore
    }
  }
}

function updateNavButtons() {
  const state = getActive();

  if (!state || !state.view) {
    if (elements.back) elements.back.disabled = true;
    if (elements.forward) elements.forward.disabled = true;
    return;
  }

  try {
    if (elements.back) elements.back.disabled = !state.view.canGoBack();
    if (elements.forward) elements.forward.disabled = !state.view.canGoForward();
  } catch {
    if (elements.back) elements.back.disabled = true;
    if (elements.forward) elements.forward.disabled = true;
  }
}

/* ---------- Закладки ---------- */

function loadBookmarks() {
  try {
    return JSON.parse(localStorage.getItem('bookmarks') || '[]');
  } catch {
    return [];
  }
}

function saveBookmarks(list) {
  localStorage.setItem('bookmarks', JSON.stringify(list));
}

function isBookmarked(url) {
  return loadBookmarks().some((b) => b.url === url);
}

function toggleBookmark() {
  const state = getActive();

  if (!state || !state.url || state.url === 'about:blank') {
    showToast('Нечего добавлять в закладки');
    return;
  }

  const list = loadBookmarks();
  const index = list.findIndex((b) => b.url === state.url);

  if (index >= 0) {
    list.splice(index, 1);
    showToast('Закладка удалена');
  } else {
    list.push({
      url: state.url,
      title: state.titleElement.textContent || state.url
    });
    showToast('Закладка добавлена');
  }

  saveBookmarks(list);
  renderBookmarksBar();
  updateBookmarkStar();
}

function renderBookmarksBar() {
  if (!elements.bookmarksBar) return;

  const list = loadBookmarks();

  elements.bookmarksBar.innerHTML = '';
  elements.bookmarksBar.classList.toggle('hidden', list.length === 0);

  for (const bookmark of list) {
    const chip = document.createElement('button');
    chip.className = 'bookmark-chip';
    chip.textContent = bookmark.title || bookmark.url;
    chip.title = `${bookmark.url} — правый клик, чтобы удалить`;
    chip.addEventListener('click', () => navigate(bookmark.url));
    chip.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      saveBookmarks(loadBookmarks().filter((b) => b.url !== bookmark.url));
      renderBookmarksBar();
      updateBookmarkStar();
      showToast('Закладка удалена');
    });
    elements.bookmarksBar.appendChild(chip);
  }
}

function updateBookmarkStar() {
  if (!elements.star) return;
  const state = getActive();
  const active = Boolean(state && state.url && isBookmarked(state.url));
  elements.star.classList.toggle('bookmarked', active);
}

/* ---------- История ---------- */

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem('history') || '[]');
  } catch {
    return [];
  }
}

function maybeSaveHistory(state, url) {
  if (!settings.saveHistory) return;
  if (state.isPrivate) return;
  if (!url || url === 'about:blank') return;

  try {
    const history = loadHistory();
    history.unshift({
      url,
      title: state.titleElement.textContent || '',
      time: Date.now()
    });
    localStorage.setItem('history', JSON.stringify(history.slice(0, 200)));
  } catch {
    // ignore
  }
}

function updateHistoryTitle(url, title) {
  if (!url) return;

  try {
    const history = loadHistory();
    const entry = history.find((h) => h.url === url);
    if (entry) {
      entry.title = title;
      localStorage.setItem('history', JSON.stringify(history));
    }
  } catch {
    // ignore
  }
}

function openHistory() {
  if (!elements.historyOverlay) return;
  showEl(elements.historyOverlay);
  renderHistory('');
  if (elements.historySearch) elements.historySearch.focus();
}

function closeHistoryPanel() {
  animateHide(elements.historyOverlay, 'closing-fade');
}

function renderHistory(filter) {
  if (!elements.historyList) return;

  let list = loadHistory();
  const query = (filter || '').trim().toLowerCase();

  if (query) {
    list = list.filter(
      (h) => h.url.toLowerCase().includes(query) || (h.title || '').toLowerCase().includes(query)
    );
  }

  elements.historyList.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.textContent = query ? 'Ничего не найдено' : 'История пуста';
    elements.historyList.appendChild(empty);
    return;
  }

  for (const item of list.slice(0, 100)) {
    const button = document.createElement('button');
    button.className = 'history-item';

    const left = document.createElement('span');
    left.className = 'history-left';

    const title = document.createElement('span');
    title.className = 'history-title';
    title.textContent = item.title || pageTitleFromUrl(item.url);

    const urlSmall = document.createElement('span');
    urlSmall.className = 'history-url-small';
    urlSmall.textContent = item.url;

    left.appendChild(title);
    left.appendChild(urlSmall);

    const timeSpan = document.createElement('span');
    timeSpan.className = 'history-time';
    timeSpan.textContent = new Date(item.time).toLocaleString();

    button.appendChild(left);
    button.appendChild(timeSpan);

    button.addEventListener('click', () => {
      closeHistoryPanel();
      navigate(item.url);
    });

    elements.historyList.appendChild(button);
  }
}

function pageTitleFromUrl(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/* ---------- Загрузки ---------- */

function closeDownloads() {
  animateHide(elements.downloadsPanel, 'closing-menu');
}

function renderDownloads() {
  if (!elements.downloadsList) return;

  elements.downloadsList.innerHTML = '';

  if (downloads.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'downloads-empty';
    empty.textContent = 'Загрузок пока нет';
    elements.downloadsList.appendChild(empty);
  }

  for (const d of downloads.slice(0, 30)) {
    const item = document.createElement('div');
    item.className = 'download-item';

    const name = document.createElement('span');
    name.className = 'download-name';
    name.textContent = d.filename;
    name.title = d.filename;

    const status = document.createElement('span');
    status.className = 'download-status';

    if (d.status === 'active') {
      status.textContent = d.percent >= 0 ? `${d.percent}%` : 'Загрузка…';
    } else if (d.status === 'done') {
      status.textContent = 'Готово';
    } else {
      status.textContent = 'Отменено';
    }

    item.appendChild(name);
    item.appendChild(status);

    if (d.status === 'done' && d.path) {
      item.addEventListener('click', () => {
        if (window.browser.openFile) window.browser.openFile(d.path);
      });

      const folder = document.createElement('button');
      folder.className = 'download-folder';
      folder.textContent = 'В папке';
      folder.addEventListener('click', (event) => {
        event.stopPropagation();
        if (window.browser.showInFolder) window.browser.showInFolder(d.path);
      });
      item.appendChild(folder);

      const del = document.createElement('button');
      del.className = 'download-folder';
      del.textContent = 'Удалить';
      del.title = 'Удалить файл с компьютера и из списка';
      del.addEventListener('click', async (event) => {
        event.stopPropagation();
        if (window.browser.deleteFile) {
          await window.browser.deleteFile(d.path);
        }
        const idx = downloads.indexOf(d);
        if (idx >= 0) downloads.splice(idx, 1);
        renderDownloads();
        showToast(`Удалено: ${d.filename}`);
      });
      item.appendChild(del);
    }

    elements.downloadsList.appendChild(item);
  }

  if (elements.downloadsBadge) {
    const count = downloads.length;
    elements.downloadsBadge.textContent = count > 9 ? '9+' : String(count);
    elements.downloadsBadge.classList.toggle('hidden', count === 0);
  }
}

/* ---------- URL и поиск ---------- */

function normalizeInput(value) {
  value = (value || '').trim();

  if (!value) return 'about:blank';
  if (/^about:/i.test(value)) return value;
  if (/^https?:/i.test(value)) return value;

  if (looksLikeUrl(value)) {
    if (value.startsWith('localhost') || value.startsWith('127.0.0.1')) {
      return `http://${value}`;
    }
    return `https://${value}`;
  }

  return searchUrl(value);
}

function looksLikeUrl(value) {
  return /^(localhost(:\d+)?|(\d{1,3}\.){3}\d{1,3}(:\d+)?|[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?)(\/.*)?$/i.test(value);
}

function searchUrl(query) {
  const q = encodeURIComponent(query);

  switch (settings.searchEngine) {
    case 'google':
      return `https://www.google.com/search?q=${q}`;
    case 'bing':
      return `https://www.bing.com/search?q=${q}`;
    case 'startpage':
      return `https://www.startpage.com/sp/search?query=${q}`;
    case 'duckduckgo':
    default:
      return `https://duckduckgo.com/?q=${q}`;
  }
}

/* ---------- Настройки и прочее ---------- */

function applyTheme() {
  document.body.className = 'theme-' + (settings.theme || 'dark');
}

function populateSettings() {
  const tb = settings.toolbar || {};
  if (elements.toolbarHome) elements.toolbarHome.checked = tb.home !== false;
  if (elements.toolbarStar) elements.toolbarStar.checked = tb.star !== false;
  if (elements.toolbarDownloads) elements.toolbarDownloads.checked = tb.downloads !== false;
  if (elements.toolbarPrivate) elements.toolbarPrivate.checked = tb.privateTab !== false;

  if (elements.themeSelect) elements.themeSelect.value = settings.theme || 'dark';
  if (elements.animSpeed) elements.animSpeed.value = String(settings.animSpeed || 1);
  if (elements.searchEngineSelect) elements.searchEngineSelect.value = settings.searchEngine || 'duckduckgo';
  if (elements.saveHistory) elements.saveHistory.checked = Boolean(settings.saveHistory);
  if (elements.doNotTrack) elements.doNotTrack.checked = Boolean(settings.doNotTrack);
  if (elements.blockTrackers) elements.blockTrackers.checked = settings.blockTrackers !== false;
  if (elements.blockThirdPartyCookies) elements.blockThirdPartyCookies.checked = Boolean(settings.blockThirdPartyCookies);
  if (elements.dnsSelect) elements.dnsSelect.value = settings.dns || 'off';
  if (elements.customDns) elements.customDns.value = settings.customDns || '';
  if (elements.customDnsRow && elements.dnsSelect) {
    elements.customDnsRow.classList.toggle('hidden', elements.dnsSelect.value !== 'custom');
  }
  if (elements.permissionsSelect) elements.permissionsSelect.value = settings.permissions || 'ask';
  if (elements.hardwareAcceleration) elements.hardwareAcceleration.checked = Boolean(settings.hardwareAcceleration);
  if (elements.backgroundThrottling) elements.backgroundThrottling.checked = Boolean(settings.backgroundThrottling);
  if (elements.sleepEnabled) elements.sleepEnabled.checked = settings.sleepEnabled !== false;
  if (elements.sleepTimeout) elements.sleepTimeout.value = String(settings.sleepTimeout || 300);
  if (elements.clearCacheOnExit) elements.clearCacheOnExit.checked = Boolean(settings.clearCacheOnExit);
  if (elements.restoreSession) elements.restoreSession.checked = settings.restoreSession !== false;
  if (elements.autoplayBlocked) elements.autoplayBlocked.checked = settings.autoplayBlocked !== false;
}

async function setSetting(patch) {
  if (!window.browser || !window.browser.setSettings) return;

  try {
    const result = await window.browser.setSettings(patch);
    settings = result.settings;

    applyAnimSpeed();
    applyTheme();
    applyToolbar();
    populateSettings();
    updateNewtabPlaceholder();

    if (result.restartRequired) {
      showToast('Некоторые настройки применятся после перезапуска');
    }
  } catch (error) {
    console.error(error);
    showToast('Не удалось сохранить настройку');
  }
}

function openSettings() {
  showEl(elements.settingsOverlay);
}

function closeSettings() {
  animateHide(elements.settingsOverlay, 'closing-fade');
}

function toggleMenu() {
  if (!elements.menu) return;
  if (elements.menu.classList.contains('hidden')) {
    showEl(elements.menu);
  } else {
    animateHide(elements.menu, 'closing-menu');
  }
}

function hideMenu() {
  animateHide(elements.menu, 'closing-menu');
}

function showToast(text) {
  let toast = document.getElementById('toast');

  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    document.body.appendChild(toast);
  }

  toast.textContent = text;
  toast.classList.add('visible');

  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.classList.remove('visible');
  }, 2500);
}
