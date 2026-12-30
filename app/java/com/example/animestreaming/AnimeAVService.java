package com.example.animestreaming;

import android.util.Base64;
import android.util.Log;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;

/* JADX INFO: loaded from: classes3.dex */
public final class AnimeAVService {
    private static final String BASE_URL = "https://animeav1.com";

    private AnimeAVService() {
    }

    private static String fetch(String url) throws Exception {
        Net.Text t = Net.get(url, "https://animeav1.com/");
        if (t.code >= 400) {
            throw new Exception("HTTP " + t.code);
        }
        return t.body;
    }

    private static Document doc(String url) {
        try {
            String body = fetch(url);
            if (body == null || body.isEmpty()) {
                return null;
            }
            return Jsoup.parse(body, url);
        } catch (Exception e) {
            Log.w("AnimeAV", "GET falló: " + url, e);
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
        return BASE_URL + (v.startsWith("/") ? v : "/" + v);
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

    private static List<TioAnimeService.AnimeItem> parseCards(Document d) {
        List<TioAnimeService.AnimeItem> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element a : d.select("a[href*='/media/'], a[href*='/anime/']")) {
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

    public static List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
        return parseCards(doc("https://animeav1.com/"));
    }

    public static List<TioAnimeService.AnimeItem> search(String query) {
        if (query == null || query.trim().isEmpty()) {
            return new ArrayList();
        }
        try {
            return parseCards(doc("https://animeav1.com/buscar?q=" + URLEncoder.encode(query.trim(), "UTF-8")));
        } catch (Exception e) {
            return new ArrayList();
        }
    }

    public static TioAnimeService.AnimeInfo getAnimeInfo(String slug) {
        Document d = doc("https://animeav1.com/media/" + slug);
        if (d == null) {
            d = doc("https://animeav1.com/anime/" + slug);
        }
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
        Pattern ep = Pattern.compile("/(?:capitulo|ver)/" + Pattern.quote(slug) + "-(\\d+)");
        for (Element a : d.select("a[href]")) {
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
        Collections.sort(info.episodes, new Comparator() { // from class: com.example.animestreaming.AnimeAVService$$ExternalSyntheticLambda0
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return AnimeAVService.lambda$getAnimeInfo$0((TioAnimeService.Episode) obj, (TioAnimeService.Episode) obj2);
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

    private static List<TioAnimeService.ServerOption> parseServers(Document d) {
        List<TioAnimeService.ServerOption> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element el : d.select("li.server a, .servers a, a[data-player], a[data-video], a[data-url]")) {
            String url = decode(el.attr("data-player"));
            if (url.isEmpty()) {
                url = decode(el.attr("data-video"));
            }
            if (url.isEmpty()) {
                url = decode(el.attr("data-url"));
            }
            if (url.isEmpty()) {
                url = el.attr("href");
            }
            if (url.startsWith("http") && seen.add(url)) {
                String name = el.text().trim();
                if (name.isEmpty()) {
                    name = "Servidor " + (out.size() + 1);
                }
                out.add(new TioAnimeService.ServerOption(name, url));
            }
        }
        return out;
    }

    public static List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String slug, int episode) {
        List<TioAnimeService.ServerOption> out = parseServers(doc("https://animeav1.com/capitulo/" + slug + "-" + episode));
        return out.isEmpty() ? parseServers(doc("https://animeav1.com/ver/" + slug + "-" + episode)) : out;
    }

    public static List<TioAnimeService.ServerOption> getAnimeAvIoEpisodeServers(String slug, int episode) {
        return getAnimeEpisodeServers(slug, episode);
    }

    public static List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String slug, String episode) {
        List<TioAnimeService.DownloadItem> out = new ArrayList<>();
        Document d = doc("https://animeav1.com/capitulo/" + slug + "-" + episode);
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
        Document d = doc("https://animeav1.com/");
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
        return parseCards(doc("https://animeav1.com/genero/" + slug));
    }
}
