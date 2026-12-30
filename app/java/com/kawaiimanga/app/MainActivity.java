package com.kawaiimanga.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.util.LruCache;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.core.app.NotificationCompat;
import androidx.core.content.FileProvider;
import androidx.media3.common.MimeTypes;
import com.google.common.net.HttpHeaders;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilenameFilter;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/* JADX INFO: loaded from: classes4.dex */
public class MainActivity extends Activity {
    private static final String APP_UA = "KawaiiManga/1.0 (Android; +https://kawaiimanga.app)";
    private static final int MAX_BINARY_RESPONSE_BYTES = 1048576;
    private static final String NHENTAI_KEY = "adult-provider.nhentai.api-key";
    private static final String SECURE_PREFS = "secure_credentials_v1";
    private static final String KEY_ALIAS = "kawaiimanga_credentials_v1";
    private static final long MAX_IMAGE_CACHE_BYTES = 41943040;
    private static final String UA = "Mozilla/5.0 (Linux; Android 13; SM-A536B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
    private AnimeBridge animeBridge;
    private volatile boolean animeWebProtectionEnabled;
    private File imageCacheDir;
    private WebView web;
    private static final int MAX_CACHED_IMAGE_BYTES = 12582912;
    private static final LruCache<String, byte[]> IMAGE_MEMORY = new LruCache<String, byte[]>(MAX_CACHED_IMAGE_BYTES) { // from class: com.kawaiimanga.app.MainActivity.1
        /* JADX INFO: Access modifiers changed from: protected */
        @Override // android.util.LruCache
        public int sizeOf(String key, byte[] value) {
            return value.length;
        }
    };
    private static final Map<String, String> REFERERS = new HashMap();
    private final ExecutorService pool = Executors.newFixedThreadPool(4);
    private final Object imageDiskLock = new Object();
    private OfflineVault offlineVault;
    private final Map<String, AtomicBoolean> offlineJobs = new ConcurrentHashMap<>();
    private static final String UPDATE_OWNER = "makescriptonlinne";
    private static final String UPDATE_REPO = "KawaiiManga";

    static {
        REFERERS.put("img1mw.xyz", "https://manhwaweb.com/");
        REFERERS.put("img2mw.xyz", "https://manhwaweb.com/");
        REFERERS.put("uploads.manhwaweb.com", "https://manhwaweb.com/");
        REFERERS.put("imagizer.imageshack.com", "https://manhwaweb.com/");
        REFERERS.put("cdn.readdetectiveconan.com", "https://mangapill.com/");
        REFERERS.put("uploads.mangadex.org", "https://mangadex.org/");
        REFERERS.put("s4.anilist.co", "https://anilist.co/");
        REFERERS.put("img.anili.st", "https://anilist.co/");
        REFERERS.put("gold-usergeneratedcontent.net", "https://hitomi.la/");
        REFERERS.put("leermanhwas.com", "https://leermanhwas.com/");
        REFERERS.put("nhentai.net", "https://nhentai.net/");
        REFERERS.put("e-hentai.org", "https://e-hentai.org/");
        REFERERS.put("exhentai.org", "https://exhentai.org/");
        REFERERS.put("ehgt.org", "https://e-hentai.org/");
        REFERERS.put("hentaiera.com", "https://hentaiera.com/");
        REFERERS.put("imhentai.to", "https://imhentai.to/");
        REFERERS.put("hentai2read.com", "https://hentai2read.com/");
        REFERERS.put("hentainexus.com", "https://hentainexus.com/");
    }

    @Override // android.app.Activity
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        this.imageCacheDir = new File(getCacheDir(), "provider_images");
        if (!this.imageCacheDir.exists()) {
            this.imageCacheDir.mkdirs();
        }
        try { this.offlineVault = new OfflineVault(this); } catch (Exception ignored) { this.offlineVault = null; }
        Window w = getWindow();
        w.addFlags(Integer.MIN_VALUE);
        w.setStatusBarColor(Color.parseColor("#0a0912"));
        w.setNavigationBarColor(Color.parseColor("#0d0b15"));
        if (Build.VERSION.SDK_INT >= 26) {
            View decor = w.getDecorView();
            decor.setSystemUiVisibility(0);
        }
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0a0912"));
        root.setLayoutParams(new ViewGroup.LayoutParams(-1, -1));
        this.web = new WebView(this);
        this.web.setBackgroundColor(Color.parseColor("#0a0912"));
        this.web.setOverScrollMode(2);
        this.web.setLayoutParams(new FrameLayout.LayoutParams(-1, -1));
        WebSettings s = this.web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setLoadsImagesAutomatically(true);
        s.setBlockNetworkImage(false);
        s.setCacheMode(-1);
        s.setUserAgentString(UA);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(0);
        this.web.addJavascriptInterface(new Bridge(), "NativeHTTP");
        this.animeBridge = new AnimeBridge(this.web, this);
        this.web.addJavascriptInterface(this.animeBridge, "AnimeHTTP");
        this.web.setWebViewClient(new WebViewClient() { // from class: com.kawaiimanga.app.MainActivity.2
            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                return MainActivity.this.handleUrl(req.getUrl().toString());
            }

            @Override // android.webkit.WebViewClient
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return MainActivity.this.handleUrl(url);
            }

            /* JADX WARN: Code duplicated, block: B:53:0x0126  */
            @Override // android.webkit.WebViewClient
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                String ref;
                int code;
                InputStream imageStream;
                try {
                    String url = MainActivity.asciiUrl(req.getUrl().toString());
                    URL parsedUrl = new URL(url);
                    if (req.getMethod().equalsIgnoreCase("GET") && "https".equalsIgnoreCase(parsedUrl.getProtocol()) && "offline.kawaiimanga.local".equalsIgnoreCase(parsedUrl.getHost())) {
                        String[] parts = parsedUrl.getPath().split("/");
                        try {
                            if (MainActivity.this.offlineVault == null || parts.length != 3 || !parts[1].matches("[a-f0-9]{64}")) throw new IllegalArgumentException("Ruta offline no válida");
                            return MainActivity.this.offlineVault.response(parts[1], Integer.parseInt(parts[2]));
                        } catch (Exception offlineError) {
                            return new WebResourceResponse("text/plain", "UTF-8", 404, "Offline image unavailable", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
                        }
                    }
                    if (MainActivity.this.animeWebProtectionEnabled && MainActivity.isKnownAdHost(url)) {
                        return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content", new HashMap(), new ByteArrayInputStream(new byte[0]));
                    }
                    if (!req.getMethod().equalsIgnoreCase("GET") || (ref = MainActivity.this.refererFor(url)) == null) {
                        return null;
                    }
                    String cacheKey = MainActivity.sha256(url);
                    byte[] cached = (byte[]) MainActivity.IMAGE_MEMORY.get(cacheKey);
                    byte[] cached2 = cached == null ? MainActivity.this.readCachedImage(cacheKey) : cached;
                    if (cached2 != null) {
                        MainActivity.IMAGE_MEMORY.put(cacheKey, cached2);
                        return MainActivity.this.imageResponse(cached2, MainActivity.this.readCachedMime(cacheKey, url));
                    }
                    HttpURLConnection c = null;
                    int code2 = 0;
                    int attempt = 0;
                    while (true) {
                        if (attempt >= 3) {
                            code = code2;
                            break;
                        }
                        HttpURLConnection c2 = (HttpURLConnection) new URL(url).openConnection();
                        c2.setInstanceFollowRedirects(true);
                        c2.setConnectTimeout(12000);
                        c2.setReadTimeout(20000);
                        c2.setRequestProperty(HttpHeaders.USER_AGENT, MainActivity.this.uaFor(url));
                        c2.setRequestProperty(HttpHeaders.REFERER, ref);
                        c2.setRequestProperty(HttpHeaders.ACCEPT, "image/avif,image/webp,image/*,*/*;q=0.8");
                        code2 = c2.getResponseCode();
                        if (code2 != 429 && code2 < 500) {
                            c = c2;
                            code = code2;
                            break;
                        }
                        try {
                            Thread.sleep(((long) (attempt + 1)) * 300);
                        } catch (InterruptedException e) {
                        }
                        attempt++;
                        c = c2;
                    }
                    if (code < 200 || code >= 400) {
                        return null;
                    }
                    String mime = c.getContentType();
                    if (mime == null) {
                        mime = MimeTypes.IMAGE_JPEG;
                    }
                    String mime2 = mime.split(";")[0].trim().toLowerCase(Locale.ROOT);
                    InputStream imageStream2 = c.getInputStream();
                    int length = c.getContentLength();
                    if (length > 0 && length <= MainActivity.MAX_CACHED_IMAGE_BYTES) {
                        byte[] image = MainActivity.readBytes(imageStream2, MainActivity.MAX_CACHED_IMAGE_BYTES);
                        if (image.length > 0 && image.length <= MainActivity.MAX_CACHED_IMAGE_BYTES) {
                            MainActivity.IMAGE_MEMORY.put(cacheKey, image);
                            MainActivity.this.writeCachedImage(cacheKey, image, mime2);
                            imageStream = new ByteArrayInputStream(image);
                        } else {
                            imageStream = imageStream2;
                        }
                    } else {
                        imageStream = imageStream2;
                    }
                    Map<String, String> headers = new HashMap<>();
                    headers.put(HttpHeaders.CACHE_CONTROL, "public, max-age=2592000");
                    return new WebResourceResponse(mime2, null, code, "OK", headers, imageStream);
                } catch (Exception e2) {
                    return null;
                }
            }
        });
        this.web.setWebChromeClient(new WebChromeClient() { // from class: com.kawaiimanga.app.MainActivity.3
            @Override // android.webkit.WebChromeClient
            public boolean onConsoleMessage(ConsoleMessage m) {
                return true;
            }
        });
        root.addView(this.web);
        setContentView(root);
        loadAppWithSecureStoreShim();
    }

    private void loadAppWithSecureStoreShim() {
        try {
            InputStream in = getAssets().open("index.html");
            String html = readAll(in);
            String shim = "<script>(function(){var k='adult-provider.nhentai.api-key',n=window.NativeHTTP;" +
                    "if(!n||typeof n.secureGet!=='function'||!n.secureAvailable()){window.__kmSecureStoreError='Almacenamiento cifrado Android no disponible; se eliminó la copia local no cifrada de la API key.';try{Storage.prototype.removeItem.call(localStorage,k);}catch(ignore){}try{alert(window.__kmSecureStoreError);}catch(ignore){}return;}" +
                    "var g=Storage.prototype.getItem,s=Storage.prototype.setItem,d=Storage.prototype.removeItem;" +
                    "Storage.prototype.getItem=function(x){if(x!==k)return g.call(this,x);try{var v=n.secureGet();" +
                    "if(v!==null&&v!==undefined)return v;var old=g.call(this,x);if(old){if(n.secureSet(x,old)){d.call(this,x);return old;}" +
                    "window.__kmSecureStoreError=n.secureError();d.call(this,x);return null;}return null;}catch(e){window.__kmSecureStoreError=String(e);try{d.call(this,x);}catch(ignore){}return null;}};" +
                    "Storage.prototype.setItem=function(x,v){if(x!==k)return s.call(this,x,v);try{if(!n.secureSet(x,String(v)))" +
                    "throw new Error(n.secureError());d.call(this,x);}catch(e){window.__kmSecureStoreError='No se pudo guardar la API key de nhentai cifrada: '+e.message;" +
                    "try{alert(window.__kmSecureStoreError);}catch(ignore){} }};" +
                    "Storage.prototype.removeItem=function(x){if(x!==k)return d.call(this,x);try{n.secureDelete(x);}catch(e){}d.call(this,x);};})();</script>";
            html = html.replace("<script src=\"js/api.js\">", shim + "<script src=\"js/api.js\">");
            this.web.loadDataWithBaseURL("file:///android_asset/", html, "text/html", "UTF-8", null);
        } catch (Exception e) {
            this.web.loadUrl("file:///android_asset/index.html");
        }
    }

    private SecretKey getCredentialKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEY_ALIAS)) return (SecretKey) ks.getKey(KEY_ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        android.security.keystore.KeyGenParameterSpec spec = new android.security.keystore.KeyGenParameterSpec.Builder(
                KEY_ALIAS, android.security.keystore.KeyProperties.PURPOSE_ENCRYPT | android.security.keystore.KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(android.security.keystore.KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(android.security.keystore.KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build();
        generator.init(spec);
        return generator.generateKey();
    }

    private synchronized String secureReadCredential(String name) throws Exception {
        if (!NHENTAI_KEY.equals(name)) throw new SecurityException("Credencial no permitida");
        String stored = getSharedPreferences(SECURE_PREFS, MODE_PRIVATE).getString(NHENTAI_KEY, null);
        if (stored == null) return null;
        byte[] blob = Base64.decode(stored, Base64.NO_WRAP);
        byte[] iv = Arrays.copyOfRange(blob, 0, 12);
        byte[] cipherText = Arrays.copyOfRange(blob, 12, blob.length);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, getCredentialKey(), new GCMParameterSpec(128, iv));
        return new String(cipher.doFinal(cipherText), "UTF-8");
    }

    private synchronized boolean secureWriteCredential(String name, String value) throws Exception {
        if (!NHENTAI_KEY.equals(name) || value == null || value.length() > 4096) throw new SecurityException("Credencial no permitida o demasiado larga");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, getCredentialKey());
        byte[] iv = cipher.getIV();
        byte[] encrypted = cipher.doFinal(value.getBytes("UTF-8"));
        byte[] blob = new byte[iv.length + encrypted.length];
        System.arraycopy(iv, 0, blob, 0, iv.length);
        System.arraycopy(encrypted, 0, blob, iv.length, encrypted.length);
        return getSharedPreferences(SECURE_PREFS, MODE_PRIVATE).edit().putString(NHENTAI_KEY, Base64.encodeToString(blob, Base64.NO_WRAP)).commit();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public boolean handleUrl(String url) {
        if (url == null) {
            return true;
        }
        if (url.startsWith("file://") || url.startsWith("about:")) {
            return false;
        }
        if ((this.animeWebProtectionEnabled && isKnownAdHost(url)) || url.startsWith("http://") || url.startsWith("https://")) {
            return true;
        }
        try {
            startActivity(new Intent("android.intent.action.VIEW", Uri.parse(url)));
        } catch (Exception e) {
        }
        return true;
    }

    public void setAnimeWebProtection(boolean enabled) {
        this.animeWebProtectionEnabled = enabled;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static boolean isKnownAdHost(String url) {
        try {
            String host = new URL(url).getHost().toLowerCase(Locale.ROOT);
            String[] blocked = {"doubleclick.net", "googlesyndication.com", "googleadservices.com", "adservice.google.com", "popads.net", "popcash.net", "exoclick.com", "clickadu.com", "propellerads.com", "adsterra.com", "trafficjunky.net"};
            for (String domain : blocked) {
                if (host.equals(domain) || host.endsWith("." + domain)) {
                    return true;
                }
            }
        } catch (Exception e) {
        }
        return false;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public String uaFor(String url) {
        try {
            String host = new URL(url).getHost();
            return (host == null || !host.toLowerCase(Locale.ROOT).endsWith("mangadex.org")) ? UA : APP_UA;
        } catch (Exception e) {
            return UA;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public String refererFor(String url) {
        try {
            String host = new URL(url).getHost();
            if (host == null) {
                return null;
            }
            String host2 = host.toLowerCase(Locale.ROOT);
            if (host2.equals("mangadex.network") || host2.endsWith(".mangadex.network")) {
                return "https://mangadex.org/";
            }
            for (Map.Entry<String, String> e : REFERERS.entrySet()) {
                if (host2.equals(e.getKey()) || host2.endsWith("." + e.getKey())) {
                    return e.getValue();
                }
            }
        } catch (Exception e2) {
        }
        return null;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public WebResourceResponse imageResponse(byte[] bytes, String mime) {
        Map<String, String> headers = new HashMap<>();
        headers.put(HttpHeaders.CACHE_CONTROL, "public, max-age=2592000");
        return new WebResourceResponse(mime, null, 200, "OK", headers, new ByteArrayInputStream(bytes));
    }

    /* JADX INFO: Access modifiers changed from: private */
    public byte[] readCachedImage(String key) {
        File file = new File(this.imageCacheDir, key + ".img");
        if (!file.isFile() || file.length() <= 0 || file.length() > 12582912) {
            return null;
        }
        try {
            byte[] bytes = readBytes(new FileInputStream(file), MAX_CACHED_IMAGE_BYTES);
            file.setLastModified(System.currentTimeMillis());
            return bytes;
        } catch (Exception e) {
            return null;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public String readCachedMime(String key, String url) {
        File meta = new File(this.imageCacheDir, key + ".mime");
        try {
            byte[] bytes = readBytes(new FileInputStream(meta), 256);
            String mime = new String(bytes, "UTF-8").trim();
            if (mime.startsWith("image/")) {
                return mime;
            }
        } catch (Exception e) {
        }
        return mimeFor(url);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void writeCachedImage(String key, byte[] bytes, String mime) {
        synchronized (this.imageDiskLock) {
            try {
                File image = new File(this.imageCacheDir, key + ".img");
                File meta = new File(this.imageCacheDir, key + ".mime");
                FileOutputStream out = new FileOutputStream(image);
                out.write(bytes);
                out.close();
                FileOutputStream info = new FileOutputStream(meta);
                info.write(mime.getBytes("UTF-8"));
                info.close();
                image.setLastModified(System.currentTimeMillis());
                trimImageCache();
            } catch (Exception e) {
            }
        }
    }

    private void trimImageCache() {
        File[] files = this.imageCacheDir.listFiles(new FilenameFilter() { // from class: com.kawaiimanga.app.MainActivity.4
            @Override // java.io.FilenameFilter
            public boolean accept(File dir, String name) {
                return name.endsWith(".img");
            }
        });
        if (files == null) {
            return;
        }
        long total = 0;
        for (File file : files) {
            total += file.length();
        }
        if (total <= MAX_IMAGE_CACHE_BYTES) {
            return;
        }
        Arrays.sort(files, new Comparator<File>() { // from class: com.kawaiimanga.app.MainActivity.5
            @Override // java.util.Comparator
            public int compare(File a, File b) {
                return Long.compare(a.lastModified(), b.lastModified());
            }
        });
        for (File file2 : files) {
            if (total > 31457280) {
                long size = file2.length();
                String base = file2.getName().substring(0, file2.getName().length() - 4);
                file2.delete();
                new File(this.imageCacheDir, base + ".mime").delete();
                total -= size;
            } else {
                return;
            }
        }
    }

    private static String mimeFor(String url) {
        String lower = url.toLowerCase(Locale.ROOT);
        if (lower.contains(".webp")) {
            return MimeTypes.IMAGE_WEBP;
        }
        if (lower.contains(".png")) {
            return MimeTypes.IMAGE_PNG;
        }
        return lower.contains(".gif") ? "image/gif" : MimeTypes.IMAGE_JPEG;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String asciiUrl(String value) {
        StringBuilder out = new StringBuilder(value.length());
        int i = 0;
        while (i < value.length()) {
            int cp = value.codePointAt(i);
            i += Character.charCount(cp);
            if (cp > 32 && cp < 127) {
                out.append((char) cp);
            } else {
                try {
                    byte[] bytes = new String(Character.toChars(cp)).getBytes("UTF-8");
                    for (byte b : bytes) {
                        int v = b & 255;
                        out.append('%').append("0123456789ABCDEF".charAt(v >>> 4)).append("0123456789ABCDEF".charAt(v & 15));
                    }
                } catch (Exception e) {
                    out.append('%').append("3F");
                }
            }
        }
        return out.toString();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String sha256(String value) throws Exception {
        byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes("UTF-8"));
        StringBuilder hex = new StringBuilder(digest.length * 2);
        for (byte b : digest) {
            hex.append(String.format(Locale.ROOT, "%02x", Integer.valueOf(b & 255)));
        }
        return hex.toString();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static byte[] readBytes(InputStream in, int maxBytes) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16384];
        while (true) {
            try {
                int n = in.read(buffer);
                if (n > 0) {
                    if (out.size() + n > maxBytes) {
                        throw new Exception("image too large");
                    }
                    out.write(buffer, 0, n);
                } else {
                    in.close();
                    return out.toByteArray();
                }
            } catch (Throwable th) {
                in.close();
                throw th;
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String readAll(InputStream in) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        while (true) {
            int n = in.read(buf);
            if (n <= 0) {
                in.close();
                return new String(out.toByteArray(), "UTF-8");
            }
            out.write(buf, 0, n);
        }
    }

    public class Bridge {
        public Bridge() {
        }

        @JavascriptInterface
        public void request(String id, String method, String url, String headersJson, String body) {
            performRequest(id, method, url, headersJson, body, false);
        }

        @JavascriptInterface
        public void requestBinary(String id, String method, String url, String headersJson, String body) {
            performRequest(id, method, url, headersJson, body, true);
        }

        private void performRequest(final String id, final String method, final String url, final String headersJson, final String body, final boolean binary) {
            MainActivity.this.pool.execute(new Runnable() { // from class: com.kawaiimanga.app.MainActivity.Bridge.1
                @Override // java.lang.Runnable
                public void run() {
                    String payload;
                    try {
                        HttpURLConnection c = (HttpURLConnection) new URL(MainActivity.asciiUrl(url)).openConnection();
                        c.setInstanceFollowRedirects(true);
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(30000);
                        c.setRequestMethod(method == null ? "GET" : method);
                        c.setRequestProperty(HttpHeaders.USER_AGENT, MainActivity.this.uaFor(url));
                        c.setRequestProperty(HttpHeaders.ACCEPT, "*/*");
                        if (headersJson != null && headersJson.length() > 2) {
                            JSONObject h = new JSONObject(headersJson);
                            Iterator<String> it = h.keys();
                            while (it.hasNext()) {
                                String k = it.next();
                                if (k.equalsIgnoreCase(HttpHeaders.USER_AGENT)) {
                                }
                                c.setRequestProperty(k, h.optString(k));
                            }
                        }
                        if (body != null && body.length() > 0 && !"GET".equalsIgnoreCase(method)) {
                            c.setDoOutput(true);
                            byte[] data = body.getBytes("UTF-8");
                            c.setFixedLengthStreamingMode(data.length);
                            OutputStream os = c.getOutputStream();
                            os.write(data);
                            os.close();
                        }
                        int code = c.getResponseCode();
                        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
                        JSONObject o = new JSONObject();
                        o.put(NotificationCompat.CATEGORY_STATUS, code);
                        o.put("url", c.getURL().toString());
                        if (binary) {
                            byte[] bytes = is == null ? new byte[0] : MainActivity.readBytes(is, 1048576);
                            o.put("body", Base64.encodeToString(bytes, 2));
                            o.put("encoding", "base64");
                        } else {
                            o.put("body", is == null ? "" : MainActivity.readAll(is));
                        }
                        payload = o.toString();
                    } catch (Exception e) {
                        try {
                            JSONObject o2 = new JSONObject();
                            o2.put(NotificationCompat.CATEGORY_STATUS, 0);
                            o2.put("error", String.valueOf(e.getMessage()));
                            o2.put("body", "");
                            payload = o2.toString();
                        } catch (Exception e2) {
                            payload = "{\"status\":0,\"body\":\"\"}";
                        }
                    }
                    final String out = payload;
                    MainActivity.this.runOnUiThread(new Runnable() { // from class: com.kawaiimanga.app.MainActivity.Bridge.1.1
                        @Override // java.lang.Runnable
                        public void run() {
                            try {
                                String js = "window.__netResolve(" + JSONObject.quote(id) + "," + JSONObject.quote(out) + ")";
                                MainActivity.this.web.evaluateJavascript(js, null);
                            } catch (Exception e3) {
                            }
                        }
                    });
                }
            });
        }

        @JavascriptInterface
        public String sha256Hex(String value) {
            try {
                return MainActivity.sha256(value == null ? "" : value);
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void exit() {
            MainActivity.this.runOnUiThread(new Runnable() { // from class: com.kawaiimanga.app.MainActivity.Bridge.2
                @Override // java.lang.Runnable
                public void run() {
                    MainActivity.this.finish();
                }
            });
        }

        @JavascriptInterface
        public void clearImageCache() {
            MainActivity.IMAGE_MEMORY.evictAll();
            synchronized (MainActivity.this.imageDiskLock) {
                File[] files = MainActivity.this.imageCacheDir.listFiles();
                if (files == null) {
                    return;
                }
                for (File file : files) {
                    file.delete();
                }
            }
        }

        private void offlineResolve(String requestId, JSONObject value) {
            try {
                MainActivity.this.runOnUiThread(() -> MainActivity.this.web.evaluateJavascript(
                        "if(window.__kmOfflineResolve)window.__kmOfflineResolve(" + JSONObject.quote(requestId) + "," + value.toString() + ")", null));
            } catch (Exception ignored) { }
        }

        @JavascriptInterface
        public void offlineSave(String requestId, String source, String mangaId, String chapterId,
                                String title, String cover, String label, String urlsJson) {
            if (MainActivity.this.offlineVault == null || requestId == null || requestId.length() > 80) {
                JSONObject error = new JSONObject(); try { error.put("ok", false); error.put("error", "Almacén cifrado no disponible"); } catch (Exception ignored) { }
                offlineResolve(requestId == null ? "" : requestId, error); return;
            }
            final AtomicBoolean cancelled = new AtomicBoolean(false);
            MainActivity.this.offlineJobs.put(requestId, cancelled);
            MainActivity.this.pool.execute(() -> {
                try {
                    JSONObject result = MainActivity.this.offlineVault.save(source, mangaId, chapterId, title, cover, label, urlsJson, cancelled,
                            (completed, total) -> MainActivity.this.runOnUiThread(() -> {
                                try { MainActivity.this.web.evaluateJavascript("if(window.__kmOfflineProgress)window.__kmOfflineProgress(" + JSONObject.quote(requestId) + "," + completed + "," + total + ")", null); } catch (Exception ignored) { }
                            }));
                    result.put("ok", true);
                    offlineResolve(requestId, result);
                } catch (Exception e) {
                    JSONObject error = new JSONObject();
                    try { error.put("ok", false); error.put("error", e.getMessage() == null ? "Falló el guardado offline" : e.getMessage()); } catch (Exception ignored) { }
                    offlineResolve(requestId, error);
                } finally { MainActivity.this.offlineJobs.remove(requestId); }
            });
        }

        @JavascriptInterface
        public void offlineCancel(String requestId) {
            AtomicBoolean job = MainActivity.this.offlineJobs.get(requestId);
            if (job != null) job.set(true);
        }

        @JavascriptInterface
        public void offlineList(String requestId) {
            MainActivity.this.pool.execute(() -> {
                JSONObject value = new JSONObject();
                try {
                    if (MainActivity.this.offlineVault == null) throw new IllegalStateException("Almacén cifrado no disponible");
                    value = MainActivity.this.offlineVault.list(); value.put("ok", true);
                } catch (Exception e) { try { value.put("ok", false); value.put("error", e.getMessage()); } catch (Exception ignored) { } }
                offlineResolve(requestId, value);
            });
        }

        @JavascriptInterface
        public void offlineGet(String requestId, String vaultId) {
            MainActivity.this.pool.execute(() -> {
                JSONObject value = new JSONObject();
                try {
                    if (MainActivity.this.offlineVault == null) throw new IllegalStateException("Almacén cifrado no disponible");
                    JSONObject item = MainActivity.this.offlineVault.get(vaultId);
                    if (item == null) throw new IllegalStateException("Descarga no encontrada");
                    value.put("ok", true); value.put("item", item);
                } catch (Exception e) { try { value.put("ok", false); value.put("error", e.getMessage()); } catch (Exception ignored) { } }
                offlineResolve(requestId, value);
            });
        }

        @JavascriptInterface
        public void offlineDelete(String requestId, String vaultId) {
            MainActivity.this.pool.execute(() -> {
                JSONObject value = new JSONObject();
                try {
                    if (MainActivity.this.offlineVault == null) throw new IllegalStateException("Almacén cifrado no disponible");
                    value.put("ok", MainActivity.this.offlineVault.delete(vaultId));
                } catch (Exception e) { try { value.put("ok", false); value.put("error", e.getMessage()); } catch (Exception ignored) { } }
                offlineResolve(requestId, value);
            });
        }

        @JavascriptInterface
        public boolean openProvider(String source) {
            String url;
            if ("mangadex".equals(source)) url = "https://mangadex.org/";
            else if ("manhwaweb".equals(source)) url = "https://manhwaweb.com/";
            else if ("mangapill".equals(source)) url = "https://mangapill.com/";
            else if ("hitomi".equals(source)) url = "https://hitomi.la/";
            else if ("leermanhwas".equals(source)) url = "https://leermanhwas.com/";
            else if ("nhentai".equals(source)) url = "https://nhentai.net/";
            else if ("ehentai".equals(source)) url = "https://e-hentai.org/";
            else if ("hentaiera".equals(source)) url = "https://hentaiera.com/";
            else if ("imhentai".equals(source)) url = "https://imhentai.to/";
            else if ("hentai2read".equals(source)) url = "https://hentai2read.com/";
            else if ("hentainexus".equals(source)) url = "https://hentainexus.com/";
            else return false;
            try { MainActivity.this.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); return true; }
            catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public String secureGet(String name) {
            try { return MainActivity.this.secureReadCredential(name); }
            catch (Exception e) { return null; }
        }

        @JavascriptInterface
        public boolean secureSet(String name, String value) {
            try { return MainActivity.this.secureWriteCredential(name, value); }
            catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public void secureDelete(String name) {
            if (NHENTAI_KEY.equals(name)) MainActivity.this.getSharedPreferences(SECURE_PREFS, MODE_PRIVATE).edit().remove(name).commit();
        }

        @JavascriptInterface
        public String secureError() {
            return "Keystore Android/AES-GCM no está disponible en este dispositivo; la API key queda solo en localStorage y no se garantiza su protección.";
        }

        @JavascriptInterface
        public boolean secureAvailable() {
            try { MainActivity.this.getCredentialKey(); return true; }
            catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public String platform() {
            return "android";
        }

        @JavascriptInterface
        public String appVersion() {
            try { return MainActivity.this.getPackageManager().getPackageInfo(MainActivity.this.getPackageName(), 0).versionName; }
            catch (Exception e) { return "0.0.0"; }
        }

        @JavascriptInterface
        public void installUpdate(String downloadUrl, String expectedSha256) {
            MainActivity.this.pool.execute(() -> MainActivity.this.downloadAndInstallUpdate(downloadUrl, expectedSha256));
        }
    }

    private void updateStatus(String message) {
        runOnUiThread(() -> {
            try { if (web != null) web.evaluateJavascript("if(window.__kmUpdateStatus)window.__kmUpdateStatus(" + JSONObject.quote(message) + ")", null); }
            catch (Exception ignored) { }
        });
    }

    private void downloadAndInstallUpdate(String downloadUrl, String expectedSha256) {
        File apk = null;
        HttpURLConnection connection = null;
        try {
            if (downloadUrl == null || !downloadUrl.startsWith("https://github.com/" + UPDATE_OWNER + "/" + UPDATE_REPO + "/releases/download/"))
                throw new SecurityException("La descarga no pertenece al repositorio oficial de KawaiiManga.");
            if (expectedSha256 == null || !expectedSha256.matches("(?i)[a-f0-9]{64}"))
                throw new SecurityException("La release no incluye una suma SHA-256 válida; no se instalará.");
            URL source = new URL(downloadUrl);
            if (!"https".equalsIgnoreCase(source.getProtocol())) throw new SecurityException("Solo se permiten descargas HTTPS.");
            connection = (HttpURLConnection) source.openConnection();
            connection.setInstanceFollowRedirects(true);
            connection.setConnectTimeout(20000);
            connection.setReadTimeout(45000);
            connection.setRequestProperty(HttpHeaders.USER_AGENT, APP_UA);
            connection.setRequestProperty(HttpHeaders.ACCEPT, "application/octet-stream");
            int code = connection.getResponseCode();
            String host = connection.getURL().getHost().toLowerCase(Locale.ROOT);
            if (code != 200 || !(host.equals("github.com") || host.equals("release-assets.githubusercontent.com") || host.equals("objects.githubusercontent.com")))
                throw new IOException("GitHub no entregó una descarga válida (HTTP " + code + ").");
            int length = connection.getContentLength();
            if (length > 200 * 1024 * 1024) throw new IOException("La APK supera el tamaño máximo permitido.");
            File folder = new File(getCacheDir(), "updates");
            if (!folder.exists() && !folder.mkdirs()) throw new IOException("No se pudo preparar el espacio temporal.");
            apk = new File(folder, "kawaiimanga-update.apk");
            File partial = new File(folder, "kawaiimanga-update.part");
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            long total = 0;
            try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(partial)) {
                byte[] buffer = new byte[32768]; int count;
                while ((count = input.read(buffer)) != -1) {
                    total += count;
                    if (total > 200L * 1024L * 1024L) throw new IOException("La APK supera el tamaño máximo permitido.");
                    digest.update(buffer, 0, count); output.write(buffer, 0, count);
                }
                output.getFD().sync();
            }
            StringBuilder actual = new StringBuilder();
            for (byte b : digest.digest()) actual.append(String.format(Locale.ROOT, "%02x", b & 255));
            if (!actual.toString().equalsIgnoreCase(expectedSha256)) {
                partial.delete(); throw new SecurityException("La suma SHA-256 no coincide; la descarga fue descartada.");
            }
            if (apk.exists()) apk.delete();
            if (!partial.renameTo(apk)) throw new IOException("No se pudo finalizar el archivo descargado.");
            File ready = apk;
            runOnUiThread(() -> openUpdateInstaller(ready));
        } catch (Exception error) {
            if (apk != null) apk.delete();
            updateStatus(error.getMessage() == null ? "No se pudo preparar la actualización." : error.getMessage());
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private void openUpdateInstaller(File apk) {
        try {
            if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
                startActivity(settings);
                updateStatus("Permite instalar apps desde KawaiiManga en Ajustes y luego vuelve a pulsar Actualizar.");
                return;
            }
            Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", apk);
            Intent install = new Intent(Intent.ACTION_VIEW);
            install.setDataAndType(uri, "application/vnd.android.package-archive");
            install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            install.setClipData(ClipData.newRawUri("KawaiiManga update", uri));
            startActivity(install);
            updateStatus("Revisa y confirma la instalación en el diálogo de Android.");
        } catch (Exception error) {
            updateStatus("Android no pudo abrir el instalador: " + (error.getMessage() == null ? "error desconocido" : error.getMessage()));
        }
    }

    @Override // android.app.Activity
    public void onBackPressed() {
        if (this.web == null) {
            super.onBackPressed();
        } else {
            this.web.evaluateJavascript("(function(){try{return window.__back?window.__back():'exit'}catch(e){return 'exit'}})()", null);
        }
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        this.pool.shutdownNow();
        if (this.animeBridge != null) {
            this.animeBridge.shutdown();
        }
        try {
            if (this.web != null) {
                this.web.loadUrl("about:blank");
                this.web.destroy();
            }
        } catch (Exception e) {
        }
        super.onDestroy();
    }
}
