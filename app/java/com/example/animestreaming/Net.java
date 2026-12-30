package com.example.animestreaming;

import androidx.media3.extractor.metadata.icy.IcyHeaders;
import com.google.common.net.HttpHeaders;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import okhttp3.ConnectionSpec;
import okhttp3.Cookie;
import okhttp3.CookieJar;
import okhttp3.FormBody;
import okhttp3.HttpUrl;
import okhttp3.Interceptor;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;

/** HTTP helpers used by providers and stream extraction. Server challenges are returned as-is. */
public final class Net {
    private static final CopyOnWriteArrayList<Cookie> COOKIES = new CopyOnWriteArrayList<>();

    private static final CookieJar JAR = new CookieJar() {
        @Override
        public void saveFromResponse(HttpUrl url, List<Cookie> cookies) {
            long now = System.currentTimeMillis();
            for (Cookie cookie : cookies) {
                COOKIES.removeIf(old -> old.name().equals(cookie.name())
                        && old.domain().equals(cookie.domain())
                        && old.path().equals(cookie.path()));
                if (cookie.expiresAt() > now) {
                    COOKIES.add(cookie);
                }
            }
        }

        @Override
        public List<Cookie> loadForRequest(HttpUrl url) {
            long now = System.currentTimeMillis();
            List<Cookie> matching = new ArrayList<>();
            COOKIES.removeIf(cookie -> cookie.expiresAt() <= now);
            for (Cookie cookie : COOKIES) {
                if (cookie.matches(url)) {
                    matching.add(cookie);
                }
            }
            return matching;
        }
    };

    private static final Interceptor HEADERS = chain -> {
        Request original = chain.request();
        Request.Builder builder = original.newBuilder();
        if (original.header(HttpHeaders.USER_AGENT) == null) {
            builder.header(HttpHeaders.USER_AGENT,
                    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
        }
        if (original.header(HttpHeaders.ACCEPT) == null) {
            builder.header(HttpHeaders.ACCEPT,
                    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8");
        }
        if (original.header(HttpHeaders.ACCEPT_LANGUAGE) == null) {
            builder.header(HttpHeaders.ACCEPT_LANGUAGE, "es-ES,es;q=0.9,en;q=0.7");
        }
        builder.header("sec-ch-ua", "\"Chromium\";v=\"124\", \"Android WebView\";v=\"124\"");
        builder.header("sec-ch-ua-mobile", "?1");
        builder.header("sec-ch-ua-platform", "\"Android\"");
        if (original.header(HttpHeaders.SEC_FETCH_MODE) == null) {
            builder.header(HttpHeaders.SEC_FETCH_MODE, "navigate");
        }
        builder.header(HttpHeaders.SEC_FETCH_DEST, "document");
        builder.header(HttpHeaders.SEC_FETCH_SITE, HttpHeaders.ReferrerPolicyValues.SAME_ORIGIN);
        builder.header(HttpHeaders.UPGRADE_INSECURE_REQUESTS, IcyHeaders.REQUEST_HEADER_ENABLE_METADATA_VALUE);
        return chain.proceed(builder.build());
    };

    private static final OkHttpClient CLIENT = new OkHttpClient.Builder()
            .cookieJar(JAR)
            .addInterceptor(HEADERS)
            .followRedirects(true)
            .followSslRedirects(true)
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .connectionSpecs(Arrays.asList(ConnectionSpec.MODERN_TLS, ConnectionSpec.COMPATIBLE_TLS))
            .retryOnConnectionFailure(true)
            .build();

    public static final class Text {
        public final String body;
        public final int code;
        public final Map<String, String> headers;

        Text(int code, String body, Map<String, String> headers) {
            this.code = code;
            this.body = body;
            this.headers = headers;
        }

        public boolean ok() {
            return code >= 200 && code < 400;
        }
    }

    private Net() { }

    private static Request.Builder request(String url, String referer) {
        Request.Builder builder = new Request.Builder().url(url);
        if (referer != null && !referer.isEmpty()) {
            builder.header(HttpHeaders.REFERER, referer);
        }
        return builder;
    }

    public static Text get(String url, String referer, Map<String, String> extra) throws IOException {
        Request.Builder builder = request(url, referer);
        if (extra != null) {
            for (Map.Entry<String, String> entry : extra.entrySet()) {
                builder.header(entry.getKey(), entry.getValue());
            }
        }
        return execute(builder.build());
    }

    public static Text get(String url, String referer) throws IOException {
        return get(url, referer, null);
    }

    public static Text postForm(String url, String referer, Map<String, String> form,
            Map<String, String> headers) throws IOException {
        FormBody.Builder body = new FormBody.Builder();
        if (form != null) {
            for (Map.Entry<String, String> entry : form.entrySet()) {
                body.add(entry.getKey(), entry.getValue());
            }
        }
        Request.Builder builder = request(url, referer).post(body.build());
        builder.header(HttpHeaders.ACCEPT, "application/json, text/javascript, text/html, */*; q=0.01");
        builder.header(HttpHeaders.X_REQUESTED_WITH, "XMLHttpRequest");
        if (headers != null) {
            for (Map.Entry<String, String> entry : headers.entrySet()) {
                builder.header(entry.getKey(), entry.getValue());
            }
        }
        return execute(builder.build());
    }

    private static Text execute(Request request) throws IOException {
        try (Response response = CLIENT.newCall(request).execute()) {
            ResponseBody responseBody = response.body();
            String body = responseBody == null ? "" : responseBody.string();
            Map<String, String> headers = new LinkedHashMap<>();
            for (String name : response.headers().names()) {
                headers.put(name, response.header(name));
            }
            return new Text(response.code(), body, headers);
        }
    }

    /** Returns cookies previously set by ordinary HTTP responses for this URL or host. */
    public static String cookieHeader(String urlOrHost) {
        if (urlOrHost == null || urlOrHost.trim().isEmpty()) {
            return "";
        }
        String candidate = urlOrHost.contains("://") ? urlOrHost : "https://" + urlOrHost + "/";
        HttpUrl url = HttpUrl.parse(candidate);
        if (url == null) {
            return "";
        }
        StringBuilder header = new StringBuilder();
        for (Cookie cookie : JAR.loadForRequest(url)) {
            if (header.length() > 0) {
                header.append("; ");
            }
            header.append(cookie.name()).append('=').append(cookie.value());
        }
        return header.toString();
    }

    public static String body(String url, String referer) throws IOException {
        return get(url, referer).body;
    }

    public static Document doc(String url, String referer) throws IOException {
        Text text = get(url, referer);
        return Jsoup.parse(text.body, url);
    }

    public static Response raw(Request request) throws IOException {
        return CLIENT.newCall(request).execute();
    }
}
