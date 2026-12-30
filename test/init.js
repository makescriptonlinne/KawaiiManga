window.NativeHTTP = {
  platform() { return 'web'; },
  appVersion() { return '0.0.0'; },
  request(id, method, url, headers, body) {
    const p = new URLSearchParams({ u: url, m: method || 'GET', h: (typeof headers === 'string' ? headers : JSON.stringify(headers || {})), b: body || '' });
    fetch('http://127.0.0.1:8898/proxy', { method: 'POST', body: p.toString() })
      .then((r) => r.json())
      .then((d) => window.__netResolve(id, JSON.stringify(d)))
      .catch((e) => window.__netResolve(id, JSON.stringify({ status: 0, error: String(e), body: '' })));
  },
  exit() { window.__exited = true; }
};
