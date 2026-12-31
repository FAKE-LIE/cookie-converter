// Cookie Converter — tiny, dependency-free cookie format converter.
// The pure conversion helpers below are exported so they can be tested in Node.
// All UI wiring lives at the bottom and only runs in a browser.

const FORMAT_LABELS = {
  header: 'Cookie 请求头',
  json: '浏览器 JSON',
  netscape: 'Netscape cookies.txt',
};

function stripBom(input) {
  return String(input ?? '').replace(/^\uFEFF/, '');
}

function clip(text, max = 72) {
  const value = String(text);
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function normalizeSameSite(value) {
  if (value === true || value === 1) return 'no_restriction';
  if (value === false || value === 0) return 'unspecified';
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (['no_restriction', 'none', 'norestriction'].includes(normalized)) {
    return 'no_restriction';
  }
  if (normalized === 'lax') return 'lax';
  if (normalized === 'strict') return 'strict';
  return 'unspecified';
}

export function detectFormat(input) {
  const text = stripBom(input).trim();
  if (!text) return 'empty';
  if (text.startsWith('[') || text.startsWith('{')) return 'json';

  const lines = text.split(/\r?\n/);
  const hasNetscapeHeader = lines.some((line) => {
    const trimmed = line.trimStart();
    return trimmed.startsWith('# Netscape') || trimmed.startsWith('#HttpOnly_');
  });
  if (hasNetscapeHeader) return 'netscape';

  const hasNetscapeRow = lines.some(
    (line) => !line.startsWith('#') && line.trim() && line.split('\t').length === 7,
  );
  if (hasNetscapeRow) return 'netscape';

  return 'header';
}

function splitHeaderPairs(text) {
  const parts = [];
  let current = '';
  let inQuotes = false;

  for (const char of text) {
    if (char === '"') {
      inQuotes = !inQuotes;
      current += char;
    } else if (char === ';' && !inQuotes) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts;
}

export function parseCookieHeader(input) {
  const warnings = [];
  const cookies = [];
  let text = stripBom(input).replace(/\r?\n/g, '; ');
  text = text.replace(/^\s*cookie\s*:\s*/i, '');

  for (const rawPart of splitHeaderPairs(text)) {
    const part = rawPart.trim();
    if (!part) continue;

    const equals = part.indexOf('=');
    if (equals <= 0) {
      warnings.push(`忽略无法解析的片段：「${clip(part)}」`);
      continue;
    }

    const name = part.slice(0, equals).trim();
    const value = part.slice(equals + 1).trim();
    if (!name) {
      warnings.push(`忽略没有名字的 Cookie：「${clip(part)}」`);
      continue;
    }

    cookies.push({
      name,
      value,
      domain: '',
      path: '/',
      expires: null,
      httpOnly: false,
      secure: false,
      sameSite: 'unspecified',
      hostOnly: undefined,
    });
  }

  return { cookies, warnings };
}

export function parseNetscapeCookies(input) {
  const cookies = [];
  const warnings = [];
  const lines = stripBom(input).split(/\r?\n/);

  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index];
    if (!line.trim()) continue;

    let httpOnly = false;
    if (line.startsWith('#HttpOnly_')) {
      httpOnly = true;
      line = line.slice('#HttpOnly_'.length);
    } else if (line.startsWith('#')) {
      continue;
    }

    const fields = line.split('\t');
    if (fields.length !== 7) {
      warnings.push(`第 ${index + 1} 行不是 7 个制表符分隔的字段，已跳过`);
      continue;
    }

    const [domainRaw, includeSubdomainsRaw, pathRaw, secureRaw, expiresRaw, name, value] =
      fields;
    const domain = domainRaw.trim();
    if (!domain) {
      warnings.push(`第 ${index + 1} 行缺少域名，已跳过`);
      continue;
    }
    if (!name) {
      warnings.push(`第 ${index + 1} 行缺少 Cookie 名字，已跳过`);
      continue;
    }

    const expiresValue = Number(expiresRaw);
    const expires =
      Number.isFinite(expiresValue) && expiresValue > 0 ? Math.floor(expiresValue) : null;
    const includeSubdomains = includeSubdomainsRaw.trim().toUpperCase() === 'TRUE';

    cookies.push({
      name,
      value,
      domain,
      path: pathRaw || '/',
      expires,
      httpOnly,
      secure: secureRaw.trim().toUpperCase() === 'TRUE',
      sameSite: 'unspecified',
      hostOnly: !(includeSubdomains || domain.startsWith('.')),
    });
  }

  return { cookies, warnings };
}

export function parseBrowserCookies(input) {
  let parsed;
  try {
    parsed = JSON.parse(stripBom(input));
  } catch (error) {
    throw new Error(`不是有效的 JSON：${error instanceof Error ? error.message : String(error)}`);
  }

  let list;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (parsed && typeof parsed === 'object' && Array.isArray(parsed.cookies)) {
    list = parsed.cookies;
  } else if (parsed && typeof parsed === 'object' && typeof parsed.name === 'string') {
    list = [parsed];
  } else {
    throw new Error('JSON 需要是 Cookie 数组，或是 { "cookies": [...] }。');
  }

  const cookies = [];
  const warnings = [];

  list.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      warnings.push(`第 ${index + 1} 条不是对象，已跳过`);
      return;
    }

    const name = item.name == null ? '' : String(item.name).trim();
    if (!name) {
      warnings.push(`第 ${index + 1} 条缺少 name，已跳过`);
      return;
    }

    const value = item.value == null ? '' : String(item.value);
    const domain = item.domain == null ? '' : String(item.domain).trim();
    const path = item.path == null || item.path === '' ? '/' : String(item.path);

    let expires = null;
    if (item.session !== true) {
      const rawExpiry = item.expirationDate ?? item.expires ?? item.expiry ?? null;
      if (rawExpiry !== null && rawExpiry !== undefined && rawExpiry !== '') {
        const expiryNumber = Number(rawExpiry);
        if (Number.isFinite(expiryNumber) && expiryNumber > 0) {
          expires = Math.floor(expiryNumber);
        } else if (!Number.isFinite(expiryNumber)) {
          warnings.push(`第 ${index + 1} 条的过期时间无效，已按会话 Cookie 处理`);
        }
      }
    }

    const hostOnly =
      typeof item.hostOnly === 'boolean'
        ? item.hostOnly
        : domain
          ? !domain.startsWith('.')
          : undefined;

    cookies.push({
      name,
      value,
      domain,
      path,
      expires,
      httpOnly: Boolean(item.httpOnly),
      secure: Boolean(item.secure),
      sameSite: normalizeSameSite(item.sameSite),
      hostOnly,
    });
  });

  return { cookies, warnings };
}

export function parseCookieText(input, inputFormat = 'auto') {
  const text = stripBom(input);
  const format = inputFormat && inputFormat !== 'auto' ? inputFormat : detectFormat(text);

  if (format === 'empty') return { format: 'empty', cookies: [], warnings: [] };
  if (format === 'json') return { format: 'json', ...parseBrowserCookies(text) };
  if (format === 'netscape') return { format: 'netscape', ...parseNetscapeCookies(text) };
  if (format === 'header') return { format: 'header', ...parseCookieHeader(text) };
  throw new Error(`未知的输入格式：${inputFormat}`);
}

export function serializeCookieHeader(cookies) {
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
}

function applyDefaultDomains(cookies, defaultDomain, targetLabel) {
  const fallback = String(defaultDomain ?? '').trim();
  if (fallback) {
    return cookies.map((cookie) => ({
      ...cookie,
      domain: String(cookie.domain ?? '').trim() || fallback,
    }));
  }

  const missing = cookies.filter((cookie) => !String(cookie.domain ?? '').trim()).length;
  if (missing > 0) {
    throw new Error(
      `有 ${missing} 条 Cookie 缺少 domain。请先在「默认域名」里填一个域名（例如 .example.com），再导出为 ${targetLabel}。`,
    );
  }

  return cookies.map((cookie) => ({ ...cookie, domain: String(cookie.domain ?? '').trim() }));
}

export function serializeBrowserCookies(cookies, options = {}) {
  const { pretty = true, defaultDomain = '', defaultPath = '/' } = options;
  const resolved = applyDefaultDomains(cookies, defaultDomain, '浏览器 JSON');

  const output = resolved.map((cookie) => {
    const domain = cookie.domain;
    const hostOnly =
      typeof cookie.hostOnly === 'boolean' ? cookie.hostOnly : !domain.startsWith('.');
    const expires =
      Number.isFinite(cookie.expires) && cookie.expires > 0
        ? Math.floor(cookie.expires)
        : null;

    return {
      domain,
      expirationDate: expires,
      hostOnly,
      httpOnly: Boolean(cookie.httpOnly),
      name: cookie.name,
      path: cookie.path || defaultPath || '/',
      sameSite: cookie.sameSite || 'unspecified',
      secure: Boolean(cookie.secure),
      session: expires === null,
      storeId: null,
      value: cookie.value,
    };
  });

  return `${JSON.stringify(output, null, pretty ? 2 : 0)}\n`;
}

export function serializeNetscapeCookies(cookies, options = {}) {
  const {
    includeHttpOnlyPrefix = true,
    defaultDomain = '',
    defaultPath = '/',
  } = options;
  const resolved = applyDefaultDomains(cookies, defaultDomain, 'Netscape cookies.txt');

  const lines = [
    '# Netscape HTTP Cookie File',
    '# Generated by cookie-converter. Works with curl, wget, yt-dlp, etc.',
    '',
  ];

  for (const cookie of resolved) {
    const domain = String(cookie.domain);
    const path = cookie.path || defaultPath || '/';
    const hostOnly =
      typeof cookie.hostOnly === 'boolean'
        ? cookie.hostOnly
        : !domain.startsWith('.');
    const includeSubdomains = !hostOnly;
    const expires =
      Number.isFinite(cookie.expires) && cookie.expires > 0
        ? Math.floor(cookie.expires)
        : 0;
    const prefix = cookie.httpOnly && includeHttpOnlyPrefix ? '#HttpOnly_' : '';
    const safeDomain = domain.replace(/[\t\r\n]/g, ' ');
    const safePath = path.replace(/[\t\r\n]/g, ' ');
    const safeName = String(cookie.name).replace(/[\t\r\n]/g, ' ');
    const safeValue = String(cookie.value).replace(/[\t\r\n]/g, ' ');

    lines.push(
      [
        prefix + safeDomain,
        includeSubdomains ? 'TRUE' : 'FALSE',
        safePath,
        cookie.secure ? 'TRUE' : 'FALSE',
        expires,
        safeName,
        safeValue,
      ].join('\t'),
    );
  }

  return `${lines.join('\n')}\n`;
}

export function convertCookies(input, options = {}) {
  const {
    inputFormat = 'auto',
    outputFormat = 'header',
    defaultDomain = '',
    defaultPath = '/',
    pretty = true,
    includeHttpOnlyPrefix = true,
  } = options;

  const text = stripBom(input);
  if (!text.trim()) {
    return { format: 'empty', cookies: [], warnings: [], output: '' };
  }

  const parsed = parseCookieText(text, inputFormat);
  const warnings = [...parsed.warnings];
  if (parsed.cookies.length === 0) {
    warnings.unshift('没有解析到任何 Cookie，请检查输入内容或输入格式。');
  }

  let output;
  if (outputFormat === 'header') {
    output = serializeCookieHeader(parsed.cookies);
  } else if (outputFormat === 'json') {
    output = serializeBrowserCookies(parsed.cookies, {
      pretty,
      defaultDomain,
      defaultPath,
    });
  } else if (outputFormat === 'netscape') {
    output = serializeNetscapeCookies(parsed.cookies, {
      includeHttpOnlyPrefix,
      defaultDomain,
      defaultPath,
    });
  } else {
    throw new Error(`未知的输出格式：${outputFormat}`);
  }

  return {
    format: parsed.format,
    cookies: parsed.cookies,
    warnings,
    output,
  };
}

// ---------------------------------------------------------------------------
// Browser UI
// ---------------------------------------------------------------------------

const EXAMPLE_JSON = `[
  {
    "domain": ".example.com",
    "expirationDate": 1893456000,
    "hostOnly": false,
    "httpOnly": true,
    "name": "session_id",
    "path": "/",
    "sameSite": "lax",
    "secure": true,
    "session": false,
    "storeId": null,
    "value": "abc123"
  },
  {
    "domain": "example.com",
    "expirationDate": null,
    "hostOnly": true,
    "httpOnly": false,
    "name": "theme",
    "path": "/",
    "sameSite": "unspecified",
    "secure": false,
    "session": true,
    "storeId": null,
    "value": "dark"
  },
  {
    "domain": ".example.com",
    "expirationDate": 1893456000,
    "hostOnly": false,
    "httpOnly": false,
    "name": "prefs",
    "path": "/",
    "sameSite": "no_restriction",
    "secure": true,
    "session": false,
    "storeId": null,
    "value": "lang%3Dzh"
  }
]`;

const OUTPUT_FILENAMES = {
  header: 'cookie-header.txt',
  json: 'cookies.json',
  netscape: 'cookies.txt',
};

function init() {
  const byId = (id) => document.getElementById(id);
  const elements = {
    input: byId('input'),
    output: byId('output'),
    inputFormat: byId('inputFormat'),
    outputFormat: byId('outputFormat'),
    defaultDomain: byId('defaultDomain'),
    pretty: byId('prettyJson'),
    httpOnlyPrefix: byId('httpOnlyPrefix'),
    status: byId('status'),
    warnings: byId('warnings'),
    copy: byId('copyBtn'),
    download: byId('downloadBtn'),
    example: byId('exampleBtn'),
    clear: byId('clearBtn'),
    themeToggle: byId('themeToggle'),
    extractBtn: byId('extractCookieBtn'),
    extractDescription: byId('extractDescription'),
    extractDialog: byId('extractDialog'),
  };

  if (!elements.input) return;

  const hasNativeExtractor =
    window.AndroidApp && typeof window.AndroidApp.openCookieExtractor === 'function';

  if (elements.extractDescription) {
    elements.extractDescription.textContent = hasNativeExtractor
      ? '已内置网页提取器：输入网址并登录，点击一次即可提取当前页面的 Cookie。'
      : '网页版受浏览器安全限制，不能跨站读取 Cookie；请用浏览器扩展，或使用 Android App 的内置提取网页。';
  }
  if (elements.extractBtn) {
    elements.extractBtn.textContent = hasNativeExtractor ? '打开内置提取网页' : '查看提取方法';
  }

  let debounceTimer = 0;

  function setOutput(text) {
    elements.output.value = text;
    const disabled = !text;
    elements.copy.disabled = disabled;
    elements.download.disabled = disabled;
  }

  function setStatus(kind, text) {
    elements.status.className = `status status-${kind}`;
    elements.status.textContent = text;
  }

  function renderWarnings(warnings) {
    elements.warnings.replaceChildren();
    for (const warning of warnings) {
      const item = document.createElement('li');
      item.textContent = warning;
      elements.warnings.appendChild(item);
    }
    elements.warnings.hidden = warnings.length === 0;
  }

  function convert() {
    const input = elements.input.value;
    if (!input.trim()) {
      setOutput('');
      setStatus('info', '在左侧粘贴 Cookie 内容后会自动转换。');
      renderWarnings([]);
      return;
    }

    try {
      const result = convertCookies(input, {
        inputFormat: elements.inputFormat.value,
        outputFormat: elements.outputFormat.value,
        defaultDomain: elements.defaultDomain.value,
        pretty: elements.pretty.checked,
        includeHttpOnlyPrefix: elements.httpOnlyPrefix.checked,
      });

      setOutput(result.output);
      const fromLabel = FORMAT_LABELS[result.format] ?? result.format;
      const toLabel = FORMAT_LABELS[elements.outputFormat.value] ?? elements.outputFormat.value;
      const warnSuffix = result.warnings.length ? ` · ${result.warnings.length} 条提示` : '';
      setStatus(
        result.warnings.length ? 'warn' : 'ok',
        `已识别 ${fromLabel} · ${result.cookies.length} 条 Cookie → ${toLabel}${warnSuffix}`,
      );
      renderWarnings(result.warnings);
    } catch (error) {
      setOutput('');
      setStatus('error', error instanceof Error ? error.message : String(error));
      renderWarnings([]);
    }
  }

  function scheduleConvert() {
    window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(convert, 160);
  }

  elements.input.addEventListener('input', scheduleConvert);
  elements.defaultDomain.addEventListener('input', scheduleConvert);
  for (const element of [
    elements.inputFormat,
    elements.outputFormat,
    elements.pretty,
    elements.httpOnlyPrefix,
  ]) {
    element.addEventListener('change', convert);
  }

  elements.example.addEventListener('click', () => {
    elements.input.value = EXAMPLE_JSON;
    elements.inputFormat.value = 'auto';
    convert();
  });

  elements.clear.addEventListener('click', () => {
    elements.input.value = '';
    convert();
  });

  elements.extractBtn.addEventListener('click', () => {
    if (hasNativeExtractor) {
      try {
        window.AndroidApp.openCookieExtractor();
      } catch {
        setStatus('error', '无法打开内置提取网页。');
      }
      return;
    }

    if (!elements.extractDialog) return;
    if (typeof elements.extractDialog.showModal === 'function') {
      elements.extractDialog.showModal();
    } else {
      elements.extractDialog.setAttribute('open', '');
    }
  });

  if (elements.extractDialog) {
    elements.extractDialog.addEventListener('click', (event) => {
      if (event.target === elements.extractDialog) {
        if (typeof elements.extractDialog.close === 'function') {
          elements.extractDialog.close();
        } else {
          elements.extractDialog.removeAttribute('open');
        }
      }
    });
  }

  window.__cookieConverterOnExtract = (payload) => {
    if (!payload || typeof payload.cookie !== 'string' || !payload.cookie.trim()) {
      setStatus('error', '没有从当前页面提取到 Cookie。');
      return;
    }

    elements.input.value = payload.cookie;
    elements.inputFormat.value = 'header';

    try {
      const host = new URL(payload.url).hostname;
      if (host) elements.defaultDomain.value = host;
    } catch {
      // No usable URL; keep the current default domain.
    }

    if (elements.outputFormat.value === 'header') {
      elements.outputFormat.value = 'netscape';
    }

    convert();
  };

  elements.copy.addEventListener('click', async () => {
    const text = elements.output.value;
    if (!text) return;

    const originalLabel = elements.copy.textContent;
    const flashLabel = (label) => {
      elements.copy.textContent = label;
      window.setTimeout(() => {
        elements.copy.textContent = originalLabel;
      }, 1500);
    };

    if (window.AndroidApp && typeof window.AndroidApp.copy === 'function') {
      try {
        window.AndroidApp.copy(text);
        flashLabel('已复制 ✓');
      } catch {
        flashLabel('复制失败');
      }
      return;
    }

    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        elements.output.focus();
        elements.output.select();
        copied = document.execCommand('copy');
        elements.output.setSelectionRange(0, 0);
      } catch {
        copied = false;
      }
    }

    flashLabel(copied ? '已复制 ✓' : '复制失败');
  });

  elements.download.addEventListener('click', () => {
    const text = elements.output.value;
    if (!text) return;

    const format = elements.outputFormat.value;
    const filename = OUTPUT_FILENAMES[format] ?? 'cookies.txt';

    if (window.AndroidApp && typeof window.AndroidApp.saveFile === 'function') {
      try {
        window.AndroidApp.saveFile(filename, text);
      } catch {
        // Let the outer WebView show its own save failure message if this throws.
      }
      return;
    }

    const mime = format === 'json' ? 'application/json' : 'text/plain';
    const blob = new Blob([text], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  let theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  const metaTheme = document.querySelector('meta[name="theme-color"]');

  function applyTheme(nextTheme) {
    theme = nextTheme;
    document.documentElement.dataset.theme = nextTheme;
    const dark = nextTheme === 'dark';
    elements.themeToggle.textContent = dark ? '☀️' : '🌙';
    elements.themeToggle.title = dark ? '切换到浅色模式' : '切换到深色模式';
    elements.themeToggle.setAttribute('aria-label', elements.themeToggle.title);
    if (metaTheme) metaTheme.content = dark ? '#171411' : '#f7f3ea';
  }

  applyTheme(theme);
  elements.themeToggle.addEventListener('click', () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      localStorage.setItem('cookie-converter-theme', next);
    } catch {
      // localStorage can be disabled; the toggle still works for this page view.
    }
  });

  convert();

  if (new URLSearchParams(window.location.search).has('demo')) {
    elements.input.value = EXAMPLE_JSON;
    elements.inputFormat.value = 'auto';
    convert();
  }

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Offline support is best-effort; the app still works without a service worker.
      });
    });
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
