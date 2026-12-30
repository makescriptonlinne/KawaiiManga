package com.example.animestreaming;

import android.util.Base64;
import android.util.Log;
import androidx.media3.exoplayer.upstream.CmcdData;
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
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;

/* JADX INFO: loaded from: classes3.dex */
public final class TioAnimeService {
    private static final String BASE_URL = "https://tioanime.com";

    public static final class AnimeInfo {
        public String title = "";
        public String poster = "";
        public String banner = "";
        public String synopsis = "";
        public final List<String> genres = new ArrayList();
        public final List<Episode> episodes = new ArrayList();
    }

    public static final class AnimeItem {
        public final String id;
        public final String poster;
        public final String title;
        public final String type;

        public AnimeItem(String id, String title, String poster, String type) {
            this.id = id == null ? "" : id;
            this.title = title == null ? "" : title;
            this.poster = poster == null ? "" : poster;
            this.type = type != null ? type : "";
        }
    }

    public static final class Episode {
        public final String episode;
        public final String poster;
        public final String title;

        public Episode(String episode, String poster, String title) {
            this.episode = episode == null ? "" : episode;
            this.poster = poster == null ? "" : poster;
            this.title = title != null ? title : "";
        }
    }

    public static final class ServerOption {
        public boolean browserOnly;
        public final String server;
        public final String url;

        public ServerOption(String server, String url) {
            this.server = server == null ? "" : server;
            this.url = url != null ? url : "";
        }

        public ServerOption(String server, String url, boolean browserOnly) {
            this(server, url);
            this.browserOnly = browserOnly;
        }
    }

    public static final class DownloadItem {
        public final String server;
        public final String url;

        public DownloadItem(String server, String url) {
            this.server = server == null ? "" : server;
            this.url = url != null ? url : "";
        }
    }

    private TioAnimeService() {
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

    private static Document doc(String url) {
        try {
            return Net.doc(url, "https://tioanime.com/");
        } catch (Exception e) {
            Log.w("TioAnime", "GET " + url, e);
            return null;
        }
    }

    private static String slugFromHref(String href) {
        if (href == null) {
            return "";
        }
        String clean = href.split("\\?")[0].replaceAll("/$", "");
        String[] p = clean.split("/");
        return p.length != 0 ? p[p.length - 1] : "";
    }

    private static List<AnimeItem> parseCards(Document d) {
        List<AnimeItem> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element a : d.select("article.anime a.anime, .animes a.anime, a[href*='/anime/']")) {
            String slug = slugFromHref(a.attr("href"));
            if (!slug.isEmpty() && seen.add(slug)) {
                String title = a.select("h3.title, h3").text().trim();
                if (title.isEmpty()) {
                    title = a.attr("title").trim();
                }
                String poster = a.select("img").attr("data-src");
                if (poster.isEmpty()) {
                    poster = a.select("img").attr("src");
                }
                if (!title.isEmpty()) {
                    out.add(new AnimeItem(slug, title, abs(poster), "Anime"));
                }
            }
        }
        return out;
    }

    public static List<AnimeItem> latestEpisodesAdded() {
        return parseCards(doc("https://tioanime.com/directorio"));
    }

    public static List<AnimeItem> search(String query) {
        if (query == null || query.trim().isEmpty()) {
            return new ArrayList();
        }
        try {
            return parseCards(doc("https://tioanime.com/buscar?q=" + URLEncoder.encode(query.trim(), "UTF-8")));
        } catch (Exception e) {
            return new ArrayList();
        }
    }

    public static AnimeInfo getAnimeInfo(String slug) {
        Document d = doc("https://tioanime.com/anime/" + slug);
        if (d == null) {
            return null;
        }
        AnimeInfo info = new AnimeInfo();
        info.title = d.select("h1.title, .anime-info h1, h1").text().trim();
        if (info.title.isEmpty()) {
            info.title = slug.replace('-', ' ');
        }
        info.synopsis = d.select(".anime-synopsis, p.synopsis, .description").text().trim();
        info.poster = abs(d.select(".anime-poster img, aside img, img.anime-poster").attr("data-src"));
        if (info.poster.isEmpty()) {
            info.poster = abs(d.select(".anime-poster img, aside img").attr("src"));
        }
        info.banner = info.poster;
        for (Element g : d.select(".anime-genres a, a[href*='/genero/']")) {
            String t = g.text().trim();
            if (!t.isEmpty() && !info.genres.contains(t)) {
                info.genres.add(t);
            }
        }
        for (Element a : d.select("a[href*='/ver/" + slug + "-']")) {
            Matcher m = Pattern.compile("/ver/" + Pattern.quote(slug) + "-(\\d+)").matcher(a.attr("href"));
            if (m.find()) {
                String n = m.group(1);
                boolean exists = false;
                for (Episode e : info.episodes) {
                    if (e.episode.equals(n)) {
                        exists = true;
                        break;
                    }
                }
                if (!exists) {
                    info.episodes.add(new Episode(n, info.poster, "Episodio " + n));
                }
            }
        }
        Collections.sort(info.episodes, new Comparator() { // from class: com.example.animestreaming.TioAnimeService$$ExternalSyntheticLambda0
            @Override // java.util.Comparator
            public final int compare(Object obj, Object obj2) {
                return TioAnimeService.lambda$getAnimeInfo$0((TioAnimeService.Episode) obj, (TioAnimeService.Episode) obj2);
            }
        });
        return info;
    }

    static /* synthetic */ int lambda$getAnimeInfo$0(Episode a, Episode b) {
        try {
            return Integer.compare(Integer.parseInt(a.episode), Integer.parseInt(b.episode));
        } catch (Exception e) {
            return a.episode.compareTo(b.episode);
        }
    }

    public static List<ServerOption> getAnimeEpisodeServers(String slug, int episode) {
        Element a;
        Document d = doc("https://tioanime.com/ver/" + slug + "-" + episode);
        List<ServerOption> out = new ArrayList<>();
        if (d == null) {
            return out;
        }
        Set<String> seen = new HashSet<>();
        for (Element li : d.select("ul.servers li, .servers li, .play-video[data-player]")) {
            String raw = li.attr("data-player");
            if (raw.isEmpty()) {
                raw = li.attr("data-url");
            }
            String url = decode(raw);
            if (url.isEmpty() && (a = li.select(CmcdData.OBJECT_TYPE_AUDIO_ONLY).first()) != null) {
                url = abs(a.attr("href"));
            }
            if (url.startsWith("http") && seen.add(url)) {
                String name = li.text().trim();
                if (name.isEmpty()) {
                    name = li.attr("data-server").trim();
                }
                if (name.isEmpty()) {
                    name = "Servidor " + (out.size() + 1);
                }
                out.add(new ServerOption(name, url));
            }
        }
        return out;
    }

    private static String decode(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }
        String v = raw.trim().replace("&quot;", "\"").replace("&#x2F;", "/");
        try {
            String s = new String(Base64.decode(v, 0), StandardCharsets.UTF_8).trim();
            if (s.startsWith("http")) {
                return s;
            }
        } catch (Exception e) {
        }
        return v.startsWith("http") ? v : "";
    }

    public static List<String> getAllGenres() {
        Document d = doc("https://tioanime.com/directorio");
        List<String> out = new ArrayList<>();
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

    public static List<AnimeItem> getAnimesByGenre(String genre) {
        String slug = genre != null ? Normalizer.normalize(genre, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "") : "";
        return parseCards(doc("https://tioanime.com/genero/" + slug));
    }
}
