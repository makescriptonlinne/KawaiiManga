package com.example.animestreaming;

import android.util.Base64;
import android.util.Log;
import androidx.media3.exoplayer.upstream.CmcdData;
import com.google.common.net.HttpHeaders;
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
import java.util.Iterator;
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
public final class AdditionalProviderService {
    public static final String[] IDS = {"animeflv", "animejara", "henaojara", "jk2anime", "animejd", "anizone", "lacartoons", "latanime", "topanimes"};

    private AdditionalProviderService() {
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code duplicated, block: B:32:0x0063  */
    private static String base(String id) {
        switch (id) {
            case "animeflv":
                return "https://animeflv.or.at";
            case "animejara":
                return "https://animejara.com";
            case "henaojara":
                return "https://ww1.henaojara.net";
            case "jk2anime":
                return "https://jkanime.net";
            case "animejd":
                return "https://animejd.lat";
            case "anizone":
                return "https://anizone.to";
            case "lacartoons":
                return "https://lacartoons.com";
            case "latanime":
                return "https://latanime.org";
            case "topanimes":
                return "https://topanimes.net";
            default:
                return "";
        }
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code duplicated, block: B:14:0x0026  */
    private static String listPath(String id) {
        switch (id) {
            case "lacartoons":
                return "/series";
            case "topanimes":
                return "/directorio";
            case "animejd":
                return "/anime";
            default:
                return "/";
        }
    }

    private static String infoPath(String id) {
        return "lacartoons".equals(id) ? "/serie/" : "/anime/";
    }

    private static String watchPath(String id) {
        return "jk2anime".equals(id) ? "/" : "/ver/";
    }

    private static Document doc(String url, String referer) {
        try {
            Net.Text t = Net.get(url, referer == null ? url : referer);
            if (t.body == null || t.body.isEmpty()) {
                return null;
            }
            return Jsoup.parse(t.body, url);
        } catch (Exception e) {
            Log.w("KawaiiProviders", "GET falló: " + url, e);
            return null;
        }
    }

    private static String body(String url, String referer) throws Exception {
        Net.Text t = Net.get(url, referer == null ? url : referer);
        if (t.code >= 400) {
            throw new Exception("HTTP " + t.code);
        }
        return t.body;
    }

    private static String abs(String site, String value) {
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
        return site + (v.startsWith("/") ? v : "/" + v);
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

    private static List<TioAnimeService.AnimeItem> parseCards(String id, Document d) {
        String selector;
        List<TioAnimeService.AnimeItem> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        String site = base(id);
        Set<String> seen = new HashSet<>();
        if ("lacartoons".equals(id)) {
            selector = "a[href*='/serie/']";
        } else {
            selector = "article a[href*='/anime/'], .animes a[href*='/anime/'], a[href*='/anime/'], a[href*='/serie/']";
        }
        for (Element a : d.select(selector)) {
            String slug = slugOf(a.attr("href"));
            if (!slug.isEmpty() && seen.add(slug)) {
                String title = a.select("h3.title, h3, .title").text().trim();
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
                    out.add(new TioAnimeService.AnimeItem(slug, title, abs(site, poster), "Anime"));
                }
            }
        }
        return out;
    }

    private static TioAnimeService.AnimeInfo parseInfo(String id, String slug, Document d) {
        String str;
        if (d == null) {
            return null;
        }
        String site = base(id);
        TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
        info.title = d.select("h1.title, .anime-info h1, h1").text().trim();
        if (info.title.isEmpty()) {
            str = slug;
            info.title = str.replace('-', ' ');
        } else {
            str = slug;
        }
        info.synopsis = d.select(".synopsis, .anime-synopsis, p.description, .description").text().trim();
        info.poster = abs(site, d.select(".anime-poster img, aside img, .poster img").attr("data-src"));
        if (info.poster.isEmpty()) {
            info.poster = abs(site, d.select(".anime-poster img, aside img, .poster img").attr("src"));
        }
        info.banner = info.poster;
        for (Element g : d.select("a[href*='/genero/'], .genres a")) {
            String t = g.text().trim();
            if (!t.isEmpty() && !info.genres.contains(t)) {
                info.genres.add(t);
            }
        }
        Pattern ep = Pattern.compile("/ver/" + Pattern.quote(str) + "-(\\d+)|/" + Pattern.quote(str) + "/(\\d+)");
        for (Element a : d.select("a[href]")) {
            String href = a.attr("href");
            Matcher m = ep.matcher(href);
            if (m.find()) {
                String n = m.group(m.group(1) == null ? 2 : 1);
                if (n != null) {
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
        }
        Collections.sort(info.episodes, new Comparator() { // from class: com.example.animestreaming.AdditionalProviderService$$ExternalSyntheticLambda0
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return AdditionalProviderService.lambda$parseInfo$0((TioAnimeService.Episode) obj, (TioAnimeService.Episode) obj2);
            }
        });
        return info;
    }

    static /* synthetic */ int lambda$parseInfo$0(TioAnimeService.Episode a, TioAnimeService.Episode b) {
        try {
            return Integer.compare(Integer.parseInt(a.episode), Integer.parseInt(b.episode));
        } catch (Exception e) {
            return a.episode.compareTo(b.episode);
        }
    }

    private static List<TioAnimeService.ServerOption> parseServers(Document d) {
        Element a;
        List<TioAnimeService.ServerOption> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element el : d.select(".servers li, ul.servers li, li.server, #video a[data-player], #video a[data-video], a[data-player], a[data-video], a[data-url], a[data-src]")) {
            String raw = el.attr("data-player");
            if (raw.isEmpty()) {
                raw = el.attr("data-video");
            }
            if (raw.isEmpty()) {
                raw = el.attr("data-url");
            }
            if (raw.isEmpty()) {
                raw = el.attr("data-src");
            }
            String url = decode(raw);
            if (url.isEmpty() && (a = el.select(CmcdData.OBJECT_TYPE_AUDIO_ONLY).first()) != null) {
                url = a.attr("href");
            }
            if (url.startsWith("http") && seen.add(url)) {
                String name = el.text().trim();
                if (name.isEmpty()) {
                    name = el.attr("data-server").trim();
                }
                if (name.isEmpty()) {
                    name = "Servidor " + (out.size() + 1);
                }
                out.add(new TioAnimeService.ServerOption(name, url));
            }
        }
        return out;
    }

    private static List<TioAnimeService.DownloadItem> parseDownloads(String site, Document d) {
        List<TioAnimeService.DownloadItem> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element a : d.select("a[href*='/download'], .downloads a, .download a")) {
            String url = abs(site, a.attr("href"));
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

    public static List<TioAnimeService.AnimeItem> latest(String id) {
        String site = base(id);
        return site.isEmpty() ? new ArrayList() : parseCards(id, doc(site + listPath(id), site + "/"));
    }

    public static List<TioAnimeService.AnimeItem> search(String id, String query) {
        String site = base(id);
        if (site.isEmpty() || query == null || query.trim().isEmpty()) {
            return new ArrayList();
        }
        try {
            return parseCards(id, doc(site + "/buscar?q=" + URLEncoder.encode(query.trim(), "UTF-8"), site + "/"));
        } catch (Exception e) {
            return new ArrayList();
        }
    }

    public static TioAnimeService.AnimeInfo info(String id, String slug) {
        String site = base(id);
        if (site.isEmpty() || slug == null || slug.isEmpty()) {
            return null;
        }
        return "jk2anime".equals(id) ? jk2Info(slug) : parseInfo(id, slug, doc(site + infoPath(id) + slug, site + "/"));
    }

    public static List<TioAnimeService.ServerOption> servers(String id, String slug, int episode) {
        String site = base(id);
        if (site.isEmpty() || slug == null) {
            return new ArrayList();
        }
        if ("jk2anime".equals(id)) {
            return jk2Servers(slug, episode);
        }
        if ("henaojara".equals(id)) {
            return henaoServers(site, slug, episode);
        }
        Document d = doc(site + watchPath(id) + slug + "-" + episode, site + "/" + infoPath(id) + slug);
        List<TioAnimeService.ServerOption> out = parseServers(d);
        return out.isEmpty() ? parseServers(doc(site + "/" + slug + "/" + episode, site + "/")) : out;
    }

    public static List<TioAnimeService.DownloadItem> downloads(String id, String slug, String episode) {
        String site = base(id);
        if (site.isEmpty() || slug == null) {
            return new ArrayList();
        }
        Document d = doc(site + watchPath(id) + slug + "-" + episode, site + "/");
        return parseDownloads(site, d);
    }

    public static List<String> genres(String id) {
        String site = base(id);
        List<String> out = new ArrayList<>();
        Document d = doc(site + listPath(id), site + "/");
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

    public static List<TioAnimeService.AnimeItem> byGenre(String id, String genre) {
        String site = base(id);
        if (site.isEmpty() || genre == null) {
            return new ArrayList();
        }
        String slug = Normalizer.normalize(genre, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        return parseCards(id, doc(site + "/genero/" + slug, site + "/"));
    }

    private static TioAnimeService.AnimeInfo jk2Info(String slug) {
        String pageUrl = "https://jkanime.net/" + slug + "/";
        try {
            Document d = Jsoup.parse(body(pageUrl, "https://jkanime.net/"), pageUrl);
            TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
            info.title = d.select("h1.title, h1").text().trim();
            if (info.title.isEmpty()) {
                info.title = slug.replace('-', ' ');
            }
            info.synopsis = d.select(".anime-synopsis, p.synopsis, .description").text().trim();
            info.poster = abs("https://jkanime.net", d.select(".anime-poster img, .poster img").attr("data-src"));
            if (info.poster.isEmpty()) {
                info.poster = abs("https://jkanime.net", d.select(".anime-poster img, .poster img").attr("src"));
            }
            info.banner = info.poster;
            Matcher m = Pattern.compile("(?:Episodios|Episodes)\\s*:?\\s*</?[^>]*>?\\s*(\\d{1,4})", 2).matcher(d.html());
            int total = m.find() ? Math.max(1, Integer.parseInt(m.group(1))) : 1;
            Matcher alt = Pattern.compile("var\\s+totalEpisodes\\s*=\\s*(\\d{1,4})").matcher(d.html());
            if (alt.find()) {
                total = Math.max(1, Integer.parseInt(alt.group(1)));
            }
            for (int i = 1; i <= total; i++) {
                info.episodes.add(new TioAnimeService.Episode(String.valueOf(i), info.poster, "Episodio " + i));
            }
            return info;
        } catch (Exception e) {
            Log.w("KawaiiProviders", "jk2 info falló: " + slug, e);
            return null;
        }
    }

    private static List<TioAnimeService.ServerOption> jk2Servers(String slug, int episode) {
        String asString;
        String str = "server";
        String str2 = "url";
        String str3 = "remote";
        List<TioAnimeService.ServerOption> out = new ArrayList<>();
        try {
            String pageUrl = "https://jkanime.net/" + slug + "/" + episode + "/";
            Document d = Jsoup.parse(body(pageUrl, "https://jkanime.net/"), pageUrl);
            String csrf = d.select("meta[name=csrf-token]").attr("content");
            String animeId = d.select("input#anime_id, input[name=anime_id]").attr("value");
            if (animeId.isEmpty()) {
                Matcher m = Pattern.compile("/ajax/episodes/(\\d+)/").matcher(d.html());
                if (m.find()) {
                    animeId = m.group(1);
                }
            }
            if (!animeId.isEmpty()) {
                Map<String, String> headers = new LinkedHashMap<>();
                if (!csrf.isEmpty()) {
                    headers.put("X-CSRF-TOKEN", csrf);
                }
                Net.Text r = Net.postForm("https://jkanime.net/ajax/links/" + animeId + "/" + episode, pageUrl, Collections.emptyMap(), headers);
                if (r.ok()) {
                    JsonElement parsed = JsonParser.parseString(r.body);
                    if (parsed.isJsonArray()) {
                        for (JsonElement e : parsed.getAsJsonArray()) {
                            JsonObject o = e.getAsJsonObject();
                            if (o.has(str3)) {
                                asString = o.get(str3).getAsString();
                            } else {
                                asString = o.has(str2) ? o.get(str2).getAsString() : "";
                            }
                            String url = asString;
                            str2 = str2;
                            str3 = str3;
                            if (url.startsWith("http")) {
                                String name = o.has(str) ? o.get(str).getAsString() : "Servidor";
                                out.add(new TioAnimeService.ServerOption(name, url));
                                str = str;
                            }
                        }
                    }
                }
            }
            return out.isEmpty() ? parseServers(d) : out;
        } catch (Exception e2) {
            Log.w("KawaiiProviders", "jk2 servers falló: " + slug, e2);
            return out;
        }
    }

    private static List<TioAnimeService.ServerOption> henaoServers(String site, String slug, int episode) {
        Document d;
        List<TioAnimeService.ServerOption> out = new ArrayList();
        String pageUrl = site + "/ver/" + slug + "-" + episode;
        try {
            Document d2 = doc(pageUrl, site + "/");
            if (d2 == null) {
                return out;
            }
            out = parseServers(d2);
            if (!out.isEmpty()) {
                return out;
            }
            String token = d2.select("input[name=i], #i").attr("value");
            if (token.isEmpty()) {
                Matcher m = Pattern.compile("name=[\"']i[\"']\\s+value=[\"']([^\"']+)").matcher(d2.html());
                if (m.find()) {
                    token = m.group(1);
                }
            }
            if (token.isEmpty()) {
                return out;
            }
            final String tokenValue = token;
            Net.Text r = Net.postForm(site + "/hj", pageUrl, new LinkedHashMap<String, String>() { // from class: com.example.animestreaming.AdditionalProviderService.1
                {
                    put("acc", "opt");
                    put(CmcdData.OBJECT_TYPE_INIT_SEGMENT, tokenValue);
                }
            }, Collections.singletonMap(HttpHeaders.X_REQUESTED_WITH, "XMLHttpRequest"));
            if (!r.ok()) {
                return out;
            }
            Document sd = Jsoup.parse(r.body);
            for (TioAnimeService.ServerOption s : parseServers(sd)) {
                boolean dup = false;
                Iterator<TioAnimeService.ServerOption> it = out.iterator();
                while (true) {
                    if (!it.hasNext()) {
                        d = d2;
                        break;
                    }
                    TioAnimeService.ServerOption o = it.next();
                    d = d2;
                    if (o.url.equals(s.url)) {
                        dup = true;
                        break;
                    }
                    d2 = d;
                }
                if (!dup) {
                    out.add(s);
                }
                d2 = d;
            }
        } catch (Exception e) {
            Log.w("KawaiiProviders", "henao servers falló: " + slug, e);
        }
        return out;
    }
}
