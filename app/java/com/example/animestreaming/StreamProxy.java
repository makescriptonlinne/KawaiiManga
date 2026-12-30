package com.example.animestreaming;

import android.content.Context;
import android.util.Log;
import com.google.common.net.HttpHeaders;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/* JADX INFO: loaded from: classes3.dex */
public final class StreamProxy {
    private static final int MAX_TOKENS = 4000;
    private static final long TTL_MS = 1200000;
    private static volatile int port;
    private static volatile ServerSocket server;
    private static final Pattern URI_ATTR = Pattern.compile("URI=\"([^\"]+)\"", 2);
    private static final Map<String, Res> TOKENS = new ConcurrentHashMap();
    private static final AtomicInteger SEQ = new AtomicInteger(1);
    private static final ExecutorService POOL = Executors.newFixedThreadPool(8, new ThreadFactory() { // from class: com.example.animestreaming.StreamProxy$$ExternalSyntheticLambda2
        @Override // java.util.concurrent.ThreadFactory
        public final Thread newThread(Runnable runnable) {
            return StreamProxy.lambda$static$0(runnable);
        }
    });

    static /* synthetic */ Thread lambda$static$0(Runnable r) {
        Thread t = new Thread(r, "stream-proxy");
        t.setDaemon(true);
        return t;
    }

    private StreamProxy() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    static final class Res {
        final long created = System.currentTimeMillis();
        final Map<String, String> headers;
        final String url;

        Res(String url, Map<String, String> headers) {
            this.url = url;
            this.headers = headers;
        }
    }

    public static synchronized void start(Context ctx) {
        if (server != null) {
            return;
        }
        try {
            ServerSocket s = new ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"));
            server = s;
            port = s.getLocalPort();
            Thread acceptor = new Thread(new Runnable() { // from class: com.example.animestreaming.StreamProxy$$ExternalSyntheticLambda3
                @Override // java.lang.Runnable
                public final void run() {
                    StreamProxy.lambda$start$2();
                }
            }, "stream-proxy-accept");
            acceptor.setDaemon(true);
            acceptor.start();
            Log.i("StreamProxy", "escuchando en 127.0.0.1:" + port);
        } catch (Exception e) {
            Log.e("StreamProxy", "no arrancó", e);
        }
    }

    static /* synthetic */ void lambda$start$2() {
        while (server != null && !server.isClosed()) {
            try {
                final Socket c = server.accept();
                POOL.execute(new Runnable() { // from class: com.example.animestreaming.StreamProxy$$ExternalSyntheticLambda1
                    @Override // java.lang.Runnable
                    public final void run() {
                        try {
                            StreamProxy.handle(c);
                        } catch (Throwable failure) {
                            android.util.Log.w("StreamProxy", "Conexión de proxy fallida", failure);
                        }
                    }
                });
            } catch (Exception e) {
                return;
            }
        }
    }

    public static int port() {
        return port;
    }

    public static String localize(String upstream, Map<String, String> headers) {
        if (upstream == null || upstream.isEmpty() || port == 0 || upstream.startsWith("http://127.0.0.1:")) {
            return upstream;
        }
        String token = Integer.toString(SEQ.incrementAndGet(), 36);
        TOKENS.put(token, new Res(upstream, headers == null ? new LinkedHashMap<>() : headers));
        if (TOKENS.size() > MAX_TOKENS) {
            gc();
        }
        return "http://127.0.0.1:" + port + "/s/" + token;
    }

    private static void gc() {
        final long cutoff = System.currentTimeMillis() - TTL_MS;
        TOKENS.entrySet().removeIf(new Predicate() { // from class: com.example.animestreaming.StreamProxy$$ExternalSyntheticLambda0
            @Override // java.util.function.Predicate
            public final boolean test(Object obj) {
                return StreamProxy.lambda$gc$3(cutoff, (Map.Entry) obj);
            }
        });
    }

    static /* synthetic */ boolean lambda$gc$3(long cutoff, Map.Entry e) {
        return ((Res) e.getValue()).created < cutoff;
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX WARN: Code duplicated, block: B:101:0x023f  */
    /* JADX WARN: Code duplicated, block: B:104:0x0257 A[Catch: all -> 0x029f, TRY_LEAVE, TryCatch #17 {all -> 0x029f, blocks: (B:100:0x0237, B:102:0x0245, B:104:0x0257, B:126:0x028e, B:125:0x028b, B:117:0x027c, B:128:0x0291, B:122:0x0286), top: B:192:0x0237, inners: #8 }] */
    /* JADX WARN: Code duplicated, block: B:110:0x0268  */
    /* JADX WARN: Code duplicated, block: B:117:0x027c A[Catch: all -> 0x029f, TRY_ENTER, TRY_LEAVE, TryCatch #17 {all -> 0x029f, blocks: (B:100:0x0237, B:102:0x0245, B:104:0x0257, B:126:0x028e, B:125:0x028b, B:117:0x027c, B:128:0x0291, B:122:0x0286), top: B:192:0x0237, inners: #8 }] */
    /* JADX WARN: Code duplicated, block: B:127:0x028f  */
    /* JADX WARN: Code duplicated, block: B:130:0x0296 A[Catch: all -> 0x02c3, TRY_ENTER, TRY_LEAVE, TryCatch #2 {all -> 0x02c3, blocks: (B:73:0x019c, B:147:0x02c2, B:146:0x02bf, B:130:0x0296, B:143:0x02ba), top: B:165:0x010b, inners: #16 }] */
    /* JADX WARN: Code duplicated, block: B:132:0x029b A[Catch: Exception -> 0x02d5, TRY_ENTER, TRY_LEAVE, TryCatch #9 {Exception -> 0x02d5, blocks: (B:6:0x0010, B:28:0x0079, B:35:0x0096, B:42:0x00c0, B:75:0x01a1, B:157:0x02d4, B:156:0x02d1, B:132:0x029b, B:153:0x02cc), top: B:177:0x0004, inners: #12 }] */
    /* JADX WARN: Code duplicated, block: B:186:0x0206 A[EXC_TOP_SPLITTER, SYNTHETIC] */
    /* JADX WARN: Code duplicated, block: B:200:0x0276 A[EDGE_INSN: B:200:0x0276->B:115:0x0276 BREAK  A[LOOP:2: B:107:0x0260->B:112:0x0270], SYNTHETIC] */
    /* JADX WARN: Code duplicated, block: B:213:? A[RETURN, SYNTHETIC] */
    /* JADX WARN: Code duplicated, block: B:63:0x0153  */
    /* JADX WARN: Code duplicated, block: B:83:0x01c3  */
    /* JADX WARN: Code duplicated, block: B:94:0x021e  */
    /* JADX WARN: Code duplicated, block: B:95:0x0221 A[Catch: all -> 0x02a2, TRY_ENTER, TryCatch #1 {all -> 0x02a2, blocks: (B:86:0x01d8, B:98:0x022b, B:95:0x0221), top: B:163:0x01d8 }] */
    /* JADX WARN: Code duplicated, block: B:98:0x022b A[Catch: all -> 0x02a2, TRY_LEAVE, TryCatch #1 {all -> 0x02a2, blocks: (B:86:0x01d8, B:98:0x022b, B:95:0x0221), top: B:163:0x01d8 }] */
    public static void handle(Socket socket) throws Throwable {
        Socket c = null;
        Throwable th;
        Throwable th2;
        boolean playlist;
        OutputStream out;
        StringBuilder head;
        String cr;
        long contentLength;
        long len;
        InputStream bis;
        Throwable th3;
        byte[] buf;
        int n;
        try {
            try {
                String requestLine = readLine(socket.getInputStream());
                if (requestLine == null) {
                    if (socket != null) {
                        socket.close();
                        return;
                    }
                    return;
                }
                String path = "";
                String[] parts = requestLine.split(" ");
                if (parts.length > 1) {
                    try {
                        path = parts[1];
                    } catch (Throwable th4) {
                        c = socket;
                        th = th4;
                    }
                }
                Map<String, String> in = new LinkedHashMap<>();
                while (true) {
                    String line = readLine(socket.getInputStream());
                    if (line == null || line.isEmpty()) {
                        break;
                    }
                    int idx = line.indexOf(58);
                    if (idx > 0) {
                        in.put(line.substring(0, idx).trim().toLowerCase(Locale.ROOT), line.substring(idx + 1).trim());
                    }
                }
                if (path.equals("/ping")) {
                    write(socket.getOutputStream(), 200, "text/plain", "ok".getBytes());
                    if (socket != null) {
                        socket.close();
                        return;
                    }
                    return;
                }
                if (!path.startsWith("/s/")) {
                    write(socket.getOutputStream(), 404, "text/plain", "no".getBytes());
                    if (socket != null) {
                        socket.close();
                        return;
                    }
                    return;
                }
                String token = path.substring(3).split("[?#]")[0];
                Res res = TOKENS.get(token);
                if (res == null) {
                    write(socket.getOutputStream(), 404, "text/plain", "expired".getBytes());
                    if (socket != null) {
                        socket.close();
                        return;
                    }
                    return;
                }
                Request.Builder rb = new Request.Builder().url(res.url);
                for (Map.Entry<String, String> e : res.headers.entrySet()) {
                    rb.header(e.getKey(), e.getValue());
                }
                String range = in.get("range");
                if (range != null) {
                    rb.header(HttpHeaders.RANGE, range);
                }
                try {
                    rb.header(HttpHeaders.ACCEPT_ENCODING, "identity");
                    Response up = Net.raw(rb.build());
                    try {
                        ResponseBody body = up.body();
                        String type = up.header("Content-Type", "application/octet-stream");
                        if (type.toLowerCase(Locale.ROOT).contains("mpegurl")) {
                            playlist = true;
                            if (playlist) {
                                c = socket;
                                out = socket.getOutputStream();
                                head = new StringBuilder();
                                head.append("HTTP/1.1 ").append(up.code()).append(' ').append(up.message()).append("\r\n");
                                head.append("Content-Type: ").append(type).append("\r\n");
                                cr = up.header(HttpHeaders.CONTENT_RANGE);
                                if (cr != null) {
                                    head.append("Content-Range: ").append(cr).append("\r\n");
                                }
                                if (body == null) {
                                    contentLength = 0;
                                } else {
                                    contentLength = body.contentLength();
                                }
                                len = contentLength;
                                if (len > 0) {
                                    head.append("Content-Length: ").append(len).append("\r\n");
                                }
                                head.append("Accept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n");
                                out.write(head.toString().getBytes("UTF-8"));
                                if (body != null) {
                                    bis = body.byteStream();
                                    buf = new byte[65536];
                                    while (true) {
                                        n = bis.read(buf);
                                        if (n <= 0) {
                                            break;
                                        } else {
                                            StringBuilder head2 = head;
                                            out.write(buf, 0, n);
                                            head = head2;
                                        }
                                    }
                                    if (bis != null) {
                                        bis.close();
                                    }
                                }
                                out.flush();
                                if (up != null) {
                                    up.close();
                                }
                                if (c != null) {
                                    c.close();
                                    return;
                                }
                                return;
                            }
                            c = socket;
                            out = socket.getOutputStream();
                            head = new StringBuilder();
                            head.append("HTTP/1.1 ").append(up.code()).append(' ').append(up.message()).append("\r\n");
                            head.append("Content-Type: ").append(type).append("\r\n");
                            cr = up.header(HttpHeaders.CONTENT_RANGE);
                            if (cr != null) {
                                head.append("Content-Range: ").append(cr).append("\r\n");
                            }
                            if (body == null) {
                                contentLength = 0;
                            } else {
                                contentLength = body.contentLength();
                            }
                            len = contentLength;
                            if (len > 0) {
                                head.append("Content-Length: ").append(len).append("\r\n");
                            }
                            head.append("Accept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n");
                            out.write(head.toString().getBytes("UTF-8"));
                            if (body != null) {
                                bis = body.byteStream();
                                buf = new byte[65536];
                                while (true) {
                                        n = bis.read(buf);
                                        if (n <= 0) {
                                            break;
                                        } else {
                                            StringBuilder head3 = head;
                                            out.write(buf, 0, n);
                                        head = head3;
                                    }
                                }
                                if (bis != null) {
                                    bis.close();
                                }
                            }
                            out.flush();
                            if (up != null) {
                                up.close();
                            }
                            if (c != null) {
                                c.close();
                                return;
                            }
                            return;
                        }
                        try {
                            if (res.url.toLowerCase(Locale.ROOT).contains(".m3u8")) {
                                playlist = true;
                            } else {
                                playlist = false;
                            }
                            if (playlist || body == null) {
                                c = socket;
                                try {
                                    out = socket.getOutputStream();
                                    head = new StringBuilder();
                                    try {
                                        head.append("HTTP/1.1 ").append(up.code()).append(' ').append(up.message()).append("\r\n");
                                        head.append("Content-Type: ").append(type).append("\r\n");
                                        cr = up.header(HttpHeaders.CONTENT_RANGE);
                                        if (cr != null) {
                                            try {
                                                head.append("Content-Range: ").append(cr).append("\r\n");
                                            } catch (Throwable th5) {
                                                th2 = th5;
                                            }
                                        }
                                        if (body == null) {
                                            contentLength = 0;
                                        } else {
                                            contentLength = body.contentLength();
                                        }
                                        len = contentLength;
                                        if (len > 0) {
                                            try {
                                                head.append("Content-Length: ").append(len).append("\r\n");
                                            } catch (Throwable th6) {
                                                th2 = th6;
                                            }
                                        }
                                        head.append("Accept-Ranges: bytes\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n");
                                        out.write(head.toString().getBytes("UTF-8"));
                                        if (body != null) {
                                            bis = body.byteStream();
                                            try {
                                                buf = new byte[65536];
                                                while (true) {
                                                    n = bis.read(buf);
                                                    if (n <= 0) {
                                                        break;
                                                    }
                                                    StringBuilder head4 = head;
                                                    try {
                                                        out.write(buf, 0, n);
                                                        head = head4;
                                                    } catch (Throwable th7) {
                                                        th3 = th7;
                                                        if (bis == null) {
                                                            throw th3;
                                                        }
                                                        try {
                                                            bis.close();
                                                            throw th3;
                                                        } catch (Throwable th8) {
                                                            th3.addSuppressed(th8);
                                                            throw th3;
                                                        }
                                                    }
                                                }
                                                if (bis != null) {
                                                    bis.close();
                                                }
                                            } catch (Throwable th9) {
                                                th3 = th9;
                                            }
                                        }
                                        out.flush();
                                        if (up != null) {
                                            up.close();
                                        }
                                        if (c != null) {
                                            c.close();
                                            return;
                                        }
                                        return;
                                    } catch (Throwable th10) {
                                        th2 = th10;
                                    }
                                } catch (Throwable th11) {
                                    th2 = th11;
                                }
                            } else {
                                try {
                                    c = socket;
                                    try {
                                        byte[] bytes = rewrite(body.string(), res.url, res.headers).getBytes("UTF-8");
                                        OutputStream out2 = socket.getOutputStream();
                                        try {
                                            out2.write(("HTTP/1.1 200 OK\r\nContent-Type: application/vnd.apple.mpegurl\r\nContent-Length: " + bytes.length + "\r\nCache-Control: no-cache\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                                            out2.write(bytes);
                                            out2.flush();
                                            if (up != null) {
                                                up.close();
                                            }
                                            if (c != null) {
                                                c.close();
                                                return;
                                            }
                                            return;
                                        } catch (Throwable th12) {
                                            th2 = th12;
                                        }
                                    } catch (Throwable th13) {
                                        th2 = th13;
                                    }
                                } catch (Throwable th14) {
                                    c = socket;
                                    th2 = th14;
                                }
                            }
                        } catch (Throwable th15) {
                            c = socket;
                            th2 = th15;
                        }
                    } catch (Throwable th16) {
                        c = socket;
                        th2 = th16;
                    }
                    if (up == null) {
                        throw th2;
                    }
                    try {
                        up.close();
                        throw th2;
                    } catch (Throwable th17) {
                        th2.addSuppressed(th17);
                        throw th2;
                    }
                } catch (Throwable th18) {
                    th = th18;
                }
            } catch (Throwable th19) {
                c = socket;
                th = th19;
            }
            if (c == null) {
                throw th;
            }
            try {
                c.close();
                throw th;
            } catch (Throwable th20) {
                th.addSuppressed(th20);
                throw th;
            }
        } catch (Exception e2) {
            Log.w("StreamProxy", "fallo: " + e2.getMessage());
        }
    }

    private static String rewrite(String playlist, String base, Map<String, String> headers) {
        StringBuilder out = new StringBuilder(playlist.length() + 512);
        for (String raw : playlist.split("\n")) {
            String line = raw.trim();
            if (line.isEmpty()) {
                out.append('\n');
            } else if (line.startsWith("#")) {
                Matcher m = URI_ATTR.matcher(line);
                StringBuffer sb = new StringBuffer();
                while (m.find()) {
                    String abs = resolve(base, m.group(1));
                    if (abs != null) {
                        m.appendReplacement(sb, Matcher.quoteReplacement(m.group().replace(m.group(1), localize(abs, headers))));
                    }
                }
                m.appendTail(sb);
                out.append(sb).append('\n');
            } else {
                String abs2 = resolve(base, line);
                out.append(abs2 == null ? line : localize(abs2, headers)).append('\n');
            }
        }
        return out.toString();
    }

    private static String resolve(String base, String value) {
        if (value == null) {
            return null;
        }
        try {
            return new URL(new URL(base), value.trim()).toString();
        } catch (Exception e) {
            return null;
        }
    }

    private static String readLine(InputStream in) throws Exception {
        int c;
        StringBuilder sb = new StringBuilder();
        do {
            c = in.read();
            if (c == -1 || c == 10) {
                break;
            }
            if (c != 13) {
                sb.append((char) c);
            }
        } while (sb.length() <= 8192);
        if (sb.length() == 0 && c == -1) {
            return null;
        }
        return sb.toString();
    }

    private static void write(OutputStream out, int code, String type, byte[] body) throws Exception {
        out.write(("HTTP/1.1 " + code + " X\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
        out.write(body);
        out.flush();
    }
}
