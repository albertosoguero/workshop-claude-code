const fs = require('fs');
const path = require('path');
const { loadApp, readIndexHtml, APP_PATH } = require('./setup/loadApp');

const STATIC_DIR = path.resolve(__dirname, '../../main/resources/static');
const CSS = fs.readFileSync(path.join(STATIC_DIR, 'style.css'), 'utf8');
const KEY = 'ops-dashboard-theme';

function toggle() {
  return document.getElementById('theme-toggle');
}

function currentTheme() {
  return document.documentElement.getAttribute('data-theme');
}

/** The first inline script in <head>: the one that runs before the first paint. */
function headScript() {
  const head = readIndexHtml().match(/<head>([\s\S]*?)<\/head>/)[1];
  const match = head.match(/<script>([\s\S]*?)<\/script>/);
  return match ? match[1] : null;
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

afterEach(() => {
  jest.restoreAllMocks();
  delete window.matchMedia;
});

describe('theme toggle (AC-1)', () => {
  test('the toggle is a button inside the header', async () => {
    await loadApp();
    expect(toggle()).not.toBeNull();
    expect(toggle().tagName).toBe('BUTTON');
    expect(document.querySelector('#app-header #theme-toggle')).toBe(toggle());
  });

  test('the label names the theme the click will switch to', async () => {
    await loadApp();
    expect(toggle().textContent).toBe('Modo claro');
  });

  test('clicking switches the theme and the label, and back again', async () => {
    await loadApp();
    expect(currentTheme()).toBe('dark');

    toggle().click();
    expect(currentTheme()).toBe('light');
    expect(toggle().textContent).toBe('Modo oscuro');

    toggle().click();
    expect(currentTheme()).toBe('dark');
    expect(toggle().textContent).toBe('Modo claro');
  });
});

describe('persistence (AC-3)', () => {
  test('a click stores the chosen theme in localStorage', async () => {
    await loadApp();
    toggle().click();
    expect(window.localStorage.getItem(KEY)).toBe('light');
    toggle().click();
    expect(window.localStorage.getItem(KEY)).toBe('dark');
  });

  test('a stored choice is restored on load', async () => {
    window.localStorage.setItem(KEY, 'light');
    await loadApp();
    expect(currentTheme()).toBe('light');
    expect(toggle().textContent).toBe('Modo oscuro');
  });

  test('an unknown stored value falls back to the dark default', async () => {
    window.localStorage.setItem(KEY, 'blue');
    await loadApp();
    expect(currentTheme()).toBe('dark');
  });

  test('the theme still switches when localStorage throws', async () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });

    await loadApp();
    expect(currentTheme()).toBe('dark');

    toggle().click();
    expect(currentTheme()).toBe('light');
  });

  test('the head script applies the stored theme before the first paint', () => {
    const script = headScript();
    expect(script).not.toBeNull();

    window.localStorage.setItem(KEY, 'light');
    new Function(script)();
    expect(currentTheme()).toBe('light');
  });

  test('the head script defaults to dark without a stored choice', () => {
    new Function(headScript())();
    expect(currentTheme()).toBe('dark');
  });
});

describe('default theme is dark, ignoring the OS (AC-4)', () => {
  /** A matchMedia stub that reports the OS as preferring light. */
  function osPrefersLight() {
    window.matchMedia = jest.fn((query) => ({
      matches: query === '(prefers-color-scheme: light)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {}
    }));
  }

  test('defaults to dark when nothing is stored', async () => {
    await loadApp();
    expect(currentTheme()).toBe('dark');
  });

  test('ignores an OS preference for light', async () => {
    osPrefersLight();
    await loadApp();
    expect(currentTheme()).toBe('dark');
    expect(toggle().textContent).toBe('Modo claro');
  });

  test('the head script ignores an OS preference for light', () => {
    osPrefersLight();
    new Function(headScript())();
    expect(currentTheme()).toBe('dark');
  });

  test('the page does not read prefers-color-scheme anywhere', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8');
    const html = readIndexHtml();
    expect(js).not.toMatch(/prefers-color-scheme/);
    expect(js).not.toMatch(/matchMedia/);
    expect(html).not.toMatch(/prefers-color-scheme/);
    expect(html).not.toMatch(/matchMedia/);
    expect(CSS).not.toMatch(/prefers-color-scheme/);
  });
});

describe('colours follow the theme (AC-2)', () => {
  test('app.js contains no hex colours', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8');
    expect(js).not.toMatch(/#[0-9a-fA-F]{3,6}\b/);
  });

  test('style.css defines the dark palette on :root and the light one under data-theme', () => {
    expect(CSS).toMatch(/:root\s*\{/);
    expect(CSS).toMatch(/:root\[data-theme="light"\]\s*\{/);
  });

  test('chart bars, labels and values take their colours from CSS variables', () => {
    expect(CSS).toMatch(/\.chart-svg \.bar\s*\{[^}]*fill:\s*var\(--/);
    expect(CSS).toMatch(/\.chart-svg \.bar\.warn\s*\{[^}]*fill:\s*var\(--/);
    expect(CSS).toMatch(/\.chart-svg \.bar-label\s*\{[^}]*fill:\s*var\(--/);
    expect(CSS).toMatch(/\.chart-svg \.bar-value\s*\{[^}]*fill:\s*var\(--/);
  });
});
