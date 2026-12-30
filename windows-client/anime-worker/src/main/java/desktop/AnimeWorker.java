package desktop;

import com.example.animestreaming.*;
import com.google.gson.*;
import java.io.*;
import java.net.URI;
import java.util.*;
import java.util.concurrent.*;

public final class AnimeWorker {
    private static final Gson GSON = new Gson();
    private static final Map<String, AnimeProvider> PROVIDERS = new LinkedHashMap<>();
    private static final ExecutorService POOL = Executors.newFixedThreadPool(4, r -> {
        Thread t = new Thread(r, "anime-worker-request"); t.setDaemon(true); return t;
    });
    private static final Object STDOUT_LOCK = new Object();
    static {
        register(new TioAnimeProvider()); register(new AnimeAVProvider()); register(new JKanimeProvider());
        register(new JK2AnimeProvider()); register(new AnimeFlvProvider()); register(new AnimeJaraProvider());
        register(new HenaoJaraProvider());
        register(new VerifiedAnimeProviders.AnimeJD()); register(new VerifiedAnimeProviders.AnimeFLVOne());
        register(new VerifiedAnimeProviders.AniZone()); register(new VerifiedAnimeProviders.LaCartoons());
        register(new VerifiedAnimeProviders.Latanime()); register(new VerifiedAnimeProviders.TopAnimes());
        register(new VerifiedAnimeProviders.AnimeGratis()); register(new VerifiedAnimeProviders.TokiAnime());
    }
    private static void register(AnimeProvider provider) { PROVIDERS.put(provider.getId(), provider); }
    private static void emit(JsonObject response) {
        synchronized (STDOUT_LOCK) { System.out.println(GSON.toJson(response)); System.out.flush(); }
    }
    private static JsonObject response(JsonElement id, boolean ok, Object data, String error) {
        JsonObject o = new JsonObject(); if (id != null) o.add("id", id.deepCopy());
        o.addProperty("ok", ok); if (ok) o.add("data", GSON.toJsonTree(data)); else o.addProperty("error", error);
        return o;
    }
    private static String arg(JsonObject args, String key) {
        if (args == null || !args.has(key) || args.get(key).isJsonNull()) return "";
        return args.get(key).getAsString();
    }
    private static Object dispatch(JsonObject req) {
        String action = req.has("action") ? req.get("action").getAsString() : "";
        if ("ping".equals(action)) return Map.of("pong", true);
        if ("shutdown".equals(action)) return Map.of("shutdown", true);
        JsonObject args = req.has("args") && req.get("args").isJsonObject() ? req.getAsJsonObject("args") : new JsonObject();
        if ("resolve".equals(action)) return resolve(arg(args, "url"), arg(args, "referer"));
        String id = req.has("provider") ? req.get("provider").getAsString() : "";
        AnimeProvider p = PROVIDERS.get(id);
        if (p == null) throw new IllegalArgumentException("Proveedor desconocido: " + id);
        switch (action) {
            case "latest": return p.latestEpisodesAdded();
            case "search": return p.search(arg(args, "q"));
            case "info": return p.getAnimeInfo(required(args, "id"));
            case "servers": return p.getAnimeEpisodeServers(required(args, "id"), Integer.parseInt(required(args, "episode")));
            case "genres": return p.getAllGenres();
            case "genre": return p.getAnimesByGenre(required(args, "genre"));
            default: throw new IllegalArgumentException("Acción no soportada: " + action);
        }
    }
    /** Conservative desktop counterpart of ExtractorHub: recognizes direct HLS/video URLs only.
     * Embed pages are returned unchanged for the caller's WebView; no server extraction is claimed.
     */
    private static Map<String, Object> resolve(String input, String referer) {
        String url = input == null ? "" : input.trim();
        if (url.isEmpty()) throw new IllegalArgumentException("Falta args.url");
        boolean direct = false;
        boolean hls = false;
        try {
            URI uri = new URI(url);
            String scheme = uri.getScheme();
            String path = uri.getPath() == null ? "" : uri.getPath().toLowerCase(Locale.ROOT);
            boolean supportedMedia = path.endsWith(".m3u8") || path.endsWith(".mp4")
                    || path.endsWith(".webm") || path.endsWith(".m4v") || path.endsWith(".mov");
            direct = uri.getHost() != null && uri.getUserInfo() == null
                    && ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) && supportedMedia;
            hls = direct && path.endsWith(".m3u8");
        } catch (Exception ignored) { }
        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Referer", referer == null || referer.isBlank() ? origin(url) : referer);
        headers.put("User-Agent", "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
        headers.put("Accept", "*/*");
        headers.put("Accept-Language", "es-ES,es;q=0.9,en;q=0.7");
        return Map.of("url", url, "headers", headers, "hls", hls, "needsWebView", !direct);
    }
    private static String origin(String url) {
        try {
            URI uri = new URI(url);
            if (uri.getScheme() != null && uri.getHost() != null) return uri.getScheme() + "://" + uri.getAuthority() + "/";
        } catch (Exception ignored) { }
        return url;
    }
    private static String required(JsonObject args, String key) {
        String v = arg(args, key); if (v.isBlank()) throw new IllegalArgumentException("Falta args." + key); return v;
    }
    public static void main(String[] ignored) throws Exception {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        String line;
        while ((line = in.readLine()) != null) {
            final String requestLine = line;
            try {
                JsonObject req = JsonParser.parseString(requestLine).getAsJsonObject();
                JsonElement id = req.get("id");
                String action = req.has("action") ? req.get("action").getAsString() : "";
                if ("shutdown".equals(action)) { emit(response(id, true, Map.of("shutdown", true), null)); POOL.shutdown(); break; }
                POOL.submit(() -> {
                    try { emit(response(id, true, dispatch(req), null)); }
                    catch (Throwable e) { String msg = e.getMessage(); emit(response(id, false, null, msg == null || msg.isBlank() ? e.getClass().getSimpleName() : msg)); }
                });
            } catch (Throwable e) {
                emit(response(null, false, null, "JSON inválido: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage())));
            }
        }
        POOL.shutdown(); POOL.awaitTermination(30, TimeUnit.SECONDS); POOL.shutdownNow();
    }
}
