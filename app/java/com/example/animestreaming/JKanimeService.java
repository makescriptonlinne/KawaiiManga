package com.example.animestreaming;

import android.util.Base64;
import android.util.Log;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;

/* JADX INFO: loaded from: classes3.dex */
public final class JKanimeService {
    private static final String BASE = "https://monoschinos.st";

    public static final class PageResponse {
        public final String body;
        public final Map<String, String> cookies;

        public PageResponse(String body, Map<String, String> cookies) {
            this.body = body == null ? "" : body;
            this.cookies = cookies == null ? new LinkedHashMap<>() : cookies;
        }
    }

    private JKanimeService() {
    }

    private static Document fetch(String url) {
        try {
            Net.Text t = Net.get(url, "https://monoschinos.st/");
            if (t.body == null || t.body.isEmpty()) {
                return null;
            }
            return Jsoup.parse(t.body, url);
        } catch (Exception e) {
            Log.e("MonosChinos", "Error obteniendo " + url, e);
            return null;
        }
    }

    private static PageResponse fetchPage(String url) {
        try {
            Net.Text t = Net.get(url, "https://monoschinos.st/");
            return new PageResponse(t.body, new LinkedHashMap());
        } catch (Exception e) {
            Log.e("MonosChinos", "Error obteniendo página " + url, e);
            return null;
        }
    }

    private static String abs(String value) {
        if (value == null || value.trim().isEmpty()) {
            return "";
        }
        String v = value.trim();
        if (v.startsWith("//")) {
            return "https:" + v;
        }
        if (v.startsWith("http")) {
            return v;
        }
        return BASE + (v.startsWith("/") ? v : "/" + v);
    }

    private static String slugOf(String href) {
        if (href == null) {
            return "";
        }
        String clean = href.split("\\?")[0].replaceAll("/$", "");
        String[] p = clean.split("/");
        return p.length != 0 ? p[p.length - 1] : "";
    }

    private static String decode(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String v = raw.trim().replace("&quot;", "\"").replace("&#x2F;", "/").replace("&amp;", "&");
        try {
            String s = new String(Base64.decode(v, 0), StandardCharsets.UTF_8).trim();
            if (s.startsWith("http")) {
                return s;
            }
        } catch (Exception e) {
        }
        return v.startsWith("http") ? v : "";
    }

    public static List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
        List<TioAnimeService.AnimeItem> out = new ArrayList<>();
        Document d = fetch("https://monoschinos.st/");
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element a : d.select("a[href*='/anime/']")) {
            String slug = slugOf(a.attr("href"));
            if (!slug.isEmpty() && seen.add(slug)) {
                String title = a.select("h3, .title").text().trim();
                if (title.isEmpty()) {
                    title = a.attr("title").trim();
                }
                if (title.isEmpty()) {
                    title = a.select("img").attr("alt").trim();
                }
                if (!title.isEmpty()) {
                    String poster = a.select("img").attr("data-src");
                    if (poster.isEmpty()) {
                        poster = a.select("img").attr("src");
                    }
                    out.add(new TioAnimeService.AnimeItem(slug, title, abs(poster), "Anime"));
                }
            }
        }
        return out;
    }

    public static List<TioAnimeService.AnimeItem> search(String query) {
        if (query == null || query.trim().isEmpty()) {
            return new ArrayList();
        }
        try {
            Document d = fetch("https://monoschinos.st/buscar?q=" + URLEncoder.encode(query.trim(), "UTF-8"));
            List<TioAnimeService.AnimeItem> out = new ArrayList<>();
            if (d == null) {
                return out;
            }
            Set<String> seen = new HashSet<>();
            for (Element a : d.select("a[href*='/anime/']")) {
                String slug = slugOf(a.attr("href"));
                if (!slug.isEmpty() && seen.add(slug)) {
                    String title = a.select("h3, .title").text().trim();
                    if (title.isEmpty()) {
                        title = a.attr("title").trim();
                    }
                    if (!title.isEmpty()) {
                        String poster = a.select("img").attr("data-src");
                        if (poster.isEmpty()) {
                            poster = a.select("img").attr("src");
                        }
                        out.add(new TioAnimeService.AnimeItem(slug, title, abs(poster), "Anime"));
                    }
                }
            }
            return out;
        } catch (Exception e) {
            return new ArrayList();
        }
    }

    public static TioAnimeService.AnimeInfo getAnimeInfo(String slug) {
        Document d = fetch("https://monoschinos.st/anime/" + slug);
        if (d == null) {
            return null;
        }
        TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
        info.title = d.select("h1, .anime-title").text().trim();
        if (info.title.isEmpty()) {
            info.title = slug.replace('-', ' ');
        }
        info.synopsis = d.select(".synopsis, p.description, .description").text().trim();
        info.poster = abs(d.select(".anime-poster img, .poster img, aside img").attr("data-src"));
        if (info.poster.isEmpty()) {
            info.poster = abs(d.select(".anime-poster img, .poster img, aside img").attr("src"));
        }
        info.banner = info.poster;
        for (Element g : d.select("a[href*='/genero/']")) {
            String t = g.text().trim();
            if (!t.isEmpty() && !info.genres.contains(t)) {
                info.genres.add(t);
            }
        }
        Pattern ep = Pattern.compile("/ver/" + Pattern.quote(slug) + "-(\\d+)");
        for (Element a : d.select("a[href*='/ver/']")) {
            Matcher m = ep.matcher(a.attr("href"));
            if (m.find()) {
                String n = m.group(1);
                boolean exists = false;
                for (TioAnimeService.Episode e : info.episodes) {
                    if (e.episode.equals(n)) {
                        exists = true;
                        break;
                    }
                }
                if (!exists) {
                    info.episodes.add(new TioAnimeService.Episode(n, info.poster, "Episodio " + n));
                }
            }
        }
        Collections.sort(info.episodes, new Comparator() { // from class: com.example.animestreaming.JKanimeService$$ExternalSyntheticLambda0
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return JKanimeService.lambda$getAnimeInfo$0((TioAnimeService.Episode) obj, (TioAnimeService.Episode) obj2);
            }
        });
        return info;
    }

    static /* synthetic */ int lambda$getAnimeInfo$0(TioAnimeService.Episode a, TioAnimeService.Episode b) {
        try {
            return Integer.compare(Integer.parseInt(a.episode), Integer.parseInt(b.episode));
        } catch (Exception e) {
            return a.episode.compareTo(b.episode);
        }
    }

    public static List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String slug, int episode) {
        String asString;
        String str = "name";
        String name = "server";
        String url = "url";
        List<TioAnimeService.ServerOption> out = new ArrayList<>();
        String pageUrl = "https://monoschinos.st/ver/" + slug + "-" + episode;
        PageResponse page = fetchPage(pageUrl);
        if (page == null) {
            return out;
        }
        Document d = Jsoup.parse(page.body, pageUrl);
        String csrf = d.select("meta[name=csrf-token]").attr("content");
        if (csrf.isEmpty()) {
            csrf = d.select("input[name=_token]").attr("value");
        }
        if (!csrf.isEmpty()) {
            try {
                Net.Text r = Net.postForm(pageUrl, "https://monoschinos.st/anime/" + slug, Collections.singletonMap("_token", csrf), Collections.singletonMap("X-CSRF-TOKEN", csrf));
                if (r.ok() && r.body != null && r.body.trim().startsWith("{")) {
                    JsonElement parsed = JsonParser.parseString(r.body);
                    JsonArray arr = null;
                    try {
                        if (parsed.isJsonObject()) {
                            JsonObject o = parsed.getAsJsonObject();
                            if (o.has("servers") && o.get("servers").isJsonArray()) {
                                arr = o.getAsJsonArray("servers");
                            } else if (o.has("data") && o.get("data").isJsonArray()) {
                                arr = o.getAsJsonArray("data");
                            }
                        } else if (parsed.isJsonArray()) {
                            arr = parsed.getAsJsonArray();
                        }
                        if (arr != null) {
                            for (JsonElement e : arr) {
                                if (e.isJsonObject()) {
                                    JsonObject o2 = e.getAsJsonObject();
                                    String url2 = o2.has(url) ? decode(o2.get(url).getAsString()) : "";
                                    String str2 = url;
                                    if (url2.startsWith("http")) {
                                        if (o2.has(name)) {
                                            asString = o2.get(name).getAsString();
                                        } else {
                                            asString = o2.has(str) ? o2.get(str).getAsString() : "Servidor";
                                        }
                                        String name2 = asString;
                                        String str3 = str;
                                        String str4 = name;
                                        out.add(new TioAnimeService.ServerOption(name2, url2));
                                        url = str2;
                                        str = str3;
                                        name = str4;
                                    } else {
                                        url = str2;
                                    }
                                }
                            }
                        }
                    } catch (Exception e2) {
                        Log.w("MonosChinos", "AJAX de servidores falló: " + slug, e2);
                    }
                }
            } catch (Exception e3) {
            }
        }
        if (out.isEmpty()) {
            Set<String> seen = new HashSet<>();
            for (Element el : d.select("li.server a, .servers a, a[data-player], a[data-video]")) {
                String url3 = decode(el.attr("data-player"));
                if (url3.isEmpty()) {
                    url3 = decode(el.attr("data-video"));
                }
                if (url3.isEmpty()) {
                    url3 = el.attr("href");
                }
                if (url3.startsWith("http") && seen.add(url3)) {
                    String name3 = el.text().trim();
                    if (name3.isEmpty()) {
                        name3 = "Servidor " + (out.size() + 1);
                    }
                    out.add(new TioAnimeService.ServerOption(name3, url3));
                }
            }
        }
        return out;
    }

    public static List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String slug, String episode) {
        List<TioAnimeService.DownloadItem> out = new ArrayList<>();
        Document d = fetch("https://monoschinos.st/ver/" + slug + "-" + episode);
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element a : d.select("a[href*='/download'], .downloads a")) {
            String url = abs(a.attr("href"));
            if (url.startsWith("http") && seen.add(url)) {
                String name = a.text().trim();
                if (name.isEmpty()) {
                    name = "Descarga " + (out.size() + 1);
                }
                out.add(new TioAnimeService.DownloadItem(name, url));
            }
        }
        return out;
    }

    public static List<String> getAllGenres() {
        List<String> out = new ArrayList<>();
        Document d = fetch("https://monoschinos.st/");
        if (d == null) {
            return out;
        }
        for (Element a : d.select("a[href*='/genero/']")) {
            String t = a.text().trim();
            if (!t.isEmpty() && !out.contains(t)) {
                out.add(t);
            }
        }
        return out;
    }

    public static List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
        String slug = genre != null ? Normalizer.normalize(genre, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "") : "";
        Document d = fetch("https://monoschinos.st/genero/" + slug);
        List<TioAnimeService.AnimeItem> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element a : d.select("a[href*='/anime/']")) {
            String s = slugOf(a.attr("href"));
            if (!s.isEmpty() && seen.add(s)) {
                String title = a.select("h3, .title").text().trim();
                if (title.isEmpty()) {
                    title = a.attr("title").trim();
                }
                if (!title.isEmpty()) {
                    String poster = a.select("img").attr("data-src");
                    if (poster.isEmpty()) {
                        poster = a.select("img").attr("src");
                    }
                    out.add(new TioAnimeService.AnimeItem(s, title, abs(poster), "Anime"));
                }
            }
        }
        return out;
    }
}
