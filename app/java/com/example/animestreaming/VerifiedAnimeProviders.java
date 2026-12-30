package com.example.animestreaming;

import androidx.media3.exoplayer.upstream.CmcdData;
import androidx.media3.extractor.AacUtil;
import com.google.common.net.HttpHeaders;
import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jsoup.Connection;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;

/* JADX INFO: loaded from: classes3.dex */
public final class VerifiedAnimeProviders {
    private static final long INDEX_CACHE_MS = 300000;
    private static final String UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
    private static volatile JsonArray animeJdIndex;
    private static volatile long animeJdIndexAt;
    private static final Gson GSON = new Gson();
    private static final Pattern INTEGER = Pattern.compile("(?<!\\d)(\\d{1,4})(?!\\d)");

    private VerifiedAnimeProviders() {
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static Document page(String url, String referer) throws IOException {
        Connection.Response response = Jsoup.connect(url).userAgent(UA).referrer((referer == null || referer.isEmpty()) ? url : referer).header(HttpHeaders.ACCEPT_LANGUAGE, "es-ES,es;q=0.9,en;q=0.7").header(HttpHeaders.ACCEPT, "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8").timeout(AacUtil.AAC_HE_V1_MAX_RATE_BYTES_PER_SECOND).ignoreHttpErrors(true).execute();
        if (response.statusCode() >= 400) {
            throw new IOException("HTTP " + response.statusCode() + " al consultar la fuente");
        }
        return response.parse();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String json(String url, String referer) throws IOException {
        Connection.Response response = Jsoup.connect(url).userAgent(UA).referrer((referer == null || referer.isEmpty()) ? url : referer).header(HttpHeaders.ACCEPT, "application/json,text/plain,*/*").timeout(30000).maxBodySize(0).ignoreContentType(true).ignoreHttpErrors(true).execute();
        if (response.statusCode() >= 400) {
            throw new IOException("HTTP " + response.statusCode() + " al consultar el catálogo JSON");
        }
        return response.body();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String encode(String value) {
        try {
            return URLEncoder.encode(value == null ? "" : value, "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String text(JsonObject object, String... keys) {
        if (object == null) {
            return "";
        }
        for (String key : keys) {
            JsonElement value = object.get(key);
            if (value != null && !value.isJsonNull() && !value.isJsonArray() && !value.isJsonObject()) {
                try {
                    String result = value.getAsString().trim();
                    if (!result.isEmpty() && !"null".equalsIgnoreCase(result)) {
                        return result;
                    }
                } catch (Exception e) {
                }
            }
        }
        return "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static JsonObject object(JsonElement element) {
        if (element == null || !element.isJsonObject()) {
            return null;
        }
        return element.getAsJsonObject();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static JsonArray array(JsonObject object, String... keys) {
        if (object == null) {
            return new JsonArray();
        }
        for (String key : keys) {
            JsonElement value = object.get(key);
            if (value != null && value.isJsonArray()) {
                return value.getAsJsonArray();
            }
        }
        return new JsonArray();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static JsonArray parseArray(String text) {
        if (text == null || text.isEmpty()) {
            return new JsonArray();
        }
        try {
            JsonElement parsed = (JsonElement) GSON.fromJson(text, JsonElement.class);
            return (parsed == null || !parsed.isJsonArray()) ? new JsonArray() : parsed.getAsJsonArray();
        } catch (Exception e) {
            return new JsonArray();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String scriptArray(Document doc, String variable) {
        if (doc == null) {
            return "";
        }
        Pattern assignment = Pattern.compile("\\bvar\\s+" + Pattern.quote(variable) + "\\s*=");
        for (Element script : doc.select("script")) {
            String source = script.data() + "\n" + script.html();
            Matcher matcher = assignment.matcher(source);
            if (matcher.find()) {
                int start = matcher.end();
                while (start < source.length() && Character.isWhitespace(source.charAt(start))) {
                    start++;
                }
                if (start < source.length() && source.charAt(start) == '[') {
                    int depth = 0;
                    char quote = 0;
                    boolean escaped = false;
                    for (int i = start; i < source.length(); i++) {
                        char c = source.charAt(i);
                        if (quote != 0) {
                            if (escaped) {
                                escaped = false;
                            } else if (c == '\\') {
                                escaped = true;
                            } else if (c == quote) {
                                quote = 0;
                            }
                        } else if (c == '\'' || c == '\"' || c == '`') {
                            quote = c;
                        } else if (c == '[') {
                            depth++;
                        } else if (c == ']' && (depth = depth - 1) == 0) {
                            return source.substring(start, i + 1);
                        }
                    }
                }
            }
        }
        return "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static int intValue(JsonElement value) {
        if (value == null || value.isJsonNull()) {
            return -1;
        }
        try {
            String raw = value.getAsString().trim();
            if (!raw.matches("\\d{1,4}")) {
                return -1;
            }
            return Integer.parseInt(raw);
        } catch (Exception e) {
            return -1;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String normalized(String value) {
        return value == null ? "" : Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "").trim();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String abs(Element element, String attribute) {
        if (element == null) {
            return "";
        }
        String value = element.absUrl(attribute);
        if (value.isEmpty()) {
            value = element.attr(attribute).trim();
        }
        if (value.startsWith("//")) {
            value = "https:" + value;
        }
        return safeHttpUrl(value) ? value : "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String imageUrl(Element root) {
        if (root == null) {
            return "";
        }
        for (Element image : root.select("img")) {
            String[] strArr = {"data-src", "data-lazy-src", "data-original", "src"};
            for (int i = 0; i < 4; i++) {
                String attr = strArr[i];
                String value = abs(image, attr);
                if (!value.isEmpty()) {
                    return value;
                }
            }
        }
        return "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static boolean safeHttpUrl(String value) {
        if (value == null || value.trim().isEmpty() || value.matches(".*\\s+.*")) {
            return false;
        }
        try {
            URI uri = new URI(value.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if ((!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) || host == null || uri.getUserInfo() != null) {
                return false;
            }
            String lowerHost = host.toLowerCase(Locale.ROOT);
            return (lowerHost.equals("localhost") || lowerHost.endsWith(".localhost") || lowerHost.equals("127.0.0.1") || lowerHost.equals("::1")) ? false : true;
        } catch (Exception e) {
            return false;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static boolean hostIs(String value, String domain) {
        try {
            URI uri = new URI(value);
            String host = uri.getHost();
            if (!safeHttpUrl(value) || host == null) {
                return false;
            }
            return host.equalsIgnoreCase(domain) || host.toLowerCase(Locale.ROOT).endsWith(new StringBuilder().append(".").append(domain.toLowerCase(Locale.ROOT)).toString());
        } catch (Exception e) {
            return false;
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String path(String url) {
        try {
            return new URI(url).getPath();
        } catch (Exception e) {
            return "";
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String meta(Document doc, String selector) {
        Element element = doc.selectFirst(selector);
        return element == null ? "" : element.attr("content").trim();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String title(Document doc, String... selectors) {
        for (String selector : selectors) {
            Element element = doc.selectFirst(selector);
            if (element != null && !element.text().trim().isEmpty()) {
                return element.text().trim();
            }
        }
        return "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static String episodeNumber(String text) {
        if (text == null) {
            return "";
        }
        Matcher matcher = INTEGER.matcher(text);
        return matcher.find() ? matcher.group(1) : "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static void sortEpisodes(List<TioAnimeService.Episode> episodes) {
        Collections.sort(episodes, new Comparator<TioAnimeService.Episode>() { // from class: com.example.animestreaming.VerifiedAnimeProviders.1
            @Override // java.util.Comparator
            public int compare(TioAnimeService.Episode left, TioAnimeService.Episode right) {
                return Integer.compare(Integer.parseInt(left.episode), Integer.parseInt(right.episode));
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static TioAnimeService.ServerOption browserOption(String name, String url) {
        if (safeHttpUrl(url)) {
            return new TioAnimeService.ServerOption(name, url, true);
        }
        return null;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static boolean hasOption(List<TioAnimeService.ServerOption> options, String url) {
        for (TioAnimeService.ServerOption option : options) {
            if (option != null && url.equals(option.url)) {
                return true;
            }
        }
        return false;
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static List<TioAnimeService.DownloadItem> noDownloads() {
        return Collections.emptyList();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static List<String> noGenres() {
        return Collections.emptyList();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public static IllegalStateException providerFailure(String provider, String action, Exception cause) {
        String detail = cause == null ? "" : cause.getMessage();
        if (detail == null || detail.trim().isEmpty()) {
            detail = cause == null ? "" : cause.getClass().getSimpleName();
        }
        return new IllegalStateException(provider + ": " + action + (detail.isEmpty() ? "" : " (" + detail + ")"), cause);
    }

    public static final class AnimeJD implements AnimeProvider {
        private static final String BASE = "https://animejd.lat";
        private static final String INDEX = "https://animejd.lat/catalog/v1/index.json";

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "animejd";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "AnimeJD";
        }

        private JsonArray index() throws IOException {
            long now = System.currentTimeMillis();
            JsonArray cached = VerifiedAnimeProviders.animeJdIndex;
            if (cached != null && now - VerifiedAnimeProviders.animeJdIndexAt < 300000) {
                return cached;
            }
            synchronized (AnimeJD.class) {
                long now2 = System.currentTimeMillis();
                if (VerifiedAnimeProviders.animeJdIndex != null && now2 - VerifiedAnimeProviders.animeJdIndexAt < 300000) {
                    return VerifiedAnimeProviders.animeJdIndex;
                }
                try {
                    JsonElement parsed = (JsonElement) VerifiedAnimeProviders.GSON.fromJson(VerifiedAnimeProviders.json(INDEX, "https://animejd.lat/"), JsonElement.class);
                    if (parsed == null) {
                        throw new IOException("Índice público de AnimeJD vacío");
                    }
                    JsonArray rows = parsed.isJsonArray() ? parsed.getAsJsonArray() : VerifiedAnimeProviders.array(VerifiedAnimeProviders.object(parsed), "animes", "catalogo", "items", "data");
                    if (rows.size() == 0) {
                        throw new IOException("El índice público de AnimeJD no contiene títulos");
                    }
                    VerifiedAnimeProviders.animeJdIndex = rows;
                    VerifiedAnimeProviders.animeJdIndexAt = now2;
                    return rows;
                } catch (Exception e) {
                    throw new IOException("No se pudo leer el índice público de AnimeJD", e);
                }
            }
        }

        private JsonObject detail(String slug) throws IOException {
            if (slug == null || !slug.matches("[A-Za-z0-9_-]{1,140}")) {
                throw new IOException("Identificador de AnimeJD no válido");
            }
            try {
                JsonElement parsed = (JsonElement) VerifiedAnimeProviders.GSON.fromJson(VerifiedAnimeProviders.json("https://animejd.lat/catalog/v1/animes/" + slug + ".json", "https://animejd.lat/"), JsonElement.class);
                JsonObject result = VerifiedAnimeProviders.object(parsed);
                if (result != null && result.has("anime") && result.get("anime").isJsonObject()) {
                    result = result.getAsJsonObject("anime");
                }
                if (result == null) {
                    throw new IOException("Ficha JSON de AnimeJD vacía");
                }
                return result;
            } catch (Exception e) {
                throw new IOException("No se pudo leer la ficha JSON de AnimeJD", e);
            }
        }

        private TioAnimeService.AnimeItem item(JsonObject row) {
            String slug = VerifiedAnimeProviders.text(row, "slug", "id");
            String name = VerifiedAnimeProviders.text(row, "titulo", "title", "name");
            if (slug.isEmpty() || name.isEmpty()) {
                return null;
            }
            return new TioAnimeService.AnimeItem(slug, name, VerifiedAnimeProviders.text(row, "image_url", "poster", "cover_image"), VerifiedAnimeProviders.text(row, "latest_chapter", "latest_episode", "ultimo_capitulo"));
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            List<TioAnimeService.AnimeItem> result = new ArrayList<>();
            try {
                for (JsonElement element : index()) {
                    TioAnimeService.AnimeItem item = item(VerifiedAnimeProviders.object(element));
                    if (item != null) {
                        result.add(item);
                    }
                    if (result.size() >= 80) {
                        break;
                    }
                }
                return result;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AnimeJD", "No se pudo cargar el catálogo público", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            List<TioAnimeService.AnimeItem> result = new ArrayList<>();
            String needle = VerifiedAnimeProviders.normalized(query);
            if (needle.isEmpty()) {
                return result;
            }
            try {
                for (JsonElement element : index()) {
                    JsonObject row = VerifiedAnimeProviders.object(element);
                    TioAnimeService.AnimeItem item = item(row);
                    if (item != null && (VerifiedAnimeProviders.normalized(item.title).contains(needle) || VerifiedAnimeProviders.normalized(item.id).contains(needle))) {
                        result.add(item);
                    }
                    if (result.size() >= 80) {
                        break;
                    }
                }
                return result;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AnimeJD", "No se pudo consultar la búsqueda", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                JsonObject row = detail(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                info.title = VerifiedAnimeProviders.text(row, "titulo", "title", "name");
                info.synopsis = VerifiedAnimeProviders.text(row, "descripcion", "description", "sinopsis");
                info.poster = VerifiedAnimeProviders.text(row, "image_url", "poster", "cover_image");
                info.banner = VerifiedAnimeProviders.text(row, "banner_image", "banner");
                JsonArray genres = VerifiedAnimeProviders.array(row, "generos", "genres");
                for (JsonElement genre : genres) {
                    if (!genre.isJsonNull() && !genre.isJsonObject() && !genre.isJsonArray()) {
                        String value = genre.getAsString().trim();
                        if (!value.isEmpty() && !info.genres.contains(value)) {
                            info.genres.add(value);
                        }
                    }
                }
                Map<Integer, TioAnimeService.Episode> byNumber = new LinkedHashMap<>();
                for (JsonElement element : VerifiedAnimeProviders.array(row, "capitulos", "chapters", "episodes")) {
                    JsonObject chapter = VerifiedAnimeProviders.object(element);
                    if (chapter != null) {
                        int number = VerifiedAnimeProviders.intValue(chapter.get("chapter_number"));
                        if (number < 0) {
                            number = VerifiedAnimeProviders.intValue(chapter.get("episode_number"));
                        }
                        if (number >= 0 && !byNumber.containsKey(Integer.valueOf(number))) {
                            String poster = VerifiedAnimeProviders.text(chapter, "cover_image", "image_url");
                            byNumber.put(Integer.valueOf(number), new TioAnimeService.Episode(String.valueOf(number), poster, "Episodio " + number));
                        }
                    }
                }
                List<TioAnimeService.Episode> episodes = new ArrayList<>(byNumber.values());
                VerifiedAnimeProviders.sortEpisodes(episodes);
                info.episodes.addAll(episodes);
                return info;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AnimeJD", "No se pudo cargar la ficha pública", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            List<TioAnimeService.ServerOption> result = new ArrayList<>();
            if (episode < 0) {
                return result;
            }
            try {
                JsonObject row = detail(id);
                for (JsonElement element : VerifiedAnimeProviders.array(row, "capitulos", "chapters", "episodes")) {
                    JsonObject chapter = VerifiedAnimeProviders.object(element);
                    if (chapter != null) {
                        int number = VerifiedAnimeProviders.intValue(chapter.get("chapter_number"));
                        if (number < 0) {
                            number = VerifiedAnimeProviders.intValue(chapter.get("episode_number"));
                        }
                        if (number == episode) {
                            String embed = VerifiedAnimeProviders.text(chapter, "embed_url");
                            if (VerifiedAnimeProviders.safeHttpUrl(embed)) {
                                String name = VerifiedAnimeProviders.text(chapter, "server_name", "server", "servidor");
                                TioAnimeService.ServerOption option = VerifiedAnimeProviders.browserOption(name.isEmpty() ? "Embed AnimeJD" : name, embed);
                                if (option != null && !VerifiedAnimeProviders.hasOption(result, option.url)) {
                                    result.add(option);
                                }
                                if (result.size() >= 10) {
                                    break;
                                }
                            }
                        }
                    }
                }
                return result;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AnimeJD", "No se pudieron cargar los enlaces del episodio", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String episode) {
            return VerifiedAnimeProviders.noDownloads();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<String> getAllGenres() {
            Set<String> result = new LinkedHashSet<>();
            try {
                for (JsonElement element : index()) {
                    JsonObject row = VerifiedAnimeProviders.object(element);
                    for (JsonElement genre : VerifiedAnimeProviders.array(row, "generos", "genres")) {
                        if (!genre.isJsonNull() && !genre.isJsonObject() && !genre.isJsonArray()) {
                            String value = genre.getAsString().trim();
                            if (value.isEmpty()) {
                                continue;
                            } else {
                                result.add(value);
                            }
                        }
                    }
                }
            } catch (Exception e) {
            }
            return new ArrayList(result);
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
            List<TioAnimeService.AnimeItem> result = new ArrayList<>();
            String expected = VerifiedAnimeProviders.normalized(genre);
            if (expected.isEmpty()) {
                return result;
            }
            try {
                for (JsonElement element : index()) {
                    JsonObject row = VerifiedAnimeProviders.object(element);
                    boolean matched = false;
                    for (JsonElement value : VerifiedAnimeProviders.array(row, "generos", "genres")) {
                        if (!value.isJsonNull() && !value.isJsonObject() && !value.isJsonArray() && VerifiedAnimeProviders.normalized(value.getAsString()).equals(expected)) {
                            matched = true;
                        }
                    }
                    TioAnimeService.AnimeItem item = item(row);
                    if (matched && item != null) {
                        result.add(item);
                    }
                    if (result.size() >= 80) {
                        break;
                    }
                }
            } catch (Exception e) {
            }
            return result;
        }
    }

    public static final class AnimeFLVOne implements AnimeProvider {
        private static final String BASE = "https://vww.animeflv.one";

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "animeflvone";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "AnimeFLVOne";
        }

        private List<TioAnimeService.AnimeItem> cards(String url) throws IOException {
            Document doc = VerifiedAnimeProviders.page(url, "https://vww.animeflv.one/");
            List<TioAnimeService.AnimeItem> result = new ArrayList<>();
            Set<String> seen = new LinkedHashSet<>();
            for (Element article : doc.select(".ul.x6 article.li, article.li")) {
                Element link = article.selectFirst("a[href*=/anime/]");
                if (link != null) {
                    String href = VerifiedAnimeProviders.abs(link, "href");
                    if (VerifiedAnimeProviders.hostIs(href, "animeflv.one")) {
                        Matcher matcher = Pattern.compile("^/anime/([^/?#]+)/?$").matcher(VerifiedAnimeProviders.path(href));
                        if (matcher.find() && seen.add(matcher.group(1))) {
                            String name = link.attr("title").trim();
                            if (name.isEmpty()) {
                                name = article.select(".title, h2, h3").text().trim();
                            }
                            if (name.isEmpty()) {
                                name = link.text().trim();
                            }
                            if (!name.isEmpty()) {
                                result.add(new TioAnimeService.AnimeItem(matcher.group(1), name, VerifiedAnimeProviders.imageUrl(article), ""));
                                if (result.size() >= 100) {
                                    break;
                                }
                            } else {
                                continue;
                            }
                        }
                    } else {
                        continue;
                    }
                }
            }
            return result;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            try {
                return cards("https://vww.animeflv.one/animes");
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AnimeFLVOne", "No se pudo cargar el catálogo", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            if (query == null || query.trim().length() < 2) {
                return new ArrayList();
            }
            try {
                return cards("https://vww.animeflv.one/animes?buscar=" + VerifiedAnimeProviders.encode(query.trim()));
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AnimeFLVOne", "No se pudo realizar la búsqueda", e);
            }
        }

        private Document animePage(String slug) throws IOException {
            if (slug == null || !slug.matches("[A-Za-z0-9_-]{1,160}")) {
                throw new IOException("Identificador de AnimeFLVOne no válido");
            }
            return VerifiedAnimeProviders.page("https://vww.animeflv.one/anime/" + slug, "https://vww.animeflv.one/animes");
        }

        private JsonArray episodeRows(Document doc) {
            return VerifiedAnimeProviders.parseArray(VerifiedAnimeProviders.scriptArray(doc, "eps"));
        }

        private String episodeRoute(String slug, JsonArray rows, int episode) {
            Iterator<JsonElement> it = rows.iterator();
            while (true) {
                if (!it.hasNext()) {
                    return "";
                }
                JsonElement element = it.next();
                if (element.isJsonArray()) {
                    JsonArray row = element.getAsJsonArray();
                    if (row.size() >= 1 && VerifiedAnimeProviders.intValue(row.get(0)) == episode) {
                        String code = (row.size() <= 2 || row.get(2).isJsonNull()) ? "" : row.get(2).getAsString().trim();
                        if (!code.matches("[A-Za-z0-9_-]{0,100}")) {
                            code = "";
                        }
                        return "https://vww.animeflv.one/ver/" + slug + "-" + episode + (code.isEmpty() ? "" : "-" + code);
                    }
                }
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                Document doc = animePage(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                info.title = VerifiedAnimeProviders.title(doc, ".info-t h1", ".info-t h2", ".info-r h1", "h1");
                info.synopsis = doc.select(".desc, .sinopsis, #sinopsis, .info-t p").text().trim();
                info.poster = VerifiedAnimeProviders.imageUrl(doc.selectFirst(".info-t, .info-r, .poster, .thumb"));
                if (info.poster.isEmpty()) {
                    info.poster = VerifiedAnimeProviders.meta(doc, "meta[property=og:image]");
                }
                for (Element genre : doc.select(".generos a, .info-r a[href*=genero], a[href*=genero]")) {
                    String value = genre.text().trim();
                    if (!value.isEmpty() && !info.genres.contains(value)) {
                        info.genres.add(value);
                    }
                }
                Set<Integer> numbers = new LinkedHashSet<>();
                for (JsonElement rowElement : episodeRows(doc)) {
                    if (rowElement.isJsonArray() && rowElement.getAsJsonArray().size() != 0) {
                        int number = VerifiedAnimeProviders.intValue(rowElement.getAsJsonArray().get(0));
                        if (number >= 0 && numbers.add(Integer.valueOf(number))) {
                            info.episodes.add(new TioAnimeService.Episode(String.valueOf(number), "", "Episodio " + number));
                        }
                    }
                }
                VerifiedAnimeProviders.sortEpisodes(info.episodes);
                return info;
            } catch (Exception e) {
                return null;
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            List<TioAnimeService.ServerOption> result = new ArrayList<>();
            try {
                Document detail = animePage(id);
                try {
                    String episodeUrl = episodeRoute(id, episodeRows(detail), episode);
                    if (episodeUrl.isEmpty()) {
                        return result;
                    }
                    Document watch = VerifiedAnimeProviders.page(episodeUrl, "https://vww.animeflv.one/anime/" + id);
                    Element tokenOption = watch.selectFirst(".opt[data-encrypt]");
                    if (tokenOption == null) {
                        return result;
                    }
                    String token = tokenOption.attr("data-encrypt").trim();
                    if (token.isEmpty() || token.length() > 4096) {
                        return result;
                    }
                    Connection.Response response = Jsoup.connect("https://vww.animeflv.one/flv").userAgent(VerifiedAnimeProviders.UA).referrer(episodeUrl).header(HttpHeaders.ORIGIN, BASE).header(HttpHeaders.X_REQUESTED_WITH, "XMLHttpRequest").header(HttpHeaders.ACCEPT, "text/html,*/*;q=0.8").timeout(14000).ignoreContentType(true).ignoreHttpErrors(true).data("acc", "opt").data(CmcdData.OBJECT_TYPE_INIT_SEGMENT, token).method(Connection.Method.POST).execute();
                    if (response.statusCode() >= 400) {
                        throw new IOException("POST /flv respondió HTTP " + response.statusCode());
                    }
                    Document options = Jsoup.parse(response.body(), episodeUrl);
                    for (Element entry : options.select("li[encrypt]")) {
                        if (result.size() >= 12) {
                            break;
                        }
                        String encoded = entry.attr("encrypt").trim();
                        String target = decodeHex(encoded);
                        if (VerifiedAnimeProviders.safeHttpUrl(target)) {
                            String name = entry.text().trim();
                            TioAnimeService.ServerOption option = VerifiedAnimeProviders.browserOption(name.isEmpty() ? "Embed externo" : name, target);
                            if (option != null && !VerifiedAnimeProviders.hasOption(result, option.url)) {
                                result.add(option);
                            }
                            detail = detail;
                        }
                    }
                    return result;
                } catch (Exception e) {
                    e = e;
                    throw VerifiedAnimeProviders.providerFailure("AnimeFLVOne", "No se pudieron consultar los servidores del episodio", e);
                }
            } catch (Exception e2) {
                return result;
            }
        }

        private static String decodeHex(String value) {
            if (value == null || value.isEmpty() || value.length() % 2 != 0 || value.length() > 8192 || !value.matches("(?i)[0-9a-f]+")) {
                return "";
            }
            byte[] bytes = new byte[value.length() / 2];
            for (int i = 0; i < bytes.length; i++) {
                try {
                    bytes[i] = (byte) Integer.parseInt(value.substring(i * 2, (i * 2) + 2), 16);
                } catch (Exception e) {
                    return "";
                }
            }
            return new String(bytes, StandardCharsets.UTF_8).trim();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String episode) {
            return VerifiedAnimeProviders.noDownloads();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<String> getAllGenres() {
            Set<String> genres = new LinkedHashSet<>();
            try {
                Document doc = VerifiedAnimeProviders.page("https://vww.animeflv.one/animes", "https://vww.animeflv.one/");
                for (Element e : doc.select("a[href*=genero], a[href*=genre]")) {
                    if (!e.text().trim().isEmpty()) {
                        genres.add(e.text().trim());
                    }
                }
            } catch (Exception e2) {
            }
            return new ArrayList(genres);
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
            return new ArrayList();
        }
    }

    private static abstract class PageOnlyProvider implements AnimeProvider {
        final String base;
        final String domain;

        abstract Document detailPage(String str) throws IOException;

        abstract List<String> episodePageUrls(Document document, int i);

        abstract String idFromUrl(String str);

        PageOnlyProvider(String base, String domain) {
            this.base = base;
            this.domain = domain;
        }

        final TioAnimeService.AnimeItem item(Element anchor, String title, String image) {
            String url = VerifiedAnimeProviders.abs(anchor, "href");
            if (!VerifiedAnimeProviders.hostIs(url, this.domain)) {
                return null;
            }
            String id = idFromUrl(url);
            if (id.isEmpty() || title == null || title.trim().isEmpty()) {
                return null;
            }
            return new TioAnimeService.AnimeItem(id, title.trim(), image == null ? "" : image, "");
        }

        final List<TioAnimeService.AnimeItem> collectItems(Document doc, String linkSelector, Pattern pathPattern, boolean seriesIdNumeric) {
            List<TioAnimeService.AnimeItem> result = new ArrayList<>();
            Set<String> seen = new LinkedHashSet<>();
            for (Element anchor : doc.select(linkSelector)) {
                String url = VerifiedAnimeProviders.abs(anchor, "href");
                if (VerifiedAnimeProviders.hostIs(url, this.domain)) {
                    String p = VerifiedAnimeProviders.path(url);
                    if (pathPattern.matcher(p).matches()) {
                        String id = idFromUrl(url);
                        if (!id.isEmpty() && (!seriesIdNumeric || id.matches("\\d+"))) {
                            String name = anchor.attr("title").trim();
                            if (name.isEmpty()) {
                                name = anchor.select(".title, h2, h3, .titulo, .serie-titulo").text().trim();
                            }
                            if (name.isEmpty()) {
                                name = anchor.select("img").attr("alt").trim();
                            }
                            if (name.isEmpty()) {
                                name = anchor.text().trim();
                            }
                            if (!name.isEmpty() && seen.add(id)) {
                                Element imageRoot = anchor.parent() == null ? anchor : anchor.parent();
                                String image = VerifiedAnimeProviders.imageUrl(anchor);
                                if (image.isEmpty()) {
                                    image = VerifiedAnimeProviders.imageUrl(imageRoot);
                                }
                                TioAnimeService.AnimeItem item = new TioAnimeService.AnimeItem(id, name, image, "");
                                result.add(item);
                                if (result.size() >= 80) {
                                    break;
                                }
                            }
                        }
                    } else {
                        continue;
                    }
                }
            }
            return result;
        }

        final List<TioAnimeService.ServerOption> pageOptions(Document detail, int episode, String name) {
            List<TioAnimeService.ServerOption> result = new ArrayList<>();
            for (String url : episodePageUrls(detail, episode)) {
                if (VerifiedAnimeProviders.hostIs(url, this.domain)) {
                    TioAnimeService.ServerOption option = VerifiedAnimeProviders.browserOption(name, url);
                    if (option != null && !VerifiedAnimeProviders.hasOption(result, option.url)) {
                        result.add(option);
                    }
                    if (result.size() >= 8) {
                        break;
                    }
                }
            }
            return result;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String episode) {
            return VerifiedAnimeProviders.noDownloads();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<String> getAllGenres() {
            return VerifiedAnimeProviders.noGenres();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
            return new ArrayList();
        }
    }

    public static final class AniZone extends PageOnlyProvider {
        private static final String BASE = "https://anizone.to";

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List downloadAnimeEpisode(String str, String str2) {
            return super.downloadAnimeEpisode(str, str2);
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAllGenres() {
            return super.getAllGenres();
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAnimesByGenre(String str) {
            return super.getAnimesByGenre(str);
        }

        public AniZone() {
            super(BASE, "anizone.to");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "anizone";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "AniZone";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        String idFromUrl(String url) {
            Matcher m = Pattern.compile("^/anime/([^/]+)/?$").matcher(VerifiedAnimeProviders.path(url));
            return m.find() ? m.group(1) : "";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        Document detailPage(String id) throws IOException {
            if (id == null || !id.matches("[A-Za-z0-9_-]{1,120}")) {
                throw new IOException("Identificador de AniZone no válido");
            }
            return VerifiedAnimeProviders.page("https://anizone.to/anime/" + id, "https://anizone.to/anime");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://anizone.to/", BASE), "a[href*=/anime/]", Pattern.compile("^/anime/[^/]+/?$"), false);
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AniZone", "No se pudo cargar el catálogo", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://anizone.to/anime?search=" + VerifiedAnimeProviders.encode(query), BASE), "a[href*=/anime/]", Pattern.compile("^/anime/[^/]+/?$"), false);
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("AniZone", "No se pudo realizar la búsqueda", e);
            }
        }

        private List<String> links(Document doc, String id, int episode) {
            List<String> urls = new ArrayList<>();
            for (Element a : doc.select("a[href]")) {
                String url = VerifiedAnimeProviders.abs(a, "href");
                if (VerifiedAnimeProviders.hostIs(url, this.domain)) {
                    Matcher m = Pattern.compile("^/anime/" + Pattern.quote(id) + "/(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
                    if (m.find() && Integer.parseInt(m.group(1)) == episode) {
                        urls.add(url);
                    }
                }
            }
            return urls;
        }

        private void collectEpisodeLinks(Document doc, String id, TioAnimeService.AnimeInfo info, Set<String> seen) {
            for (Element a : doc.select("a[href]")) {
                String url = VerifiedAnimeProviders.abs(a, "href");
                if (VerifiedAnimeProviders.hostIs(url, this.domain)) {
                    Matcher matcher = Pattern.compile("^/anime/" + Pattern.quote(id) + "/(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
                    if (matcher.find() && seen.add(matcher.group(1))) {
                        info.episodes.add(new TioAnimeService.Episode(matcher.group(1), "", "Episodio " + matcher.group(1)));
                    }
                }
            }
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        List<String> episodePageUrls(Document detail, int episode) {
            List<String> urls = new ArrayList<>();
            String current = detail.location();
            String id = idFromUrl(current);
            if (id.isEmpty()) {
                return urls;
            }
            urls.addAll(links(detail, id, episode));
            return urls;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                Document doc = detailPage(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                info.title = VerifiedAnimeProviders.meta(doc, "meta[property=og:title]");
                if (info.title.isEmpty()) {
                    info.title = VerifiedAnimeProviders.title(doc, "h1");
                }
                if (info.title.isEmpty()) {
                    info.title = doc.title().trim();
                    if (info.title.endsWith(" — AniZone")) {
                        info.title = info.title.substring(0, info.title.length() - " — AniZone".length()).trim();
                    }
                }
                String suffix = info.title;
                if (suffix.contains(" - ")) {
                    info.title = info.title.substring(0, info.title.indexOf(" - ")).trim();
                }
                info.synopsis = VerifiedAnimeProviders.meta(doc, "meta[name=description]");
                info.poster = VerifiedAnimeProviders.meta(doc, "meta[property=og:image]");
                Set<String> seen = new LinkedHashSet<>();
                collectEpisodeLinks(doc, id, info, seen);
                if (info.episodes.size() <= 1) {
                    String firstEpisodeUrl = "";
                    for (Element anchor : doc.select("a[href]")) {
                        String url = VerifiedAnimeProviders.abs(anchor, "href");
                        if (VerifiedAnimeProviders.hostIs(url, this.domain)) {
                            Matcher matcher = Pattern.compile("^/anime/" + Pattern.quote(id) + "/\\d+/?$").matcher(VerifiedAnimeProviders.path(url));
                            if (matcher.find()) {
                                firstEpisodeUrl = url;
                                break;
                            }
                        }
                    }
                    if (!firstEpisodeUrl.isEmpty()) {
                        try {
                            collectEpisodeLinks(VerifiedAnimeProviders.page(firstEpisodeUrl, "https://anizone.to/anime/" + id), id, info, seen);
                        } catch (Exception e) {
                        }
                    }
                }
                VerifiedAnimeProviders.sortEpisodes(info.episodes);
                return info;
            } catch (Exception e2) {
                return null;
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            try {
                return pageOptions(detailPage(id), episode, "Abrir episodio en AniZone · WebView");
            } catch (Exception e) {
                return new ArrayList();
            }
        }
    }

    public static final class LaCartoons extends PageOnlyProvider {
        private static final String BASE = "https://www.lacartoons.com";

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List downloadAnimeEpisode(String str, String str2) {
            return super.downloadAnimeEpisode(str, str2);
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAllGenres() {
            return super.getAllGenres();
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAnimesByGenre(String str) {
            return super.getAnimesByGenre(str);
        }

        public LaCartoons() {
            super(BASE, "lacartoons.com");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "lacartoons";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "LaCartoons";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        String idFromUrl(String url) {
            Matcher m = Pattern.compile("^/serie/(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
            return m.find() ? m.group(1) : "";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        Document detailPage(String id) throws IOException {
            if (id == null || !id.matches("\\d{1,10}")) {
                throw new IOException("Identificador de LaCartoons no válido");
            }
            return VerifiedAnimeProviders.page("https://www.lacartoons.com/serie/" + id, "https://www.lacartoons.com/");
        }

        private String searchUrl(String query) {
            return "https://www.lacartoons.com/?Titulo=" + VerifiedAnimeProviders.encode(query);
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://www.lacartoons.com/", BASE), "a[href^=/serie/]", Pattern.compile("^/serie/\\d+/?$"), true);
            } catch (Exception e) {
                return new ArrayList();
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            try {
                return collectItems(VerifiedAnimeProviders.page(searchUrl(query), BASE), "a[href^=/serie/]", Pattern.compile("^/serie/\\d+/?$"), true);
            } catch (Exception e) {
                return new ArrayList();
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                Document doc = detailPage(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                info.title = VerifiedAnimeProviders.title(doc, ".contenedor-serie h2", ".contenedor-serie h3", ".titulo-serie", "main h2", "main h3");
                if (info.title.isEmpty()) {
                    info.title = VerifiedAnimeProviders.meta(doc, "meta[property=og:title]");
                }
                if (info.title.isEmpty() || info.title.equalsIgnoreCase("LACARTOONS")) {
                    info.title = "LaCartoons · serie " + id;
                }
                info.synopsis = VerifiedAnimeProviders.meta(doc, "meta[name=description]");
                info.poster = VerifiedAnimeProviders.meta(doc, "meta[property=og:image]");
                if (info.poster.isEmpty()) {
                    info.poster = VerifiedAnimeProviders.imageUrl(doc.selectFirst(".contenedor-serie, .serie"));
                }
                Set<String> seen = new LinkedHashSet<>();
                for (Element a : doc.select("ul.listas-de-episodion a[href*=/serie/capitulo/]")) {
                    String number = VerifiedAnimeProviders.episodeNumber(a.text());
                    if (!number.isEmpty() && seen.add(number)) {
                        info.episodes.add(new TioAnimeService.Episode(number, "", "Episodio " + number));
                    }
                }
                VerifiedAnimeProviders.sortEpisodes(info.episodes);
                return info;
            } catch (Exception e) {
                return null;
            }
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        List<String> episodePageUrls(Document detail, int episode) {
            List<String> result = new ArrayList<>();
            for (Element a : detail.select("ul.listas-de-episodion a[href*=/serie/capitulo/]")) {
                String number = VerifiedAnimeProviders.episodeNumber(a.text());
                if (!number.isEmpty() && Integer.parseInt(number) == episode) {
                    String url = VerifiedAnimeProviders.abs(a, "href");
                    if (VerifiedAnimeProviders.hostIs(url, this.domain)) {
                        result.add(url);
                    }
                }
            }
            return result;
        }

        private String publicOkRuEmbed(Document episodePage) {
            if (episodePage == null) {
                return "";
            }
            for (Element iframe : episodePage.select("iframe[src], iframe[data-src]")) {
                String[] strArr = {"src", "data-src"};
                for (int i = 0; i < 2; i++) {
                    String attribute = strArr[i];
                    String url = VerifiedAnimeProviders.abs(iframe, attribute);
                    if (VerifiedAnimeProviders.hostIs(url, "ok.ru") && VerifiedAnimeProviders.path(url).matches("^/videoembed/\\d+/?$")) {
                        return url;
                    }
                }
            }
            return "";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            List<TioAnimeService.ServerOption> result = new ArrayList<>();
            try {
                List<String> pages = episodePageUrls(detailPage(id), episode);
                for (String episodeUrl : pages) {
                    try {
                        String embed = publicOkRuEmbed(VerifiedAnimeProviders.page(episodeUrl, "https://www.lacartoons.com/"));
                        if (!embed.isEmpty() && !VerifiedAnimeProviders.hasOption(result, embed)) {
                            result.add(new TioAnimeService.ServerOption("OK.ru · ExoPlayer", embed, false));
                        }
                    } catch (Exception e) {
                    }
                    TioAnimeService.ServerOption fallback = VerifiedAnimeProviders.browserOption("Abrir episodio en LaCartoons · WebView", episodeUrl);
                    if (fallback != null && !VerifiedAnimeProviders.hasOption(result, fallback.url)) {
                        result.add(fallback);
                    }
                }
            } catch (Exception e2) {
            }
            return result;
        }
    }

    public static final class Latanime extends PageOnlyProvider {
        private static final String BASE = "https://latanime.org";

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List downloadAnimeEpisode(String str, String str2) {
            return super.downloadAnimeEpisode(str, str2);
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAllGenres() {
            return super.getAllGenres();
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAnimesByGenre(String str) {
            return super.getAnimesByGenre(str);
        }

        public Latanime() {
            super(BASE, "latanime.org");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "latanime";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "Latanime";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        String idFromUrl(String url) {
            Matcher m = Pattern.compile("^/anime/([^/]+)/?$").matcher(VerifiedAnimeProviders.path(url));
            return m.find() ? m.group(1) : "";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        Document detailPage(String id) throws IOException {
            if (id == null || !id.matches("[A-Za-z0-9_-]{1,160}")) {
                throw new IOException("Identificador de Latanime no válido");
            }
            return VerifiedAnimeProviders.page("https://latanime.org/anime/" + id, "https://latanime.org/animes");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://latanime.org/animes", BASE), "a[href*=/anime/]", Pattern.compile("^/anime/[^/]+/?$"), false);
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Latanime", "No se pudo cargar el catálogo", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://latanime.org/buscar?q=" + VerifiedAnimeProviders.encode(query), BASE), "a[href*=/anime/]", Pattern.compile("^/anime/[^/]+/?$"), false);
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Latanime", "No se pudo realizar la búsqueda", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                Document doc = detailPage(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                info.title = VerifiedAnimeProviders.title(doc, "h1.h2", "main h1", "h1");
                info.synopsis = VerifiedAnimeProviders.meta(doc, "meta[name=description]");
                info.poster = VerifiedAnimeProviders.meta(doc, "meta[property=og:image]");
                for (Element e : doc.select("a[href*=genero], .badge")) {
                    if (!e.text().trim().isEmpty()) {
                        info.genres.add(e.text().trim());
                    }
                }
                Set<String> seen = new LinkedHashSet<>();
                for (Element a : doc.select("a[href*=/ver/]")) {
                    String url = VerifiedAnimeProviders.abs(a, "href");
                    Matcher m = Pattern.compile("^/ver/[^/]+-episodio-(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
                    if (VerifiedAnimeProviders.hostIs(url, this.domain) && m.find() && seen.add(m.group(1))) {
                        String poster = VerifiedAnimeProviders.imageUrl(a);
                        info.episodes.add(new TioAnimeService.Episode(m.group(1), poster, a.text().trim()));
                    }
                }
                VerifiedAnimeProviders.sortEpisodes(info.episodes);
                return info;
            } catch (Exception e2) {
                return null;
            }
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        List<String> episodePageUrls(Document detail, int episode) {
            List<String> result = new ArrayList<>();
            for (Element a : detail.select("a[href*=/ver/]")) {
                String url = VerifiedAnimeProviders.abs(a, "href");
                Matcher m = Pattern.compile("^/ver/[^/]+-episodio-(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
                if (VerifiedAnimeProviders.hostIs(url, this.domain) && m.find() && Integer.parseInt(m.group(1)) == episode) {
                    result.add(url);
                }
            }
            return result;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            try {
                return pageOptions(detailPage(id), episode, "Abrir episodio en Latanime · WebView");
            } catch (Exception e) {
                return new ArrayList();
            }
        }
    }

    public static final class TopAnimes extends PageOnlyProvider {
        private static final String BASE = "https://topanimes.org";

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List downloadAnimeEpisode(String str, String str2) {
            return super.downloadAnimeEpisode(str, str2);
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAllGenres() {
            return super.getAllGenres();
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider, com.example.animestreaming.AnimeProvider
        public /* bridge */ /* synthetic */ List getAnimesByGenre(String str) {
            return super.getAnimesByGenre(str);
        }

        public TopAnimes() {
            super(BASE, "topanimes.org");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "topanimes";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "TopAnimes";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        String idFromUrl(String url) {
            Matcher m = Pattern.compile("^/animes/([^/]+)/?$").matcher(VerifiedAnimeProviders.path(url));
            return m.find() ? m.group(1) : "";
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        Document detailPage(String id) throws IOException {
            if (id == null || !id.matches("[A-Za-z0-9_-]{1,180}")) {
                throw new IOException("Identificador de TopAnimes no válido");
            }
            return VerifiedAnimeProviders.page("https://topanimes.org/animes/" + id + "/", "https://topanimes.org/animes/");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://topanimes.org/animes/", BASE), "a[href*=/animes/]", Pattern.compile("^/animes/[^/]+/?$"), false);
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("TopAnimes", "No se pudo cargar el catálogo", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            try {
                return collectItems(VerifiedAnimeProviders.page("https://topanimes.org/?s=" + VerifiedAnimeProviders.encode(query), BASE), ".result-item a[href*=/animes/], a[href*=/animes/]", Pattern.compile("^/animes/[^/]+/?$"), false);
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("TopAnimes", "No se pudo realizar la búsqueda", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                Document doc = detailPage(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                info.title = VerifiedAnimeProviders.title(doc, ".data h1", "h1");
                info.synopsis = doc.select(".wp-content, .description, .content .wp-content").text().trim();
                if (info.synopsis.isEmpty()) {
                    info.synopsis = VerifiedAnimeProviders.meta(doc, "meta[name=description]");
                }
                info.poster = VerifiedAnimeProviders.meta(doc, "meta[property=og:image]");
                for (Element genre : doc.select(".sgeneros a, a[href*=/genero/]")) {
                    if (!genre.text().trim().isEmpty()) {
                        info.genres.add(genre.text().trim());
                    }
                }
                Set<String> seen = new LinkedHashSet<>();
                for (Element a : doc.select("a[href^=/episodio/], a[href*=topanimes.org/episodio/]")) {
                    String url = VerifiedAnimeProviders.abs(a, "href");
                    Matcher m = Pattern.compile("^/episodio/[^/]+-episodio-(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
                    String number = m.find() ? m.group(1) : VerifiedAnimeProviders.episodeNumber(a.text());
                    if (VerifiedAnimeProviders.hostIs(url, this.domain) && !number.isEmpty() && seen.add(number)) {
                        info.episodes.add(new TioAnimeService.Episode(number, "", "Episodio " + number));
                    }
                }
                VerifiedAnimeProviders.sortEpisodes(info.episodes);
                return info;
            } catch (Exception e) {
                return null;
            }
        }

        @Override // com.example.animestreaming.VerifiedAnimeProviders.PageOnlyProvider
        List<String> episodePageUrls(Document detail, int episode) {
            List<String> result = new ArrayList<>();
            for (Element a : detail.select("a[href^=/episodio/], a[href*=topanimes.org/episodio/]")) {
                String url = VerifiedAnimeProviders.abs(a, "href");
                Matcher m = Pattern.compile("^/episodio/[^/]+-episodio-(\\d+)/?$").matcher(VerifiedAnimeProviders.path(url));
                if (VerifiedAnimeProviders.hostIs(url, this.domain) && m.find() && Integer.parseInt(m.group(1)) == episode) {
                    result.add(url);
                }
            }
            return result;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            try {
                return pageOptions(detailPage(id), episode, "Abrir episodio en TopAnimes · WebView");
            } catch (Exception e) {
                return new ArrayList();
            }
        }
    }

    public static abstract class ManualSiteProvider implements AnimeProvider {
        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            return new ArrayList();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            return new ArrayList();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            return null;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            return new ArrayList();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String episode) {
            return VerifiedAnimeProviders.noDownloads();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<String> getAllGenres() {
            return VerifiedAnimeProviders.noGenres();
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
            return new ArrayList();
        }
    }

    public static final class AnimeGratis extends ManualSiteProvider {
        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "animegratis";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "AnimeGratis";
        }
    }

    public static final class TokiAnime extends ManualSiteProvider {
        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "tokianime";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "TokiAnime";
        }
    }

    public static final class Erome extends ManualSiteProvider {
        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "erome";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "Erome";
        }
    }

    public static final class Pornhub extends ManualSiteProvider {
        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "pornhub";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "Pornhub";
        }
    }

    public static final class Hentaila extends ManualSiteProvider {
        private static final String BASE = "https://hentaila.io";
        private static final Pattern EPISODE_PATH = Pattern.compile("^/ver/([A-Za-z0-9_-]{1,180})/?$");
        private static final Pattern EPISODE_NUMBER = Pattern.compile("-episodio-(\\d+)/?$", Pattern.CASE_INSENSITIVE);

        @Override // com.example.animestreaming.AnimeProvider
        public String getId() {
            return "hentaila";
        }

        @Override // com.example.animestreaming.AnimeProvider
        public String getDisplayName() {
            return "Hentaila.io";
        }

        private static boolean excluded(String value) {
            String normalized = VerifiedAnimeProviders.normalized(value);
            return normalized.contains("lolicon") || normalized.contains("shota") || normalized.contains("loli")
                    || normalized.contains("schoolgirl") || normalized.contains("hentaiescolares")
                    || normalized.contains("escolares");
        }

        private static String episodeSlug(String url) {
            if (!VerifiedAnimeProviders.hostIs(url, "hentaila.io")) {
                return "";
            }
            Matcher matcher = EPISODE_PATH.matcher(VerifiedAnimeProviders.path(url));
            return matcher.matches() ? matcher.group(1) : "";
        }

        private static String episodeNumber(String url) {
            Matcher matcher = EPISODE_NUMBER.matcher(VerifiedAnimeProviders.path(url));
            return matcher.find() ? matcher.group(1) : "";
        }

        private static List<TioAnimeService.AnimeItem> cards(Document doc) {
            List<TioAnimeService.AnimeItem> result = new ArrayList<>();
            Set<String> seen = new LinkedHashSet<>();
            for (Element anchor : doc.select("a.a_item[href*=/ver/]")) {
                String url = VerifiedAnimeProviders.abs(anchor, "href");
                String slug = episodeSlug(url);
                Element image = anchor.selectFirst("img");
                String title = anchor.attr("title").trim();
                if (title.isEmpty() && image != null) {
                    title = image.attr("alt").trim();
                }
                if (title.isEmpty()) {
                    title = anchor.text().trim();
                }
                title = title.replaceFirst("(?i)^EP\\s*\\d+\\s*", "").trim();
                String poster = VerifiedAnimeProviders.imageUrl(anchor);
                if (!VerifiedAnimeProviders.hostIs(poster, "hentaila.io")) {
                    poster = "";
                }
                if (!slug.isEmpty() && !title.isEmpty() && !excluded(title) && seen.add(slug)) {
                    result.add(new TioAnimeService.AnimeItem(slug, title, poster, episodeNumber(url)));
                    if (result.size() >= 80) {
                        break;
                    }
                }
            }
            return result;
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
            try {
                return cards(VerifiedAnimeProviders.page(BASE + "/", BASE));
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Hentaila.io", "No se pudo cargar el catálogo público", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> search(String query) {
            String value = query == null ? "" : query.trim();
            if (value.length() < 2) {
                return new ArrayList<>();
            }
            try {
                return cards(VerifiedAnimeProviders.page(BASE + "/search/?q=" + VerifiedAnimeProviders.encode(value)
                        + "&match=all&sort=recent&page=1", BASE + "/"));
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Hentaila.io", "No se pudo realizar la búsqueda pública", e);
            }
        }

        private Document detailPage(String id) throws IOException {
            if (id == null || !id.matches("[A-Za-z0-9_-]{1,180}")) {
                throw new IOException("Identificador de episodio Hentaila no válido");
            }
            return VerifiedAnimeProviders.page(BASE + "/ver/" + id + "/", BASE + "/");
        }

        @Override // com.example.animestreaming.AnimeProvider
        public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
            try {
                Document doc = detailPage(id);
                TioAnimeService.AnimeInfo info = new TioAnimeService.AnimeInfo();
                Element seriesTitle = doc.selectFirst(".more_from_series .mfs_title strong");
                info.title = seriesTitle == null ? VerifiedAnimeProviders.title(doc, "h1.video_title", "h1") : seriesTitle.text().trim();
                if (excluded(info.title)) {
                    throw new IOException("Este resultado se excluye del catálogo por su clasificación");
                }
                info.synopsis = VerifiedAnimeProviders.meta(doc, "meta[name=description]");
                info.poster = VerifiedAnimeProviders.meta(doc, "meta[property=og:image]");
                if (!VerifiedAnimeProviders.hostIs(info.poster, "hentaila.io")) {
                    info.poster = "";
                }
                for (Element genre : doc.select(".video_tags a[href^=/genero/]")) {
                    String href = VerifiedAnimeProviders.abs(genre, "href");
                    String slug = VerifiedAnimeProviders.path(href).replaceAll("^/genero/|/$", "");
                    String name = genre.text().trim();
                    if (!name.isEmpty() && !excluded(slug + " " + name) && !info.genres.contains(name)) {
                        info.genres.add(name);
                    }
                }
                Map<Integer, TioAnimeService.Episode> episodes = new LinkedHashMap<>();
                for (Element row : doc.select(".more_from_series .mfs_item")) {
                    Element anchor = row.selectFirst("a[href*=/ver/]");
                    if (anchor == null) {
                        continue;
                    }
                    String url = VerifiedAnimeProviders.abs(anchor, "href");
                    String number = episodeNumber(url);
                    if (VerifiedAnimeProviders.hostIs(url, "hentaila.io") && !number.isEmpty()) {
                        int key = Integer.parseInt(number);
                        String episodeTitle = anchor.text().trim();
                        Element episodeImage = anchor.selectFirst("img");
                        String image = episodeImage == null ? "" : VerifiedAnimeProviders.abs(episodeImage, "src");
                        if (!VerifiedAnimeProviders.hostIs(image, "hentaila.io")) {
                            image = "";
                        }
                        episodes.put(Integer.valueOf(key), new TioAnimeService.Episode(number, image,
                                episodeTitle.isEmpty() ? "Episodio " + number : episodeTitle));
                    }
                }
                List<TioAnimeService.Episode> sorted = new ArrayList<>(episodes.values());
                VerifiedAnimeProviders.sortEpisodes(sorted);
                info.episodes.addAll(sorted);
                if (info.title.isEmpty()) {
                    throw new IOException("La ficha pública no contiene un título");
                }
                return info;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Hentaila.io", "No se pudo cargar la ficha pública", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int episode) {
            List<TioAnimeService.ServerOption> result = new ArrayList<>();
            try {
                Document doc = detailPage(id);
                for (Element row : doc.select(".more_from_series .mfs_item")) {
                    Element anchor = row.selectFirst("a[href*=/ver/]");
                    if (anchor == null) {
                        continue;
                    }
                    String url = VerifiedAnimeProviders.abs(anchor, "href");
                    if (VerifiedAnimeProviders.hostIs(url, "hentaila.io")
                            && String.valueOf(episode).equals(episodeNumber(url))) {
                        TioAnimeService.ServerOption option = VerifiedAnimeProviders.browserOption("Episodio oficial · WebView", url);
                        if (option != null) {
                            result.add(option);
                        }
                        break;
                    }
                }
                if (result.isEmpty() && String.valueOf(episode).equals(episodeNumber(BASE + "/ver/" + id + "/"))) {
                    TioAnimeService.ServerOption option = VerifiedAnimeProviders.browserOption("Episodio oficial · WebView", BASE + "/ver/" + id + "/");
                    if (option != null) {
                        result.add(option);
                    }
                }
                return result;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Hentaila.io", "No se pudo abrir el episodio oficial", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<String> getAllGenres() {
            List<String> result = new ArrayList<>();
            Set<String> seen = new LinkedHashSet<>();
            try {
                Document doc = VerifiedAnimeProviders.page(BASE + "/generos/", BASE + "/");
                for (Element anchor : doc.select("a.cat_item[href^=/genero/]")) {
                    String url = VerifiedAnimeProviders.abs(anchor, "href");
                    String slug = VerifiedAnimeProviders.path(url).replaceAll("^/genero/|/$", "");
                    String title = anchor.select(".cat_ttl").text().trim();
                    String name = title.isEmpty() ? anchor.text().trim() : title;
                    String key = VerifiedAnimeProviders.normalized(slug);
                    if (VerifiedAnimeProviders.hostIs(url, "hentaila.io") && slug.matches("[A-Za-z0-9_-]{1,100}")
                            && !name.isEmpty() && !excluded(slug + " " + name) && seen.add(key)) {
                        result.add(name);
                    }
                }
                return result;
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Hentaila.io", "No se pudieron cargar las categorías públicas", e);
            }
        }

        @Override // com.example.animestreaming.AnimeProvider
        public List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
            if (genre == null || genre.trim().isEmpty() || excluded(genre)) {
                return new ArrayList<>();
            }
            try {
                Document directory = VerifiedAnimeProviders.page(BASE + "/generos/", BASE + "/");
                String selectedSlug = "";
                String expected = VerifiedAnimeProviders.normalized(genre);
                for (Element anchor : directory.select("a.cat_item[href^=/genero/]")) {
                    String url = VerifiedAnimeProviders.abs(anchor, "href");
                    String slug = VerifiedAnimeProviders.path(url).replaceAll("^/genero/|/$", "");
                    String title = anchor.select(".cat_ttl").text().trim();
                    if (title.isEmpty()) {
                        title = anchor.text().trim();
                    }
                    if (!VerifiedAnimeProviders.hostIs(url, "hentaila.io") || excluded(slug + " " + title)) {
                        continue;
                    }
                    if (expected.equals(VerifiedAnimeProviders.normalized(title))
                            || expected.equals(VerifiedAnimeProviders.normalized(slug))) {
                        selectedSlug = slug;
                        break;
                    }
                }
                if (selectedSlug.isEmpty()) {
                    return new ArrayList<>();
                }
                return cards(VerifiedAnimeProviders.page(BASE + "/genero/" + selectedSlug + "/", BASE + "/generos/"));
            } catch (Exception e) {
                throw VerifiedAnimeProviders.providerFailure("Hentaila.io", "No se pudo abrir esta categoría", e);
            }
        }
    }
}
