package com.example.animestreaming;

import android.net.Uri;
import com.google.common.net.HttpHeaders;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** Host-specific playback headers and referer defaults. */
public final class HostRules {
    private static final Map<String, String> ORIGINS = new LinkedHashMap<>();

    private HostRules() { }

    static {
        String[][] rows = {
            {"streamwish", "https://streamwish.to"}, {"swhoi", "https://streamwish.to"},
            {"hgcloud", "https://hgcloud.to"}, {"filelions", "https://filelions.to"},
            {"vidhide", "https://vidhide.com"}, {"lulustream", "https://lulustream.com"},
            {"lulu", "https://lulustream.com"}, {"filemoon", "https://filemoon.sx"},
            {"voe", "https://voe.sx"}, {"dood", "https://doodstream.com"},
            {"dsvplay", "https://dsvplay.com"}, {"mixdrop", "https://mixdrop.ag"},
            {"mp4upload", "https://www.mp4upload.com"}, {"uqload", "https://uqload.net"},
            {"streamtape", "https://streamtape.com"}, {"ok.ru", "https://ok.ru"},
            {"zilla-networks", "https://player.zilla-networks.com"},
            {"monoschinos", "https://monoschinos.st"}, {"tioanime", "https://tioanime.com"},
            {"animeflv", "https://animeflv.or.at"}, {"jkanime", "https://jkanime.net"},
            {"henaojara", "https://ww1.henaojara.net"}, {"animejara", "https://animejara.com"},
            {"animeav1", "https://animeav1.com"}, {"latanime", "https://latanime.org"},
            {"topanimes", "https://topanimes.net"}, {"animejd", "https://animejd.lat"}
        };
        for (String[] row : rows) {
            ORIGINS.put(row[0], row[1]);
        }
    }

    public static String origin(String url) {
        if (url == null) {
            return "";
        }
        String lower = url.toLowerCase(Locale.ROOT);
        for (Map.Entry<String, String> entry : ORIGINS.entrySet()) {
            if (lower.contains(entry.getKey())) {
                return entry.getValue();
            }
        }
        try {
            String host = Uri.parse(url).getHost();
            return host == null ? "" : "https://" + host;
        } catch (Exception ignored) {
            return "";
        }
    }

    public static Map<String, String> media(String url, String referer) {
        Map<String, String> headers = new LinkedHashMap<>();
        String origin = origin(url);
        String ref = referer == null || referer.isEmpty()
                ? (origin.isEmpty() ? url : origin + "/")
                : referer;
        headers.put(HttpHeaders.REFERER, ref);
        if (!origin.isEmpty()) {
            headers.put(HttpHeaders.ORIGIN, origin);
        }
        headers.put(HttpHeaders.USER_AGENT,
                "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
        headers.put(HttpHeaders.ACCEPT, "*/*");
        headers.put(HttpHeaders.ACCEPT_LANGUAGE, "es-ES,es;q=0.9,en;q=0.7");
        String cookie = Net.cookieHeader(url);
        if (!cookie.isEmpty()) {
            headers.put(HttpHeaders.COOKIE, cookie);
        }
        return headers;
    }
}
