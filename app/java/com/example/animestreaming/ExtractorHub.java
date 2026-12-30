package com.example.animestreaming;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import androidx.media3.common.PlaybackException;
import androidx.media3.extractor.metadata.icy.IcyHeaders;
import com.google.common.net.HttpHeaders;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.UnsupportedEncodingException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.FutureTask;
import java.util.concurrent.ThreadFactory;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONObject;
import org.jsoup.parser.Parser;

/* JADX INFO: loaded from: classes3.dex */
public final class ExtractorHub {
    private static final int MAX_CACHE = 200;
    private static final long PERSIST_TTL_MS = 300000;
    private static final long TTL_MS = 60000;
    public static final String UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
    private static final String URL_CHARS = "[^\\\"'<>\\s\\]\\)\\]]+";
    private static volatile SharedPreferences prefs;
    private static final Pattern M3U8 = Pattern.compile("https?://[^\\\"'<>\\s\\]\\)\\]]+\\.m3u8(?:\\?[^\\\"'<>\\s\\]\\)\\]]+)?", 2);
    private static final Pattern MP4 = Pattern.compile("https?://[^\\\"'<>\\s\\]\\)\\]]+\\.(?:mp4|webm|m4v|mov)(?:[?#][^\\\"'<>\\s\\]\\)\\]]+)?", 2);
    private static final Pattern MPD = Pattern.compile("https?://[^\\\"'<>\\s\\]\\)\\]]+\\.mpd(?:\\?[^\\\"'<>\\s\\]\\)\\]]+)?", 2);
    private static final Pattern HLS_PATH = Pattern.compile("https?://[^\\\"'<>\\s\\]\\)\\]]+(?:/hls_playlist/|/stream/|/hls/)[^\\\"'<>\\s]+", 2);
    private static final Pattern ASSIGNMENT = Pattern.compile("(?:file|src|source|url|video|videoUrl|video_url|stream|streamUrl|wurl|vsrc1|hls|hls4|hls3|hls2|dash|contentUrl)\\s*[:=]\\s*['\\\"]([^'\\\"]+)", 2);
    private static final Pattern DATA_ATTR = Pattern.compile("(?:data-video-url|data-video|data-src|data-file|data-url|data-embed)\\s*=\\s*['\\\"]([^'\\\"]+)", 2);
    private static final String[] STREAMWISH = {"streamwish", "dingtezuni", "hgcloud", "swhoi", "dintezuvio", "mivalyo", "movearnpre", "dhcplay", "dhtpre", "hglink", "playerwish", "swdyu", "sfastwish", "flaswish", "fviplions", "hlswish", "obeywish", "jodwish", "strwish", "cdnwish", "wishonly", "iplayerhls", "lulu", "minochinos", "hailindihg", "gradehgplus", "filelions", "wishfast", "embedwish", "vidhide", "luluvdo", "vidhidepro", "cybervynx", "ghbrisk", "morencius"};
    private static final String[] DOOD = {"d-s", "vide0", "do7go", "dsvplay", "vidply", "doodstream", "playmogo"};
    private static final ConcurrentHashMap<String, Entry> CACHE = new ConcurrentHashMap<>();
    private static final ConcurrentHashMap<String, FutureTask<Resolved>> IN_FLIGHT = new ConcurrentHashMap<>();
    private static final ExecutorService PREFETCH = Executors.newFixedThreadPool(6, new ThreadFactory() { // from class: com.example.animestreaming.ExtractorHub$$ExternalSyntheticLambda3
        @Override // java.util.concurrent.ThreadFactory
        public final Thread newThread(Runnable runnable) {
            return ExtractorHub.lambda$static$0(runnable);
        }
    });

    static /* synthetic */ Thread lambda$static$0(Runnable r) {
        Thread t = new Thread(r, "extractor-prefetch");
        t.setDaemon(true);
        return t;
    }

    private ExtractorHub() {
    }

    public static void initialize(Context ctx) {
        if (ctx != null && prefs == null) {
            synchronized (ExtractorHub.class) {
                if (prefs == null) {
                    prefs = ctx.getApplicationContext().getSharedPreferences("kawaii_resolved_v2", 0);
                }
            }
        }
    }

    public static void clearCache() {
        CACHE.clear();
        SharedPreferences p = prefs;
        if (p != null) {
            p.edit().clear().apply();
        }
    }

    public static final class Resolved {
        public final Map<String, String> headers;
        public final boolean hls;
        public final boolean needsWebView;
        public final String url;

        Resolved(String url, Map<String, String> headers, boolean hls, boolean needsWebView) {
            this.url = url;
            this.headers = headers;
            this.hls = hls;
            this.needsWebView = needsWebView;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    static final class Entry {
        final long created;
        final Resolved value;

        Entry(Resolved v, long c) {
            this.value = v;
            this.created = c;
        }
    }

    public static Resolved resolveDetailed(String input, final String referer) throws Exception {
        if (input == null || input.trim().isEmpty()) {
            throw new Exception("Servidor sin enlace");
        }
        final String key = clean(input);
        Entry hit = CACHE.get(key);
        if (hit != null && System.currentTimeMillis() - hit.created < 60000) {
            return hit.value;
        }
        Resolved persisted = readPersisted(key);
        if (persisted != null) {
            CACHE.put(key, new Entry(persisted, System.currentTimeMillis()));
            return persisted;
        }
        FutureTask<Resolved> task = new FutureTask<>(new Callable() { // from class: com.example.animestreaming.ExtractorHub$$ExternalSyntheticLambda2
            @Override // java.util.concurrent.Callable
            public final Object call() throws Exception {
                return ExtractorHub.resolveUncached(key, referer);
            }
        });
        FutureTask<Resolved> running = IN_FLIGHT.putIfAbsent(key, task);
        if (running == null) {
            running = task;
            task.run();
        }
        try {
            Resolved r = running.get();
            if (r != null && !r.needsWebView && r.url != null && isPlayable(r.url)) {
                CACHE.put(key, new Entry(r, System.currentTimeMillis()));
                writePersisted(key, r);
                trim();
            }
            return r;
        } finally {
            IN_FLIGHT.remove(key, running);
        }
    }

    public static String resolve(String input) throws Exception {
        Resolved r = resolveDetailed(input, null);
        if (r == null || r.needsWebView || !isPlayable(r.url)) {
            throw new Exception("El extractor no encontró un stream reproducible");
        }
        return r.url;
    }

    public static void prefetchAll(List<TioAnimeService.ServerOption> servers) {
        if (servers == null) {
            return;
        }
        for (final TioAnimeService.ServerOption s : servers) {
            if (s != null && s.url != null && !s.url.trim().isEmpty()) {
                final String referer = HostRules.origin(s.url);
                PREFETCH.execute(new Runnable() { // from class: com.example.animestreaming.ExtractorHub$$ExternalSyntheticLambda1
                    @Override // java.lang.Runnable
                    public final void run() {
                        try {
                            ExtractorHub.resolveDetailed(s.url, referer);
                        } catch (Exception ignored) {
                        }
                    }
                });
            }
        }
    }

    private static void trim() {
        if (CACHE.size() <= 200) {
            return;
        }
        final long cutoff = System.currentTimeMillis() - 60000;
        CACHE.entrySet().removeIf(new Predicate() { // from class: com.example.animestreaming.ExtractorHub$$ExternalSyntheticLambda0
            @Override // java.util.function.Predicate
            public final boolean test(Object obj) {
                return ExtractorHub.lambda$trim$3(cutoff, (Map.Entry) obj);
            }
        });
        while (CACHE.size() > 200) {
            String k = CACHE.keys().hasMoreElements() ? CACHE.keys().nextElement() : null;
            if (k != null) {
                CACHE.remove(k);
            } else {
                return;
            }
        }
    }

    static /* synthetic */ boolean lambda$trim$3(long cutoff, Map.Entry e) {
        return ((Entry) e.getValue()).created < cutoff;
    }

    private static Resolved make(String url, String referer, boolean hls) {
        return new Resolved(clean(url), HostRules.media(url, referer), hls, false);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static Resolved resolveUncached(String url, String referer) throws Exception {
        String found;
        if (isDirect(url)) {
            return make(url, referer, isHlsUrl(url));
        }
        String host = host(url);
        String page = fetch(url, referer);
        String open = unpackAll(page);
        if (contains(STREAMWISH, host)) {
            found = streamwish(url, open);
        } else if (host.contains("filemoon") || host.contains("fembed")) {
            found = filemoon(url);
        } else if (host.contains("voe")) {
            found = voe(open);
        } else if (contains(DOOD, host)) {
            found = dood(url, open);
        } else if (host.contains("mixdrop")) {
            found = mixdrop(url, open);
        } else if (host.contains("mp4upload")) {
            found = mp4upload(url);
        } else if (host.contains("uqload")) {
            found = uqload(open, url);
        } else if (host.contains("streamtape")) {
            found = streamtape(url, open);
        } else if ("ok.ru".equals(host)) {
            found = okru(url);
        } else {
            found = host.contains("zilla-networks") ? zilla(url) : generic(open, url);
        }
        if (found != null && isPlayable(found) && verify(found, referer)) {
            return make(found, url, isHlsUrl(found));
        }
        if (found != null && isPlayable(found)) {
            return make(found, url, isHlsUrl(found));
        }
        String nested = firstIframe(page, url);
        if (nested != null) {
            String nestedHost = host(nested);
            String nestedHtml = unpackAll(fetch(nested, url));
            String r2 = contains(STREAMWISH, nestedHost) ? streamwish(nested, nestedHtml) : generic(nestedHtml, nested);
            if (r2 != null && isPlayable(r2) && verify(r2, nested)) {
                return make(r2, nested, isHlsUrl(r2));
            }
        }
        return new Resolved(url, HostRules.media(url, referer), false, true);
    }

    private static String streamwish(String url, String html) {
        String r = firstPlayable(html);
        if (r != null) {
            return r;
        }
        Matcher m = Pattern.compile("(?:hls4|hls3|hls2|file)\\s*[:=]\\s*['\\\"]([^'\\\"]+)", 2).matcher(html);
        while (m.find()) {
            String v = ensureProtocol(decodeValue(m.group(1), url));
            if (isPlayable(v)) {
                return v;
            }
        }
        return null;
    }

    private static String filemoon(String url) {
        try {
            URL page = new URL(url);
            String[] seg = page.getPath().replaceAll("/$", "").split("/");
            String code = seg[seg.length - 1];
            if (code.isEmpty()) {
                return null;
            }
            String api = page.getProtocol() + "://" + page.getAuthority() + "/api/videos/" + code;
            JSONObject root = new JSONObject(fetch(api, url));
            JSONObject playback = root.optJSONObject("playback");
            if (playback == null) {
                return null;
            }
            JSONArray parts = playback.optJSONArray("key_parts");
            String iv = playback.optString("iv", "");
            String payload = playback.optString("payload", "");
            if (parts == null || iv.isEmpty()) {
                return null;
            }
            if (payload.isEmpty()) {
                return null;
            }
            ByteArrayOutputStream key = new ByteArrayOutputStream();
            for (int i = 0; i < parts.length(); i++) {
                key.write(b64(parts.getString(i)));
            }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            try {
                c.init(2, new SecretKeySpec(key.toByteArray(), "AES"), new GCMParameterSpec(128, b64(iv)));
                JSONArray sources = new JSONObject(new String(c.doFinal(b64(payload)), StandardCharsets.UTF_8)).optJSONArray("sources");
                if (sources == null) {
                    return null;
                }
                for (int i2 = 0; i2 < sources.length(); i2++) {
                    String u = sources.optJSONObject(i2).optString("url", "");
                    if (isPlayable(u)) {
                        return u;
                    }
                }
                return null;
            } catch (Exception e) {
                return null;
            }
        } catch (Exception e2) {
            return null;
        }
    }

    private static String voe(String html) {
        Matcher scripts = Pattern.compile("<script[^>]+type=['\\\"]application/json['\\\"][^>]*>([\\s\\S]*?)</script>", 2).matcher(html);
        while (scripts.find()) {
            Matcher values = Pattern.compile("['\\\"]([^'\\\"]{32,})['\\\"]").matcher(scripts.group(1));
            while (values.find()) {
                try {
                    String v = rot13(values.group(1));
                    String[] strArr = {"@$", "^^", "~@", "%?", "*~", "!!", "#&"};
                    for (int i = 0; i < 7; i++) {
                        String mk = strArr[i];
                        v = v.replace(mk, "");
                    }
                    byte[] first = Base64.decode(v, 0);
                    byte[] shifted = new byte[first.length];
                    for (int i2 = 0; i2 < first.length; i2++) {
                        shifted[i2] = (byte) (first[i2] - 3);
                    }
                    String rev = new StringBuilder(new String(shifted, StandardCharsets.UTF_8)).reverse().toString();
                    String src = new JSONObject(new String(Base64.decode(rev, 0), StandardCharsets.UTF_8)).optString("source", "");
                    if (isPlayable(src)) {
                        return src;
                    }
                } catch (Exception e) {
                }
            }
        }
        return firstPlayable(html);
    }

    private static String dood(String url, String html) {
        String direct = firstPlayable(html);
        if (direct != null) {
            return direct;
        }
        Matcher pass = Pattern.compile("pass_md5\\s*=\\s*['\\\"]([^'\\\"]+)", 2).matcher(html);
        String id = id(url, "/d/", "/e/", "/embed-", "/dl/");
        if (!pass.find() || id == null) {
            return null;
        }
        String host = host(url);
        Matcher prefix = Pattern.compile("['\\\"]([^'\\\"]{10,})['\\\"]\\s*\\+\\s*(?:parseInt|Math\\.random)", 2).matcher(html);
        if (prefix.find()) {
            return "https://" + host + ensureSlash(prefix.group(1)) + token(10) + "?token=" + pass.group(1);
        }
        return null;
    }

    private static String mixdrop(String url, String html) {
        Matcher m = Pattern.compile("(?:var\\s+)?(?:wurl|vsrc1)\\s*=\\s*['\\\"]([^'\\\"]+)", 2).matcher(html);
        return m.find() ? ensureProtocol(decodeValue(m.group(1), url)) : firstPlayable(html);
    }

    private static String mp4upload(String url) {
        String id = url.replaceAll(".*/", "").replaceAll("[?#].*", "");
        String embed = url.contains("embed-") ? url : "https://www.mp4upload.com/embed-" + id + ".html";
        try {
            String html = fetch(embed, embed);
            Matcher m = Pattern.compile("\\bsrc\\s*:\\s*[\\\"'](https?://[^\\\"'\\s]+\\.mp4[^\\\"'\\s]*)", 2).matcher(html);
            while (m.find()) {
                String c = safe(m.group(1), embed);
                if (c != null) {
                    return c;
                }
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String uqload(String html, String url) {
        Matcher m = Pattern.compile("[\\\"'](https?://[^\\\"']+\\.(?:m3u8|mp4)[^\\\"']*)[\\\"']", 2).matcher(html);
        while (m.find()) {
            String c = safe(m.group(1), url);
            if (c != null) {
                return c;
            }
        }
        return null;
    }

    private static String streamtape(String url, String html) {
        String id = id(url, "/v/", "/e/", "/f/");
        if (id != null) {
            try {
                String r = firstPlayable(fetch("https://streamtape.com/get_video?id=" + id + "&stream=1", url));
                if (r != null) {
                    return r;
                }
            } catch (Exception e) {
            }
            Matcher m = Pattern.compile("(?:robotlink|innerHTML)[^=]*=\\s*['\\\"]([^'\\\"]+)", 2).matcher(html);
            if (m.find()) {
                return ensureProtocol(decodeValue(m.group(1), url));
            }
        }
        return firstPlayable(html);
    }

    private static String okru(String pageUrl) {
        try {
            String html = Parser.unescapeEntities(fetch(pageUrl, pageUrl), false).replace("\\u0026", "&").replace("\\/", "/");
            Matcher m = Pattern.compile("https?://[^\\\"'<>\\s]+?\\.m3u8[^\\\"'<>\\s]*", 2).matcher(html);
            while (m.find()) {
                String c = clean(m.group());
                String h = host(c);
                if (h.endsWith("vkuser.net") || h.endsWith("okcdn.ru")) {
                    return c;
                }
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String zilla(String url) {
        Matcher m = Pattern.compile("player\\.zilla-networks\\.com/play/([a-f0-9]{32})", 2).matcher(url);
        return m.find() ? "https://player.zilla-networks.com/m3u8/" + m.group(1) : url;
    }

    private static String generic(String html, String url) {
        String r;
        String r2 = firstPlayable(html);
        if (r2 != null) {
            return r2;
        }
        Matcher jw = Pattern.compile("(?:jwplayer|videojs|vidstack|sources)[\\s\\S]{0,2500}?\\b(?:setup|src|source|file)\\s*[:=(]", 2).matcher(html);
        if (!jw.find() || (r = firstPlayable(html.substring(Math.max(0, jw.start() - 200), Math.min(html.length(), jw.end() + 3000)))) == null) {
            return null;
        }
        return r;
    }

    public static String firstPlayable(String html) {
        if (html == null) {
            return null;
        }
        String open = normalize(html);
        String[] attempts = {open, decodeRepeated(open), decodeB64(open)};
        for (String text : attempts) {
            if (text != null) {
                Matcher m = M3U8.matcher(text);
                if (m.find()) {
                    return clean(m.group());
                }
                Matcher m2 = MP4.matcher(text);
                if (m2.find()) {
                    return clean(m2.group());
                }
                Matcher m3 = MPD.matcher(text);
                if (m3.find()) {
                    return clean(m3.group());
                }
                Matcher m4 = HLS_PATH.matcher(text);
                if (m4.find()) {
                    return clean(m4.group());
                }
                Matcher m5 = ASSIGNMENT.matcher(text);
                while (m5.find()) {
                    String c = clean(decodeValue(m5.group(1), null));
                    if (isPlayable(c)) {
                        return c;
                    }
                }
                Matcher m6 = DATA_ATTR.matcher(text);
                while (m6.find()) {
                    String c2 = clean(decodeValue(m6.group(1), null));
                    if (isPlayable(c2)) {
                        return c2;
                    }
                }
                Matcher m7 = Pattern.compile("<(?:source|video|iframe)[^>]+(?:src|data-src)=['\\\"]([^'\\\"]+)", 2).matcher(text);
                while (m7.find()) {
                    String c3 = clean(decodeValue(m7.group(1), null));
                    if (isPlayable(c3)) {
                        return c3;
                    }
                }
            }
        }
        return null;
    }

    private static String firstIframe(String html, String base) {
        String u;
        Matcher m = Pattern.compile("<iframe[^>]+src=['\\\"]([^'\\\"]+)", 2).matcher(html);
        if (!m.find() || (u = absolute(m.group(1), base)) == null || !u.startsWith("http")) {
            return null;
        }
        String h = host(u);
        if (h.isEmpty() || h.contains("google") || h.contains("doubleclick")) {
            return null;
        }
        return u;
    }

    public static boolean verify(String url, String referer) {
        HttpURLConnection c = null;
        boolean z = false;
        try {
            HttpURLConnection c2 = (HttpURLConnection) new URL(url).openConnection();
            c2.setInstanceFollowRedirects(true);
            c2.setConnectTimeout(PlaybackException.ERROR_CODE_DRM_UNSPECIFIED);
            c2.setReadTimeout(8000);
            c2.setRequestProperty(HttpHeaders.RANGE, "bytes=0-32767");
            c2.setRequestProperty(HttpHeaders.ACCEPT_ENCODING, "identity");
            for (Map.Entry<String, String> e : HostRules.media(url, referer).entrySet()) {
                c2.setRequestProperty(e.getKey(), e.getValue());
            }
            int code = c2.getResponseCode();
            if (code != 200 && code != 206) {
                if (c2 != null) {
                    c2.disconnect();
                }
                return false;
            }
            String type = c2.getContentType() == null ? "" : c2.getContentType().toLowerCase(Locale.ROOT);
            if (type.startsWith("image/") || type.contains("html")) {
                if (c2 != null) {
                    c2.disconnect();
                }
                return false;
            }
            byte[] head = new byte[1024];
            InputStream in = c2.getInputStream();
            try {
                int n = in.read(head);
                if (in != null) {
                    in.close();
                }
                if (n <= 0) {
                    if (c2 != null) {
                        c2.disconnect();
                    }
                    return false;
                }
                String sample = new String(head, 0, n, StandardCharsets.UTF_8);
                String low = url.toLowerCase(Locale.ROOT);
                if (low.contains(".m3u8") || type.contains("mpegurl")) {
                    if (sample.contains("#EXTM3U") && (sample.contains("#EXTINF") || sample.contains("#EXT-X-STREAM-INF"))) {
                        z = true;
                    }
                    if (c2 != null) {
                        c2.disconnect();
                    }
                    return z;
                }
                if (!low.contains(".mpd")) {
                    if (c2 != null) {
                        c2.disconnect();
                    }
                    return true;
                }
                z = sample.contains("<MPD") || sample.contains("<mpd");
                if (c2 != null) {
                    c2.disconnect();
                }
                return z;
            } catch (Throwable th) {
                if (in != null) {
                    try {
                        in.close();
                    } catch (Throwable th2) {
                        th.addSuppressed(th2);
                    }
                }
                throw th;
            }
        } catch (Exception e2) {
            if (0 != 0) {
                c.disconnect();
            }
            return false;
        } catch (Throwable th3) {
            if (0 != 0) {
                c.disconnect();
            }
            throw th3;
        }
    }

    private static String fetch(String url, String referer) throws Exception {
        Net.Text t = Net.get(url, referer);
        if (t.body == null || t.body.isEmpty()) {
            throw new Exception("Respuesta vacía de " + host(url));
        }
        return t.body;
    }

    private static String normalize(String s) {
        return s.replace("\\\\/", "/").replace("\\u0026", "&").replace("\\u003d", "=").replace("&amp;", "&").replace("\\u002F", "/").replace("\\u002f", "/");
    }

    private static String decodeRepeated(String s) {
        String str = s;
        for (int i = 0; i < 2; i++) {
            try {
                String strDecode = URLDecoder.decode(str.replace("+", "%2B"), "UTF-8");
                if (strDecode.equals(str)) {
                    break;
                }
                str = strDecode;
            } catch (Exception e) {
            }
        }
        return normalize(str);
    }

    private static String decodeB64(String s) {
        Matcher m = Pattern.compile("(?:base64,|encoded|source|file|url)\\s*[:=]?\\s*['\\\"]?([A-Za-z0-9+/=_-]{32,})", 2).matcher(s);
        String out = s;
        while (m.find()) {
            try {
                String d = new String(Base64.decode(m.group(1), 0), StandardCharsets.UTF_8);
                if (d.startsWith("http")) {
                    out = out + "\n" + d;
                }
            } catch (Exception e) {
            }
        }
        return out;
    }

    private static String decodeValue(String v0, String base) {
        String v = normalize(v0);
        try {
            v = URLDecoder.decode(v.replace("+", "%2B"), "UTF-8");
        } catch (Exception e) {
        }
        if (v.startsWith("//")) {
            return "https:" + v;
        }
        if (v.startsWith("/") && base != null) {
            try {
                URL b = new URL(base);
                return b.getProtocol() + "://" + b.getHost() + v;
            } catch (Exception e2) {
            }
        }
        return v;
    }

    private static String absolute(String v, String base) {
        if (v == null) {
            return null;
        }
        String d = decodeValue(v, base);
        if (d.startsWith("http")) {
            return d;
        }
        try {
            return new URL(new URL(base), d).toString();
        } catch (Exception e) {
            return d;
        }
    }

    private static String safe(String raw, String base) {
        try {
            String c = absolute(raw, base);
            URL u = new URL(c);
            if ("https".equalsIgnoreCase(u.getProtocol()) && u.getUserInfo() == null && isPlayable(c)) {
                return clean(c);
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static String unpackAll(String html) {
        if (html == null) {
            return null;
        }
        String out = html;
        Matcher m = Pattern.compile("eval\\(function\\(p,a,c,k,e,d\\)\\{.*?\\}\\((['\\\"])(.*?)\\1,(\\d+),(\\d+),(['\\\"])(.*?)\\5\\.split\\(['\\\"]\\|['\\\"]\\),", 34).matcher(html);
        while (m.find()) {
            try {
                out = out.replace(m.group(), unpack(m.group(2), Integer.parseInt(m.group(3)), Integer.parseInt(m.group(4)), m.group(6)));
            } catch (Exception e) {
            }
        }
        return out;
    }

    private static String unpack(String payload, int radix, int count, String keys) {
        String[] words = keys.split("\\|", -1);
        Matcher m = Pattern.compile("\\b\\w+\\b").matcher(payload);
        StringBuffer b = new StringBuffer();
        while (m.find()) {
            Integer n = base(m.group(), radix);
            m.appendReplacement(b, Matcher.quoteReplacement((n == null || n.intValue() >= words.length) ? m.group() : words[n.intValue()]));
        }
        m.appendTail(b);
        return b.toString();
    }

    private static Integer base(String s, int base) {
        long v = 0;
        try {
            for (char c : s.toCharArray()) {
                int d = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".indexOf(c);
                if (d < 0 || d >= base) {
                    return null;
                }
                v = (((long) base) * v) + ((long) d);
            }
            if (v <= 2147483647L) {
                return Integer.valueOf((int) v);
            }
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    private static byte[] b64(String v) {
        String s = v.replace('-', '+').replace('_', '/');
        while (s.length() % 4 != 0) {
            s = s + "=";
        }
        return Base64.decode(s, 0);
    }

    private static String rot13(String in) {
        StringBuilder o = new StringBuilder(in.length());
        for (char c : in.toCharArray()) {
            if (c >= 'a' && c <= 'z') {
                c = (char) ((((c - 'a') + 13) % 26) + 97);
            } else if (c >= 'A' && c <= 'Z') {
                c = (char) ((((c - 'A') + 13) % 26) + 65);
            }
            o.append(c);
        }
        return o.toString();
    }

    private static String host(String u) {
        try {
            String h = Uri.parse(u).getHost();
            return h == null ? "" : h.toLowerCase(Locale.ROOT).replaceFirst("^www\\.", "");
        } catch (Exception e) {
            return "";
        }
    }

    private static boolean contains(String[] a, String h) {
        for (String x : a) {
            if (h.contains(x)) {
                return true;
            }
        }
        return false;
    }

    private static String id(String u, String... prefixes) {
        for (String str : prefixes) {
            Matcher m = Pattern.compile(Pattern.quote(str) + "([A-Za-z0-9_-]{5,})").matcher(u);
            if (m.find()) {
                return m.group(1);
            }
        }
        String[] p = u.replaceAll("/$", "").split("/");
        if (p.length == 0) {
            return null;
        }
        return p[p.length - 1].replaceAll("[?#].*", "");
    }

    private static String ensureProtocol(String u) {
        return (u == null || !u.startsWith("//")) ? u : "https:" + u;
    }

    private static String ensureSlash(String u) {
        return u.startsWith("/") ? u : "/" + u;
    }

    private static String clean(String u) {
        if (u == null) {
            return null;
        }
        return ensureProtocol(decodeRepeated(u.trim()).replaceAll("[\\\"'<>),;]+$", ""));
    }

    private static String token(int n) {
        StringBuilder b = new StringBuilder();
        Random r = new Random();
        for (int i = 0; i < n; i++) {
            b.append("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".charAt(r.nextInt("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".length())));
        }
        return b.toString();
    }

    public static boolean isPlayable(String u) {
        return (u == null || isEmbedPage(u) || !u.matches("(?i).*https?://.+(?:\\.m3u8|\\.mp4|\\.webm|\\.m4v|\\.mov|\\.mpd|/(?:m3u8|hls_playlist|hls|stream)/).*")) ? false : true;
    }

    private static boolean isDirect(String u) {
        return (u == null || isEmbedPage(u) || (!u.matches("(?i)^https?://.+\\.(m3u8|mp4|webm|m4v|mov|mpd)(?:[?#].*)?$") && !u.matches("(?i)^https?://.+/(?:m3u8|hls_playlist|hls|stream)/[^?#]+(?:[?#].*)?$"))) ? false : true;
    }

    private static boolean isEmbedPage(String u) {
        if (u == null) {
            return false;
        }
        try {
            return host(u).contains("bysesukior") && new URL(u).getPath().toLowerCase(Locale.ROOT).matches(".*/e/.*\\.mp4");
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean isHlsUrl(String u) {
        return u != null && (u.toLowerCase(Locale.ROOT).contains(".m3u8") || u.matches("(?i).*/(?:m3u8|hls_playlist|hls)/.*") || u.matches("(?i).*[?&](?:type|format)=m3u8(?:&.*)?"));
    }

    private static String cacheKey(String k) {
        return "u_" + Base64.encodeToString(k.getBytes(StandardCharsets.UTF_8), 10);
    }

    private static Resolved readPersisted(String key) {
        String raw;
        Resolved resolved;
        SharedPreferences p = prefs;
        Resolved resolved2 = null;
        if (p == null || (raw = p.getString(cacheKey(key), null)) == null) {
            return null;
        }
        try {
            String[] lines = raw.split("\n", 4);
            if (lines.length < 3) {
                return null;
            }
            long created = Long.parseLong(lines[0]);
            if (System.currentTimeMillis() - created >= 300000) {
                p.edit().remove(cacheKey(key)).apply();
                return null;
            }
            String url = clean(lines[1]);
            if (!isPlayable(url)) {
                return null;
            }
            Map<String, String> h = new LinkedHashMap<>();
            int i = 2;
            if (lines[2].isEmpty()) {
                resolved = null;
            } else {
                String[] strArrSplit = lines[2].split("\u0001");
                int length = strArrSplit.length;
                int i2 = 0;
                while (i2 < length) {
                    String pair = strArrSplit[i2];
                    int i3 = pair.indexOf(i);
                    if (i3 > 0) {
                        resolved = resolved2;
                        try {
                            h.put(pair.substring(0, i3), pair.substring(i3 + 1));
                        } catch (Exception e) {
                            return resolved;
                        }
                    } else {
                        resolved = resolved2;
                    }
                    i2++;
                    resolved2 = resolved;
                    i = 2;
                }
                resolved = resolved2;
            }
            return new Resolved(url, h, lines.length > 3 && IcyHeaders.REQUEST_HEADER_ENABLE_METADATA_VALUE.equals(lines[3]), false);
        } catch (Exception e2) {
            return null;
        }
    }

    private static void writePersisted(String key, Resolved r) {
        SharedPreferences p = prefs;
        if (p == null || r == null) {
            return;
        }
        StringBuilder h = new StringBuilder();
        for (Map.Entry<String, String> e : r.headers.entrySet()) {
            if (!e.getKey().equalsIgnoreCase("cookie")) {
                if (h.length() > 0) {
                    h.append((char) 1);
                }
                h.append(e.getKey()).append((char) 2).append(e.getValue());
            }
        }
        p.edit().putString(cacheKey(key), System.currentTimeMillis() + "\n" + r.url + "\n" + ((Object) h) + "\n" + (r.hls ? IcyHeaders.REQUEST_HEADER_ENABLE_METADATA_VALUE : "0")).apply();
    }
}
