import test from 'node:test';
import assert from 'node:assert/strict';

import {
  convertCookies,
  detectFormat,
  normalizeSameSite,
  parseBrowserCookies,
  parseCookieHeader,
  parseCookieText,
  parseNetscapeCookies,
  serializeBrowserCookies,
  serializeCookieHeader,
  serializeNetscapeCookies,
} from '../src/app.js';

test('detectFormat recognises all supported inputs', () => {
  assert.equal(detectFormat('a=1; b=2'), 'header');
  assert.equal(detectFormat('Cookie: a=1; b=2'), 'header');
  assert.equal(detectFormat('[{"name":"a","value":"1"}]'), 'json');
  assert.equal(detectFormat('{"cookies":[{"name":"a","value":"1"}]}'), 'json');
  assert.equal(detectFormat('[not json'), 'json');
  assert.equal(
    detectFormat('# Netscape HTTP Cookie File\n.example.com\tTRUE\t/\tTRUE\t0\ta\t1\n'),
    'netscape',
  );
  assert.equal(detectFormat('.example.com\tTRUE\t/\tTRUE\t0\ta\t1'), 'netscape');
  assert.equal(detectFormat('   \n'), 'empty');
});

test('normalizeSameSite maps browser values to Cookie-Editor values', () => {
  assert.equal(normalizeSameSite('Lax'), 'lax');
  assert.equal(normalizeSameSite('strict'), 'strict');
  assert.equal(normalizeSameSite('no_restriction'), 'no_restriction');
  assert.equal(normalizeSameSite('none'), 'no_restriction');
  assert.equal(normalizeSameSite('noRestriction'), 'no_restriction');
  assert.equal(normalizeSameSite(true), 'no_restriction');
  assert.equal(normalizeSameSite(false), 'unspecified');
  assert.equal(normalizeSameSite(undefined), 'unspecified');
  assert.equal(normalizeSameSite('nonsense'), 'unspecified');
});

test('parseCookieHeader parses names, empty values and equals signs', () => {
  const result = parseCookieHeader('Cookie: sid=abc; theme=dark; prefs=a=b=c; empty=;');
  assert.deepEqual(
    result.cookies.map((cookie) => [cookie.name, cookie.value]),
    [
      ['sid', 'abc'],
      ['theme', 'dark'],
      ['prefs', 'a=b=c'],
      ['empty', ''],
    ],
  );
  assert.deepEqual(result.warnings, []);
  assert.equal(result.cookies[0].domain, '');
  assert.equal(result.cookies[0].path, '/');
  assert.equal(result.cookies[0].expires, null);
});

test('parseCookieHeader respects quoted semicolons and skips junk', () => {
  const result = parseCookieHeader('a="x;y"; weird; b=2');
  assert.deepEqual(
    result.cookies.map((cookie) => [cookie.name, cookie.value]),
    [
      ['a', '"x;y"'],
      ['b', '2'],
    ],
  );
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /weird/);
});

test('parseCookieHeader accepts a multi-line header', () => {
  const result = parseCookieHeader('a=1\nb=2');
  assert.deepEqual(
    result.cookies.map((cookie) => cookie.name),
    ['a', 'b'],
  );
});

test('parseNetscapeCookies handles attributes, sessions and #HttpOnly_', () => {
  const input = [
    '# Netscape HTTP Cookie File',
    '.example.com\tTRUE\t/\tTRUE\t1893456000\tsid\tabc',
    '#HttpOnly_.example.com\tTRUE\t/\tTRUE\t0\tsecret\txyz',
    'example.com\tFALSE\t/\tFALSE\t0\ttheme\tdark',
    '',
  ].join('\n');
  const result = parseNetscapeCookies(input);

  assert.equal(result.cookies.length, 3);
  assert.deepEqual(result.warnings, []);

  const [sid, secret, theme] = result.cookies;
  assert.equal(sid.name, 'sid');
  assert.equal(sid.value, 'abc');
  assert.equal(sid.domain, '.example.com');
  assert.equal(sid.path, '/');
  assert.equal(sid.secure, true);
  assert.equal(sid.httpOnly, false);
  assert.equal(sid.expires, 1893456000);
  assert.equal(sid.hostOnly, false);

  assert.equal(secret.httpOnly, true);
  assert.equal(secret.expires, null);

  assert.equal(theme.domain, 'example.com');
  assert.equal(theme.secure, false);
  assert.equal(theme.expires, null);
  assert.equal(theme.hostOnly, true);
});

test('parseNetscapeCookies warns about malformed rows', () => {
  const input = [
    '.example.com\tTRUE\t/\tTRUE\t0\ta\t1',
    '.example.com\tTRUE\t/',
    '.example.com\tTRUE\t/\tTRUE\t0\t\tno-name',
  ].join('\n');
  const result = parseNetscapeCookies(input);
  assert.equal(result.cookies.length, 1);
  assert.equal(result.warnings.length, 2);
  assert.match(result.warnings[0], /第 2 行/);
  assert.match(result.warnings[1], /缺少 Cookie 名字/);
});

test('parseBrowserCookies supports Cookie-Editor JSON', () => {
  const input = JSON.stringify([
    {
      domain: '.example.com',
      expirationDate: 1893456000,
      hostOnly: false,
      httpOnly: true,
      name: 'session_id',
      path: '/',
      sameSite: 'lax',
      secure: true,
      session: false,
      storeId: null,
      value: 'abc123',
    },
    {
      domain: 'example.com',
      expirationDate: null,
      hostOnly: true,
      httpOnly: false,
      name: 'theme',
      path: '/',
      sameSite: 'unspecified',
      secure: false,
      session: true,
      storeId: null,
      value: 'dark',
    },
  ]);
  const result = parseBrowserCookies(input);
  assert.equal(result.cookies.length, 2);
  assert.deepEqual(result.warnings, []);

  const [session, theme] = result.cookies;
  assert.equal(session.expires, 1893456000);
  assert.equal(session.sameSite, 'lax');
  assert.equal(session.hostOnly, false);
  assert.equal(session.httpOnly, true);
  assert.equal(session.secure, true);
  assert.equal(theme.expires, null);
  assert.equal(theme.hostOnly, true);
});

test('parseBrowserCookies accepts EditThisCookie fields and wrappers', () => {
  const result = parseBrowserCookies(
    JSON.stringify({
      cookies: [
        {
          domain: '.example.com',
          expirationDate: 1893456000.75,
          name: 'sid',
          path: '/app',
          sameSite: 'none',
          secure: true,
          httpOnly: true,
          value: 'xyz',
        },
      ],
    }),
  );
  assert.equal(result.cookies.length, 1);
  assert.equal(result.cookies[0].expires, 1893456000);
  assert.equal(result.cookies[0].sameSite, 'no_restriction');
  assert.equal(result.cookies[0].hostOnly, false);
});

test('parseBrowserCookies treats invalid expiry as a session cookie', () => {
  const result = parseBrowserCookies(
    JSON.stringify([{ name: 'a', value: '1', expirationDate: 'not-a-date' }]),
  );
  assert.equal(result.cookies[0].expires, null);
  assert.equal(result.warnings.length, 1);
  assert.match(result.warnings[0], /过期时间无效/);
});

test('parseBrowserCookies skips malformed entries and reports invalid JSON', () => {
  const result = parseBrowserCookies(
    JSON.stringify([{ value: 'no-name' }, { name: 'ok', value: '1' }, null]),
  );
  assert.deepEqual(
    result.cookies.map((cookie) => cookie.name),
    ['ok'],
  );
  assert.equal(result.warnings.length, 2);

  assert.throws(() => parseBrowserCookies('{broken'), /不是有效的 JSON/);
  assert.throws(() => parseBrowserCookies('{"hello":"world"}'), /Cookie 数组/);
});

test('parseCookieText dispatches and validates explicit formats', () => {
  assert.equal(parseCookieText('a=1').format, 'header');
  assert.equal(parseCookieText('a=1', 'header').cookies.length, 1);
  assert.throws(() => parseCookieText('a=1', 'nope'), /未知的输入格式/);
});

test('serializeCookieHeader joins cookies', () => {
  assert.equal(
    serializeCookieHeader([
      { name: 'a', value: '1' },
      { name: 'b', value: '2' },
    ]),
    'a=1; b=2',
  );
});

test('serializeBrowserCookies emits Cookie-Editor compatible JSON', () => {
  const cookies = parseCookieText(
    '.example.com\tTRUE\t/\tTRUE\t1893456000\tsid\tabc',
  ).cookies;
  const parsed = JSON.parse(serializeBrowserCookies(cookies));
  assert.deepEqual(parsed, [
    {
      domain: '.example.com',
      expirationDate: 1893456000,
      hostOnly: false,
      httpOnly: false,
      name: 'sid',
      path: '/',
      sameSite: 'unspecified',
      secure: true,
      session: false,
      storeId: null,
      value: 'abc',
    },
  ]);
});

test('serializeBrowserCookies can disable JSON indentation', () => {
  const output = serializeBrowserCookies([{ name: 'a', value: '1', domain: 'example.com' }], {
    pretty: false,
  });
  assert.equal(output.trim().includes('\n'), false);
});

test('serializeBrowserCookies requires domains and can apply defaults', () => {
  const headerCookies = parseCookieHeader('a=1; b=2').cookies;
  assert.throws(
    () => serializeBrowserCookies(headerCookies, {}),
    /缺少 domain/,
  );

  const withDefault = JSON.parse(
    serializeBrowserCookies(headerCookies, { defaultDomain: '.example.com' }),
  );
  assert.equal(withDefault[0].domain, '.example.com');
  assert.equal(withDefault[0].hostOnly, false);
  assert.equal(withDefault[0].session, true);
  assert.equal(withDefault[0].expirationDate, null);

  const hostDefault = JSON.parse(
    serializeBrowserCookies(headerCookies, { defaultDomain: 'example.com' }),
  );
  assert.equal(hostDefault[0].hostOnly, true);
});

test('serializeNetscapeCookies writes headers, attributes and #HttpOnly_', () => {
  const cookies = [
    {
      domain: '.example.com',
      path: '/',
      expires: 1893456000,
      httpOnly: true,
      secure: true,
      hostOnly: false,
      name: 'sid',
      value: 'abc',
      sameSite: 'unspecified',
    },
    {
      domain: 'example.com',
      path: '/',
      expires: null,
      httpOnly: false,
      secure: false,
      hostOnly: true,
      name: 'theme',
      value: 'dark',
      sameSite: 'unspecified',
    },
  ];
  const output = serializeNetscapeCookies(cookies);
  const lines = output.split('\n');
  assert.match(lines[0], /^# Netscape HTTP Cookie File/);
  assert.equal(
    lines[3],
    '#HttpOnly_.example.com\tTRUE\t/\tTRUE\t1893456000\tsid\tabc',
  );
  assert.equal(lines[4], 'example.com\tFALSE\t/\tFALSE\t0\ttheme\tdark');

  const withoutPrefix = serializeNetscapeCookies(cookies, {
    includeHttpOnlyPrefix: false,
  });
  assert.match(withoutPrefix, /^\.example\.com\tTRUE/m);
  assert.doesNotMatch(withoutPrefix, /#HttpOnly_/);
});

test('serializeNetscapeCookies requires domains and can apply defaults', () => {
  const headerCookies = parseCookieHeader('a=1').cookies;
  assert.throws(() => serializeNetscapeCookies(headerCookies), /缺少 domain/);

  const output = serializeNetscapeCookies(headerCookies, {
    defaultDomain: '.example.com',
  });
  assert.match(output, /^\.example\.com\tTRUE\t\/\tFALSE\t0\ta\t1$/m);
});

test('convertCookies returns an empty result for empty input', () => {
  const result = convertCookies('', { outputFormat: 'json' });
  assert.equal(result.output, '');
  assert.equal(result.format, 'empty');
  assert.deepEqual(result.cookies, []);
});

test('convertCookies converts a Cookie header into JSON', () => {
  const result = convertCookies('sid=abc; theme=dark', {
    inputFormat: 'auto',
    outputFormat: 'json',
    defaultDomain: '.example.com',
  });
  const parsed = JSON.parse(result.output);
  assert.equal(result.format, 'header');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].domain, '.example.com');
  assert.equal(parsed[0].expirationDate, null);
  assert.equal(parsed[0].session, true);
  assert.equal(parsed[0].sameSite, 'unspecified');
});

test('convertCookies converts browser JSON into a Cookie header', () => {
  const input = JSON.stringify([
    { name: 'a', value: '1', domain: '.example.com' },
    { name: 'b', value: 'two=three', domain: 'example.com' },
  ]);
  const result = convertCookies(input, { outputFormat: 'header' });
  assert.equal(result.output, 'a=1; b=two=three');
  assert.equal(result.format, 'json');
});

test('convertCookies round-trips browser JSON through cookies.txt', () => {
  const input = JSON.stringify([
    {
      domain: '.example.com',
      expirationDate: 1893456000,
      httpOnly: true,
      name: 'sid',
      path: '/',
      sameSite: 'lax',
      secure: true,
      value: 'abc',
    },
    {
      domain: 'example.com',
      httpOnly: false,
      name: 'theme',
      path: '/',
      secure: false,
      session: true,
      value: 'dark',
    },
  ]);
  const netscape = convertCookies(input, { outputFormat: 'netscape' });
  const back = parseNetscapeCookies(netscape.output);

  assert.deepEqual(
    back.cookies.map((cookie) => [cookie.name, cookie.value, cookie.domain]),
    [
      ['sid', 'abc', '.example.com'],
      ['theme', 'dark', 'example.com'],
    ],
  );
  assert.equal(back.cookies[0].httpOnly, true);
  assert.equal(back.cookies[0].secure, true);
  assert.equal(back.cookies[0].expires, 1893456000);
  assert.equal(back.cookies[0].hostOnly, false);
  assert.equal(back.cookies[1].expires, null);
  assert.equal(back.cookies[1].hostOnly, true);
});

test('convertCookies reports missing domains and warnings only once', () => {
  assert.throws(
    () => convertCookies('a=1', { outputFormat: 'netscape' }),
    /默认域名/,
  );

  const emptyJson = convertCookies('[]', { outputFormat: 'header' });
  assert.equal(emptyJson.output, '');
  assert.equal(emptyJson.warnings.length, 1);
  assert.match(emptyJson.warnings[0], /没有解析到任何 Cookie/);
});

test('convertCookies rejects an unknown output format', () => {
  assert.throws(
    () => convertCookies('a=1', { outputFormat: 'nope' }),
    /未知的输出格式/,
  );
});
