const TRIGGER_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

function hasControlChars(value: string): boolean {
    for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        if (code <= 0x1f || code === 0x7f) return true;
    }
    return false;
}

export function isLocalOrPrivateHost(hostname: string): boolean {
    const host = hostname.toLowerCase().replace(/\.$/, '');
    if (
        host === 'localhost'
        || host.endsWith('.localhost')
        || host.endsWith('.local')
        || host.endsWith('.internal')
        || host.endsWith('.lan')
        || host === '0.0.0.0'
        || host === '[::1]'
        || host === '[::]'
    ) {
        return true;
    }
    if (/^\[(?:fe80:|f[cd][0-9a-f]{2}:)/i.test(host)) {
        return true;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!ipv4) return false;
    const [a, b, c, d] = ipv4.slice(1).map(Number);
    if ([a, b, c, d].some((n) => n > 255)) return false;
    return (
        a === 127
        || a === 10
        || (a === 192 && b === 168)
        || (a === 172 && b >= 16 && b <= 31)
        || (a === 169 && b === 254)
    );
}

export function isPublicSearchableHost(hostname: string): boolean {
    const host = hostname.toLowerCase().replace(/\.$/, '');
    if (!host || isLocalOrPrivateHost(host)) return false;
    if (host.startsWith('[')) return false;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return false;
    const labels = host.split('.');
    if (labels.length < 2) return false;
    return !/^\d+$/.test(labels[labels.length - 1]);
}

export function isBareHostWithPort(value: string): boolean {
    const match = value.match(
        /^(\[[0-9a-f:]+\]|localhost\.?|[a-z0-9-]+(?:\.[a-z0-9-]+)+\.?):(\d{1,5})(?:[/?#]|$)/i,
    );
    if (!match) return false;
    const port = Number(match[2]);
    return port >= 1 && port <= 65535;
}

function isValidParsedHttpUrl(parsed: URL): boolean {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname;
    if (
        !host
        || host === '.'
        || host === '..'
        || host.startsWith('.')
        || host.endsWith('..')
        || host.includes('..')
    ) {
        return false;
    }
    if (parsed.port === '0') return false;
    return true;
}

export function normalizeUrl(url: string): string {
    const value = url.trim();
    if (!value || hasControlChars(value) || /^[/\\?#]/.test(value)) return '';

    try {
        const httpMatch = value.match(/^https?:\/\/([\s\S]*)$/i);
        let parsed: URL;

        if (httpMatch) {
            const afterSlashes = httpMatch[1];
            if (!afterSlashes || /^[/\\?#]/.test(afterSlashes)) return '';
            if (afterSlashes.split(/[/?#]/, 1)[0].includes('\\')) return '';
            parsed = new URL(value);
        } else {
            if (/^[a-z][a-z\d+.-]*:/i.test(value) && !isBareHostWithPort(value)) {
                return '';
            }
            if (value.split(/[/?#]/, 1)[0].includes('\\')) return '';
            const probeHttp = new URL(`http://${value}`);
            parsed = isLocalOrPrivateHost(probeHttp.hostname)
                ? probeHttp
                : new URL(`https://${value}`);
        }

        return isValidParsedHttpUrl(parsed) ? parsed.href : '';
    } catch {
        return '';
    }
}

export function safeHostname(url: string): string {
    const normalized = normalizeUrl(url);
    if (!normalized) return '';
    try {
        return new URL(normalized).hostname;
    } catch {
        return '';
    }
}

// Identity key for duplicate detection: lowercase host, strip default
// ports, drop trailing slash (except root), sort query. Fragment stays:
// hash-routed pages and doc anchors are different destinations.
export function urlIdentity(url: string): string {
    const normalized = normalizeUrl(url);
    if (!normalized) return '';

    try {
        const parsed = new URL(normalized);
        const host = parsed.hostname.toLowerCase();
        const isDefaultPort = (parsed.protocol === 'http:' && parsed.port === '80')
            || (parsed.protocol === 'https:' && parsed.port === '443');
        const port = !parsed.port || isDefaultPort ? '' : `:${parsed.port}`;
        const path = parsed.pathname.replace(/\/+$/, '') || '/';
        const params = new URLSearchParams(parsed.search);
        params.sort();
        const query = [...params].length ? `?${params}` : '';

        return `${parsed.protocol}//${host}${port}${path}${query}${parsed.hash}`;
    } catch {
        return normalized;
    }
}

/**
 * Public sites use Google's favicon service. Private hosts (localhost, LAN,
 * IPs) are never sent to Google; their own /favicon.ico is requested instead.
 * The https:// origin matters: a bare domain is looked up over http, which gives
 * the generic "G" for calendar.google.com, mail.google.com and others.
 * Callers should fall back to a monogram when the image fails to load.
 */
export function getFaviconUrl(url: string, size = 64): string {
    const normalized = normalizeUrl(url);
    if (!normalized) return '';
    const host = safeHostname(normalized).replace(/\.$/, '');
    if (!host) return '';
    if (isPublicSearchableHost(host)) {
        return `https://www.google.com/s2/favicons?domain_url=https://${host}&sz=${size}`;
    }
    return `${new URL(normalized).origin}/favicon.ico`;
}

export function normalizeTrigger(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    const withoutBang = trimmed.startsWith('!') ? trimmed.slice(1) : trimmed;
    const candidate = withoutBang.toLowerCase();
    return TRIGGER_PATTERN.test(candidate) ? candidate : '';
}

export function normalizeSearchUrl(template: string): string {
    const value = template.trim();
    if (
        !value
        || hasControlChars(value)
        || !value.includes('%s')
        || /^[/\\?#]/.test(value)
    ) {
        return '';
    }

    try {
        const httpMatch = value.match(/^https?:\/\/([\s\S]*)$/i);
        if (httpMatch) {
            const afterSlashes = httpMatch[1];
            if (!afterSlashes || /^[/\\?#]/.test(afterSlashes)) return '';
            if (afterSlashes.split(/[/?#]/, 1)[0].includes('\\')) return '';
        } else {
            if (/^[a-z][a-z\d+.-]*:/i.test(value) && !isBareHostWithPort(value)) {
                return '';
            }
            if (value.split(/[/?#]/, 1)[0].includes('\\')) return '';
        }

        // Check sentinel against both raw input and percent-decoded WHATWG href
        const dummyReplaced = value.replaceAll('%s', '0');
        const dummyHrefLower = new URL(
            httpMatch ? dummyReplaced : `http://${dummyReplaced}`,
        ).href.toLowerCase();
        const lowerValue = value.toLowerCase();

        let sentinel = 'omnibarsentinel';
        while (lowerValue.includes(sentinel) || dummyHrefLower.includes(sentinel)) {
            sentinel += '0';
        }

        const withSentinel = value.replaceAll('%s', sentinel);
        let probe: URL;
        if (httpMatch) {
            probe = new URL(withSentinel);
        } else {
            const probeHttp = new URL(`http://${withSentinel}`);
            if (probeHttp.hostname.includes(sentinel)) return '';
            probe = isLocalOrPrivateHost(probeHttp.hostname)
                ? probeHttp
                : new URL(`https://${withSentinel}`);
        }

        if (!isValidParsedHttpUrl(probe)) return '';
        if (
            probe.username.includes(sentinel)
            || probe.password.includes(sentinel)
            || probe.hostname.includes(sentinel)
            || probe.port.includes(sentinel)
        ) {
            return '';
        }

        const result = probe.href.replaceAll(sentinel, '%s');
        return result.includes('%s') ? result : '';
    } catch {
        return '';
    }
}

export function encodeSearchQuery(rawQuery: string): string {
    // ES2022-safe lone-surrogate replacement (avoids ES2024 String.prototype.toWellFormed)
    let wellFormed = '';
    for (const ch of rawQuery) {
        const code = ch.codePointAt(0)!;
        wellFormed += code >= 0xd800 && code <= 0xdfff ? '\uFFFD' : ch;
    }
    const encoded = encodeURIComponent(wellFormed);
    return encoded === '.' || encoded === '..'
        ? encoded.replaceAll('.', '%2E')
        : encoded;
}

export function buildSearchUrl(template: string, rawQuery: string): string {
    const normalized = normalizeSearchUrl(template);
    if (!normalized) return '';
    const encoded = encodeSearchQuery(rawQuery);
    const substituted = normalized.replaceAll('%s', () => encoded);
    try {
        return isValidParsedHttpUrl(new URL(substituted)) ? substituted : '';
    } catch {
        return '';
    }
}

const DNS_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

const RECOGNIZED_TLDS = new Set([
  // Standard 2-letter ISO ccTLDs
  'ac', 'ad', 'ae', 'af', 'ag', 'ai', 'al', 'am', 'ao', 'aq', 'ar', 'as', 'at', 'au', 'aw', 'ax', 'az',
  'ba', 'bb', 'bd', 'be', 'bf', 'bg', 'bh', 'bi', 'bj', 'bm', 'bn', 'bo', 'br', 'bs', 'bt', 'bv', 'bw', 'by', 'bz',
  'ca', 'cc', 'cd', 'cf', 'cg', 'ch', 'ci', 'ck', 'cl', 'cm', 'cn', 'co', 'cr', 'cu', 'cv', 'cw', 'cx', 'cy', 'cz',
  'de', 'dj', 'dk', 'dm', 'do', 'dz', 'ec', 'ee', 'eg', 'er', 'es', 'et', 'eu', 'fi', 'fj', 'fk', 'fm', 'fo', 'fr',
  'ga', 'gb', 'gd', 'ge', 'gf', 'gg', 'gh', 'gi', 'gl', 'gm', 'gn', 'gp', 'gq', 'gr', 'gs', 'gt', 'gu', 'gw', 'gy',
  'hk', 'hm', 'hn', 'hr', 'ht', 'hu', 'id', 'ie', 'il', 'im', 'in', 'io', 'iq', 'ir', 'is', 'it', 'je', 'jm', 'jo', 'jp',
  'ke', 'kg', 'kh', 'ki', 'km', 'kn', 'kp', 'kr', 'kw', 'ky', 'kz', 'la', 'lb', 'lc', 'li', 'lk', 'lr', 'ls', 'lt', 'lu', 'lv', 'ly',
  'ma', 'mc', 'md', 'me', 'mf', 'mg', 'mh', 'mk', 'ml', 'mm', 'mn', 'mo', 'mp', 'mq', 'mr', 'ms', 'mt', 'mu', 'mv', 'mw', 'mx', 'my', 'mz',
  'na', 'nc', 'ne', 'nf', 'ng', 'ni', 'nl', 'no', 'np', 'nr', 'nu', 'nz', 'om', 'pa', 'pe', 'pf', 'pg', 'ph', 'pk', 'pl', 'pm', 'pn', 'pr', 'ps', 'pt', 'pw', 'py',
  'qa', 're', 'ro', 'rs', 'ru', 'rw', 'sa', 'sb', 'sc', 'sd', 'se', 'sg', 'sh', 'si', 'sj', 'sk', 'sl', 'sm', 'sn', 'so', 'sr', 'ss', 'st', 'su', 'sv', 'sx', 'sy', 'sz',
  'tc', 'td', 'tf', 'tg', 'th', 'tj', 'tk', 'tl', 'tm', 'tn', 'to', 'tr', 'tt', 'tv', 'tw', 'tz', 'ua', 'ug', 'uk', 'us', 'uy', 'uz',
  'va', 'vc', 've', 'vg', 'vi', 'vn', 'vu', 'wf', 'ws', 'ye', 'yt', 'za', 'zm', 'zw',
  // Common web & developer gTLDs (excludes code/config/asset extensions like js, ts, tsx, json, css, html, go, java, etc.)
  'com', 'org', 'net', 'edu', 'gov', 'mil', 'int', 'info', 'biz', 'pro', 'xyz', 'online', 'site', 'tech', 'store',
  'blog', 'app', 'dev', 'page', 'cloud', 'tools', 'design', 'studio', 'work', 'world', 'live', 'news', 'media',
  'video', 'social', 'community', 'network', 'systems', 'solutions', 'services', 'digital', 'agency', 'company',
  'team', 'group', 'space', 'zone', 'link', 'click', 'wtf', 'lol', 'fun', 'games', 'run', 'codes', 'software',
  'rocks', 'ninja', 'wiki', 'guide', 'docs', 'chat', 'email', 'money', 'finance', 'art', 'music', 'film', 'zip', 'mov',
]);

function isStrictIpv4(host: string): boolean {
  const match = host.match(
    /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/,
  );
  if (!match) return false;
  return match.slice(1).every((octet) => Number(octet) <= 255);
}

export function detectDirectUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.startsWith('!') || /\s/.test(trimmed) || /^[/\\?#]/.test(trimmed)) {
    return '';
  }

  // 1. Explicit http:// or https://
  const httpMatch = trimmed.match(/^https?:\/\/([\s\S]*)$/i);
  if (httpMatch) {
    const normalized = normalizeUrl(trimmed);
    if (!normalized) return '';

    const authority = httpMatch[1].split(/[/?#]/, 1)[0];
    if (!authority || authority.includes('\\')) return '';
    const atIndex = authority.lastIndexOf('@');
    const hostPort = atIndex >= 0 ? authority.slice(atIndex + 1) : authority;
    if (!hostPort) return '';

    if (hostPort.startsWith('[')) {
      const ipv6Match = hostPort.match(/^(\[[0-9a-f:]+\])(?::(\d{1,5}))?$/i);
      if (!ipv6Match) return '';
      if (ipv6Match[2] !== undefined) {
        const port = Number(ipv6Match[2]);
        if (port < 1 || port > 65535) return '';
      }
      return normalized;
    }

    const hostPortMatch = hostPort.match(/^([^:]+)(?::(\d{1,5}))?$/);
    if (!hostPortMatch) return '';
    const [, rawHost, rawPort] = hostPortMatch;
    if (rawPort !== undefined) {
      const port = Number(rawPort);
      if (port < 1 || port > 65535) return '';
    }

    if (rawHost.toLowerCase().replace(/\.$/, '') === 'localhost' && !rawHost.endsWith('..')) {
      return normalized;
    }
    if (/^[\d.]+$/.test(rawHost)) {
      return isStrictIpv4(rawHost) ? normalized : '';
    }

    const parsedHost = new URL(normalized).hostname.replace(/\.$/, '');
    const labels = parsedHost.split('.');
    if (
      !parsedHost
      || labels.some((label) => !DNS_LABEL_PATTERN.test(label))
      || /^\d+$/.test(labels[labels.length - 1])
    ) {
      return '';
    }
    return normalized;
  }

  // 2. Reject non-HTTP(S) schemes unless bare host:port
  if (/^[a-z][a-z\d+.-]*:/i.test(trimmed) && !isBareHostWithPort(trimmed)) {
    return '';
  }

  // 3. No-scheme inputs
  const authority = trimmed.split(/[/?#]/, 1)[0];
  const rest = trimmed.slice(authority.length);
  if (!authority || authority.includes('@') || authority.includes('\\')) {
    return '';
  }

  if (authority.startsWith('[')) {
    const ipv6Match = authority.match(/^(\[[0-9a-f:]+\])(?::(\d{1,5}))?$/i);
    if (!ipv6Match) return '';
    if (ipv6Match[2] !== undefined) {
      const port = Number(ipv6Match[2]);
      if (port < 1 || port > 65535) return '';
    }
    return normalizeUrl(trimmed);
  }

  const hostPortMatch = authority.match(/^([^:]+)(?::(\d{1,5}))?$/);
  if (!hostPortMatch) return '';
  const [, rawHost, rawPort] = hostPortMatch;
  if (rawPort !== undefined) {
    const port = Number(rawPort);
    if (port < 1 || port > 65535) return '';
  }

  if (/^[\d.]+$/.test(rawHost)) {
    if (!isStrictIpv4(rawHost)) return '';
    const useHttp = isLocalOrPrivateHost(rawHost)
      || (rawPort !== undefined && rawPort !== '443');
    return normalizeUrl(`${useHttp ? 'http' : 'https'}://${trimmed}`);
  }

  if (rawHost.endsWith('..')) return '';
  const hostWithoutTrailingDot = rawHost.replace(/\.$/, '');
  const lowerHost = hostWithoutTrailingDot.toLowerCase();
  if (
    lowerHost === 'localhost'
    || lowerHost.endsWith('.localhost')
    || lowerHost.endsWith('.local')
    || lowerHost.endsWith('.internal')
    || lowerHost.endsWith('.lan')
  ) {
    const labels = lowerHost.split('.');
    return labels.every((label) => DNS_LABEL_PATTERN.test(label))
      ? normalizeUrl(trimmed)
      : '';
  }

  const labels = hostWithoutTrailingDot.split('.');
  if (labels.length < 2 || labels.some((label) => !DNS_LABEL_PATTERN.test(label))) {
    return '';
  }

  const tld = labels[labels.length - 1].toLowerCase();
  if (/^\d+$/.test(tld)) return '';
  if (rawPort !== undefined) return normalizeUrl(trimmed);

  if (!RECOGNIZED_TLDS.has(tld) && !/^xn--[a-z0-9]{2,59}$/.test(tld)) {
    return '';
  }
  if ((tld === 'zip' || tld === 'mov') && !rest.startsWith('/')) {
    return '';
  }
  if (
    labels.length === 2
    && rest === ''
    && /^(?:readme|changelog|license|contributing|product|agents|claude|todo|notes|index|main|app|setup|config)\.(?:md|py|pl|sh|rs)$/i.test(hostWithoutTrailingDot)
  ) {
    return '';
  }

  return normalizeUrl(trimmed);
}
