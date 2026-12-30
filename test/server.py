import http.server
import socketserver
import urllib.parse
import urllib.request
import json
import os
import sys
import subprocess

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "app", "assets")
UA = ("Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) "
      "Chrome/120.0.0.0 Mobile Safari/537.36")
REF = {
    "img1mw.xyz": "https://manhwaweb.com/",
    "img2mw.xyz": "https://manhwaweb.com/",
    "uploads.manhwaweb.com": "https://manhwaweb.com/",
    "imagizer.imageshack.com": "https://manhwaweb.com/",
    "cdn.readdetectiveconan.com": "https://mangapill.com/",
    "uploads.mangadex.org": "https://mangadex.org/",
    "mangadex.network": "https://mangadex.org/",
    "s4.anilist.co": "https://anilist.co/",
    "img.anili.st": "https://anilist.co/",
}


def ua_for(url):
    host = urllib.parse.urlparse(url).hostname or ""
    if host.endswith("mangadex.org"):
        return "KawaiiManga/1.0 (Android; +https://kawaiimanga.app)"
    return UA


def referer_for(url):
    host = urllib.parse.urlparse(url).hostname or ""
    for k, v in REF.items():
        if host == k or host.endswith("." + k):
            return v
    return None


def ascii_url(url):
    return urllib.parse.quote(url, safe=":/%?&=#[]@!$'()*+,;")


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "*")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        if not self.path.startswith("/proxy"):
            self.send_error(404)
            return
        n = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(n).decode("utf-8")
        q = urllib.parse.parse_qs(raw)
        url = q.get("u", [""])[0]
        method = q.get("m", ["GET"])[0]
        headers = json.loads(q.get("h", ["{}"])[0] or "{}")
        body = q.get("b", [""])[0]
        out = self.proxy(url, method, headers, body)
        data = json.dumps(out).encode()
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/img?"):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            url = q.get("u", [""])[0]
            try:
                req = urllib.request.Request(ascii_url(url))
                req.add_header("User-Agent", ua_for(url))
                ref = referer_for(url)
                if ref:
                    req.add_header("Referer", ref)
                with urllib.request.urlopen(req, timeout=30) as r:
                    raw = r.read()
                    ctype = r.headers.get("Content-Type", "image/jpeg")
                self.send_response(200)
                self._cors()
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
            except Exception as e:
                self.send_error(502, str(e))
            return
        if self.path.startswith("/proxy"):
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            url = q.get("u", [""])[0]
            out = self.proxy(url, "GET", {}, "")
            data = json.dumps(out).encode()
            self.send_response(200)
            self._cors()
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        super().do_GET()

    def proxy(self, url, method, headers, body):
        if not url:
            return {"status": 0, "error": "sin url", "body": ""}
        try:
            req = urllib.request.Request(ascii_url(url), method=method or "GET")
            hdrs = {k.lower(): v for k, v in (headers or {}).items()}
            req.add_header("User-Agent", hdrs.get("user-agent", ua_for(url)))
            req.add_header("Accept", "*/*")
            ref = referer_for(url)
            if ref:
                req.add_header("Referer", ref)
            for k, v in (headers or {}).items():
                if k.lower() != "user-agent":
                    req.add_header(k, v)
            data = body.encode() if body else None
            with urllib.request.urlopen(req, data=data, timeout=30) as r:
                raw = r.read()
                ctype = r.headers.get("Content-Type", "")
                if ctype.startswith("image/") or ctype.startswith("application/octet"):
                    import base64
                    return {"status": r.status, "b64": base64.b64encode(raw).decode(), "ctype": ctype}
                try:
                    txt = raw.decode("utf-8")
                except Exception:
                    txt = raw.decode("latin-1")
                return {"status": r.status, "body": txt, "url": r.geturl()}
        except urllib.error.HTTPError as e:
            try:
                txt = e.read().decode("utf-8", "replace")
            except Exception:
                txt = ""
            return {"status": e.code, "body": txt, "error": str(e)}
        except Exception as e:
            return {"status": 0, "body": "", "error": str(e)}


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8898
    tls = len(sys.argv) > 2 and sys.argv[2] == "tls"
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.ThreadingTCPServer(("127.0.0.1", port), H) as httpd:
        if tls:
            import ssl
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            cert = "/home/ubuntu/manga_app/test/cert.pem"
            key = "/home/ubuntu/manga_app/test/key.pem"
            if not (os.path.isfile(cert) and os.path.isfile(key)):
                cert = "/tmp/kawaiimanga-test-cert.pem"
                key = "/tmp/kawaiimanga-test-key.pem"
                if not (os.path.isfile(cert) and os.path.isfile(key)):
                    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
                                    "-keyout", key, "-out", cert, "-days", "3650",
                                    "-subj", "/CN=localhost"], check=True,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            ctx.load_cert_chain(cert, key)
            httpd.socket = ctx.wrap_socket(httpd.socket, server_side=True)
        print("serving", port, "tls" if tls else "http", flush=True)
        httpd.serve_forever()
