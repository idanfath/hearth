import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildSearchUrl,
    detectDirectUrl,
    encodeSearchQuery,
    getFaviconUrl,
    isBareHostWithPort,
    isLocalOrPrivateHost,
    isPublicSearchableHost,
    normalizeTrigger,
    normalizeSearchUrl,
    normalizeUrl,
    safeHostname,
    urlIdentity,
} from '../src/url.ts';

test('normalizes shorthand domains, local/private hosts, and rejects unsafe or malformed URLs', () => {
    // Public HTTPS defaults
    assert.equal(normalizeUrl('example.com/path'), 'https://example.com/path');
    assert.equal(normalizeUrl('example.com:8443/app'), 'https://example.com:8443/app');
    assert.equal(normalizeUrl('https://example.com'), 'https://example.com/');

    // Local/private HTTP defaults
    assert.equal(normalizeUrl('localhost:5173/api'), 'http://localhost:5173/api');
    assert.equal(normalizeUrl('sub.localhost:3000'), 'http://sub.localhost:3000/');
    assert.equal(normalizeUrl('nas.local/ui'), 'http://nas.local/ui');
    assert.equal(normalizeUrl('nas.local.'), 'http://nas.local./');
    assert.equal(normalizeUrl('app.internal:3000'), 'http://app.internal:3000/');
    assert.equal(normalizeUrl('router.lan'), 'http://router.lan/');
    assert.equal(normalizeUrl('127.0.0.1:8080'), 'http://127.0.0.1:8080/');
    assert.equal(normalizeUrl('10.0.0.1'), 'http://10.0.0.1/');
    assert.equal(normalizeUrl('192.168.1.5'), 'http://192.168.1.5/');
    assert.equal(normalizeUrl('172.16.0.1'), 'http://172.16.0.1/');
    assert.equal(normalizeUrl('0.0.0.0:4000'), 'http://0.0.0.0:4000/');
    assert.equal(normalizeUrl('[::1]:3000/health'), 'http://[::1]:3000/health');

    // Rejections
    const rejected = [
        '//evil.com',
        '\\evil.com',
        '/etc/passwd',
        'https:///',
        'https:///path',
        'https://\\evil.com',
        'https://.',
        'https://..',
        'https://foo..',
        'https://.example.com',
        'https://example.com:0',
        'localhost:0',
        'localhost:99999',
        'javascript:1',
        'javascript:alert(1)',
        'javascript://alert(1)',
        'data:text/html,hi',
        'vbscript:1',
        'blob:https://example.com/1',
        'file:///etc/passwd',
        'mailto:a@b.com',
        'http:example.com',
    ];
    for (const bad of rejected) {
        assert.equal(normalizeUrl(bad), '', `expected empty for ${bad}`);
    }
});

test('checks host privacy helpers, safeHostname, and privacy-aware getFaviconUrl', () => {
    assert.equal(isLocalOrPrivateHost('localhost'), true);
    assert.equal(isLocalOrPrivateHost('sub.localhost'), true);
    assert.equal(isLocalOrPrivateHost('nas.local.'), true);
    assert.equal(isLocalOrPrivateHost('172.31.255.254'), true);
    assert.equal(isLocalOrPrivateHost('172.32.0.1'), false);
    assert.equal(isLocalOrPrivateHost('[fe80::1]'), true);
    assert.equal(isLocalOrPrivateHost('[fd00::1]'), true);
    assert.equal(isLocalOrPrivateHost('github.com'), false);

    assert.equal(isPublicSearchableHost('github.com'), true);
    assert.equal(isPublicSearchableHost('github.com.'), true);
    assert.equal(isPublicSearchableHost('localhost'), false);
    assert.equal(isPublicSearchableHost('nas.local'), false);
    assert.equal(isPublicSearchableHost('app.internal'), false);
    assert.equal(isPublicSearchableHost('router.lan'), false);
    assert.equal(isPublicSearchableHost('intranet'), false);
    assert.equal(isPublicSearchableHost('1.1.1.1'), false);
    assert.equal(isPublicSearchableHost('[::1]'), false);

    assert.equal(isBareHostWithPort('localhost:5173/api'), true);
    assert.equal(isBareHostWithPort('example.com:8443/app'), true);
    assert.equal(isBareHostWithPort('localhost:0'), false);
    assert.equal(isBareHostWithPort('localhost:99999'), false);
    assert.equal(isBareHostWithPort('javascript:1'), false);

    assert.equal(safeHostname('example.com/foo'), 'example.com');
    assert.equal(safeHostname('http://[::1]:8080/api'), '[::1]');
    assert.equal(safeHostname('javascript:alert(1)'), '');
    assert.equal(safeHostname(''), '');

    assert.equal(
        getFaviconUrl('https://github.com/org'),
        'https://www.google.com/s2/favicons?domain_url=https://github.com&sz=64',
    );
    assert.equal(
        getFaviconUrl('https://github.com./'),
        'https://www.google.com/s2/favicons?domain_url=https://github.com&sz=64',
    );
    assert.equal(
        getFaviconUrl('https://calendar.google.com/calendar/u/0/r'),
        'https://www.google.com/s2/favicons?domain_url=https://calendar.google.com&sz=64',
    );
    // Private hosts never go to Google; their own /favicon.ico is used instead.
    assert.equal(getFaviconUrl('http://localhost:3000'), 'http://localhost:3000/favicon.ico');
    assert.equal(getFaviconUrl('http://nas.local'), 'http://nas.local/favicon.ico');
    assert.equal(getFaviconUrl('http://app.internal'), 'http://app.internal/favicon.ico');
    assert.equal(getFaviconUrl('http://router.lan'), 'http://router.lan/favicon.ico');
    assert.equal(getFaviconUrl('http://192.168.1.1'), 'http://192.168.1.1/favicon.ico');
    assert.equal(getFaviconUrl('http://127.0.0.1:8080'), 'http://127.0.0.1:8080/favicon.ico');
    assert.equal(getFaviconUrl('http://[::1]:8080'), 'http://[::1]:8080/favicon.ico');
    assert.equal(getFaviconUrl('http://intranet/wiki'), 'http://intranet/favicon.ico');
    assert.equal(getFaviconUrl('javascript:alert(1)'), '');
    assert.equal(getFaviconUrl(''), '');
});

test('normalizes valid bang triggers and rejects malformed tokens', () => {
    assert.equal(normalizeTrigger('gh'), 'gh');
    assert.equal(normalizeTrigger('!GH'), 'gh');
    assert.equal(normalizeTrigger('  !My-Docs-2  '), 'my-docs-2');
    assert.equal(normalizeTrigger('g'), 'g');
    assert.equal(normalizeTrigger('a'.repeat(32)), 'a'.repeat(32));

    for (const invalid of [
        '',
        '   ',
        '!',
        '!!gh',
        '-gh',
        'gh-',
        'gh search',
        'c++',
        'a'.repeat(33),
    ]) {
        assert.equal(normalizeTrigger(invalid), '', `expected empty for ${invalid}`);
    }
});

test('validates searchUrl templates safely and builds search URLs without injection or path collapse', () => {
    assert.equal(
        normalizeSearchUrl('github.com/search?q=%s'),
        'https://github.com/search?q=%s',
    );
    assert.equal(
        normalizeSearchUrl('https://en.wikipedia.org/wiki/%s'),
        'https://en.wikipedia.org/wiki/%s',
    );
    assert.equal(
        normalizeSearchUrl('https://app.example/#/q=%s'),
        'https://app.example/#/q=%s',
    );
    assert.equal(
        normalizeSearchUrl('localhost:3000/q?s=%s'),
        'http://localhost:3000/q?s=%s',
    );
    assert.equal(
        normalizeSearchUrl('nas.local/search?q=%s'),
        'http://nas.local/search?q=%s',
    );
    assert.equal(
        normalizeSearchUrl('https://example.com/?a=%s&b=%s'),
        'https://example.com/?a=%s&b=%s',
    );
    assert.equal(
        normalizeSearchUrl('https://user:__OMNIBAR_S__@example.com/?q=%s'),
        'https://user:__OMNIBAR_S__@example.com/?q=%s',
    );
    assert.equal(
        normalizeSearchUrl('https://omnibarsentinel.com/?q=%s'),
        'https://omnibarsentinel.com/?q=%s',
    );
    assert.equal(
        normalizeSearchUrl('https://%6fmnibarsentinel.com/?q=%s'),
        'https://omnibarsentinel.com/?q=%s',
    );

    const rejectedTemplates = [
        'https://example.com/search',
        'javascript:alert("%s")',
        'data:text/html,%s',
        '//%s',
        '/%s',
        'https:///%s',
        'https://\\%s',
        'https://%s.example.com/?q=%s',
        'https://user:%s@example.com/?q=%s',
        'https://%s:pass@example.com/?q=%s',
        'https://example.com:%s/?q=%s',
        'https://.:80/?q=%s',
        'https://example.com:0/?q=%s',
    ];
    for (const bad of rejectedTemplates) {
        assert.equal(normalizeSearchUrl(bad), '', `expected empty for ${bad}`);
    }

    assert.equal(
        buildSearchUrl('https://example.com/?q=%s', 'c++ & rust / a?b#c $&'),
        'https://example.com/?q=c%2B%2B%20%26%20rust%20%2F%20a%3Fb%23c%20%24%26',
    );
    assert.equal(
        encodeSearchQuery('\uD800hello\uDC00🚀'),
        '%EF%BF%BDhello%EF%BF%BD%F0%9F%9A%80',
    );
    assert.equal(
        buildSearchUrl('https://example.com/?q=%s', '\uD800hello\uDC00🚀'),
        'https://example.com/?q=%EF%BF%BDhello%EF%BF%BD%F0%9F%9A%80',
    );

    // Prevent WHATWG %2E / %2E%2E path collapse
    assert.equal(
        buildSearchUrl('https://en.wikipedia.org/wiki/%s', '..'),
        'https://en.wikipedia.org/wiki/%2E%2E',
    );
    assert.equal(
        buildSearchUrl('https://en.wikipedia.org/wiki/%s', '.'),
        'https://en.wikipedia.org/wiki/%2E',
    );
    assert.equal(
        buildSearchUrl('https://www.google.com/maps/search/%s', '..'),
        'https://www.google.com/maps/search/%2E%2E',
    );
    assert.equal(
        buildSearchUrl('https://en.wikipedia.org/wiki/%s', '../admin'),
        'https://en.wikipedia.org/wiki/..%2Fadmin',
    );
    assert.equal(
        buildSearchUrl('https://en.wikipedia.org/wiki/%s', 'a/..'),
        'https://en.wikipedia.org/wiki/a%2F..',
    );
});

test('treats URL variants as the same identity', () => {
    assert.equal(urlIdentity('https://example.com'), urlIdentity('https://example.com/'));
    assert.equal(urlIdentity('https://example.com'), urlIdentity('https://EXAMPLE.com/'));
    assert.equal(urlIdentity('https://example.com:443/a'), urlIdentity('https://example.com/a'));
    assert.equal(urlIdentity('http://example.com:80/a/'), urlIdentity('http://example.com/a'));
    assert.equal(urlIdentity('https://example.com/?b=2&a=1'), urlIdentity('https://example.com/?a=1&b=2'));
    assert.notEqual(urlIdentity('https://example.com/a'), urlIdentity('https://example.com/b'));
    assert.notEqual(urlIdentity('https://example.com/#/inbox'), urlIdentity('https://example.com/#/sent'));
    assert.notEqual(urlIdentity('https://example.com/a#frag'), urlIdentity('https://example.com/a'));
    assert.equal(urlIdentity('not a url'), '');
});


test('detectDirectUrl accepts valid URLs, domains, localhost, and IPv4/IPv6 while rejecting false positives', () => {
  // True positives
  assert.equal(detectDirectUrl('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(detectDirectUrl('http://intranet/wiki'), 'http://intranet/wiki');
  assert.equal(detectDirectUrl('http://[::1]:8080/api'), 'http://[::1]:8080/api');
  assert.equal(
    detectDirectUrl('https://[2001:db8::1]:8443/docs'),
    'https://[2001:db8::1]:8443/docs',
  );
  assert.equal(detectDirectUrl('[::1]:8080'), 'http://[::1]:8080/');
  assert.equal(detectDirectUrl('localhost'), 'http://localhost/');
  assert.equal(detectDirectUrl('localhost:5173/api'), 'http://localhost:5173/api');
  assert.equal(detectDirectUrl('api.localhost:3000'), 'http://api.localhost:3000/');
  assert.equal(detectDirectUrl('nas.local'), 'http://nas.local/');
  assert.equal(detectDirectUrl('dev.internal:8080'), 'http://dev.internal:8080/');
  assert.equal(detectDirectUrl('router.lan'), 'http://router.lan/');
  assert.equal(detectDirectUrl('127.0.0.1:8080/v1'), 'http://127.0.0.1:8080/v1');
  assert.equal(detectDirectUrl('192.168.1.1'), 'http://192.168.1.1/');
  assert.equal(detectDirectUrl('1.1.1.1'), 'https://1.1.1.1/');
  assert.equal(detectDirectUrl('example.com/docs'), 'https://example.com/docs');
  assert.equal(detectDirectUrl('example.com:8080'), 'https://example.com:8080/');
  assert.equal(detectDirectUrl('react.dev'), 'https://react.dev/');
  assert.equal(detectDirectUrl('docs.rs/tokio'), 'https://docs.rs/tokio');
  assert.equal(detectDirectUrl('crates.io'), 'https://crates.io/');
  assert.equal(detectDirectUrl('bun.sh'), 'https://bun.sh/');
  assert.equal(detectDirectUrl('obsidian.md'), 'https://obsidian.md/');
  assert.equal(detectDirectUrl('README.md/'), 'https://readme.md/');

  // False positives
  const rejected = [
    'example.com docs',
    'bookmarks.json',
    'App.tsx',
    'lib.ts',
    'node.js',
    'styles.css',
    'Main.java',
    'main.go',
    'README.md',
    'PRODUCT.md',
    'main.py',
    'backup.zip',
    'video.mov',
    '1.2.3',
    '1.2.3:8080',
    'v1.2.3:8080',
    'http://1.2.3:8080',
    'https://99999',
    'http://0x7f000001',
    '3.14',
    'user@example.com',
    '//evil.com',
    '/etc/passwd',
    'javascript:alert(1)',
    'localhost:0',
    'localhost:99999',
    'http://[::1]:0/api',
    'http://[::1]:99999/api',
  ];
  for (const input of rejected) {
    assert.equal(detectDirectUrl(input), '', `expected empty for ${input}`);
  }
});
