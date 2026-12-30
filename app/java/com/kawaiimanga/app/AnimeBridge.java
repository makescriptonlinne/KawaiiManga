package com.kawaiimanga.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.example.animestreaming.AnimeAVProvider;
import com.example.animestreaming.AnimeFlvProvider;
import com.example.animestreaming.AnimeJaraProvider;
import com.example.animestreaming.AnimeProvider;
import com.example.animestreaming.ExoPlayerActivity;
import com.example.animestreaming.ExtractorHub;
import com.example.animestreaming.HenaoJaraProvider;
import com.example.animestreaming.JK2AnimeProvider;
import com.example.animestreaming.JKanimeProvider;
import com.example.animestreaming.TioAnimeProvider;
import com.example.animestreaming.TioAnimeService;
import com.example.animestreaming.VerifiedAnimeProviders;
import com.google.gson.Gson;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.HttpUrl;
import org.json.JSONArray;
import org.json.JSONObject;

/* JADX INFO: loaded from: classes4.dex */
public final class AnimeBridge {
    private static final Gson GSON = new Gson();
    private final Activity activity;
    private volatile boolean closed;
    private volatile boolean adultAccessEnabled;
    private final Map<String, AnimeProvider> providers;
    private final WebView webView;
    private final ExecutorService workers = Executors.newFixedThreadPool(3);

    public AnimeBridge(WebView webView, Activity activity) {
        this.webView = webView;
        this.activity = activity;
        Map<String, AnimeProvider> map = new LinkedHashMap<>();
        add(map, new TioAnimeProvider());
        add(map, new AnimeAVProvider());
        add(map, new JKanimeProvider());
        add(map, new JK2AnimeProvider());
        add(map, new AnimeFlvProvider());
        add(map, new AnimeJaraProvider());
        add(map, new HenaoJaraProvider());
        add(map, new VerifiedAnimeProviders.AnimeJD());
        add(map, new VerifiedAnimeProviders.AnimeFLVOne());
        add(map, new VerifiedAnimeProviders.AniZone());
        add(map, new VerifiedAnimeProviders.LaCartoons());
        add(map, new VerifiedAnimeProviders.Latanime());
        add(map, new VerifiedAnimeProviders.TopAnimes());
        add(map, new VerifiedAnimeProviders.AnimeGratis());
        add(map, new VerifiedAnimeProviders.TokiAnime());
        add(map, new VerifiedAnimeProviders.Erome());
        add(map, new VerifiedAnimeProviders.Pornhub());
        add(map, new VerifiedAnimeProviders.Hentaila());
        this.providers = Collections.unmodifiableMap(map);
    }

    @JavascriptInterface
    public void setAdultAccessEnabled(boolean enabled) {
        this.adultAccessEnabled = enabled;
    }

    @JavascriptInterface
    public void openPlayer(String url, String title, String referer, String providerId, String animeId, String episode, String previousUrl, String previousTitle, String nextUrl, String nextTitle, String alternativesJson) {
        if (this.closed || this.activity == null || !this.providers.containsKey(providerId) || isAdultProvider(providerId) || animeId == null || animeId.trim().isEmpty() || !isHttpUrl(url)) {
            return;
        }
        final Intent intent = new Intent(this.activity, (Class<?>) ExoPlayerActivity.class);
        intent.putExtra(ExoPlayerActivity.EXTRA_URL, url.trim());
        intent.putExtra(ExoPlayerActivity.EXTRA_RESOLVE_INPUT, url.trim());
        intent.putExtra(ExoPlayerActivity.EXTRA_TITLE, safeText(title, "Anime"));
        intent.putExtra(ExoPlayerActivity.EXTRA_REFERER, isHttpUrl(referer) ? referer.trim() : "");
        intent.putExtra(ExoPlayerActivity.EXTRA_PROVIDER_ID, providerId);
        intent.putExtra(ExoPlayerActivity.EXTRA_ANIME_ID, animeId.trim());
        intent.putExtra(ExoPlayerActivity.EXTRA_EPISODE, safeText(episode, ""));
        String safeAlternativeUrls = safeAlternatives(alternativesJson, url);
        intent.putExtra(ExoPlayerActivity.EXTRA_ALTERNATIVE_URLS, safeAlternativeUrls);
        prefetchAlternatives(safeAlternativeUrls);
        if (isHttpUrl(previousUrl)) {
            intent.putExtra(ExoPlayerActivity.EXTRA_PREVIOUS_URL, previousUrl.trim());
            intent.putExtra(ExoPlayerActivity.EXTRA_PREVIOUS_TITLE, safeText(previousTitle, "Episodio anterior"));
        }
        if (isHttpUrl(nextUrl)) {
            intent.putExtra(ExoPlayerActivity.EXTRA_NEXT_URL, nextUrl.trim());
            intent.putExtra(ExoPlayerActivity.EXTRA_NEXT_TITLE, safeText(nextTitle, "Siguiente episodio"));
        }
        this.activity.runOnUiThread(new Runnable() { // from class: com.kawaiimanga.app.AnimeBridge$$ExternalSyntheticLambda2
            @Override // java.lang.Runnable
            public final void run() {
                AnimeBridge.this.lambda$openPlayer$0(intent);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$openPlayer$0(Intent intent) {
        if (this.closed || this.activity.isFinishing()) {
            return;
        }
        this.activity.startActivity(intent);
    }

    @JavascriptInterface
    public void openBrowserPage(String url, String title, String providerId) {
        if (this.closed || this.activity == null || !this.providers.containsKey(providerId) || !isHttpUrl(url)) {
            return;
        }
        if (isAdultProvider(providerId) && (!this.adultAccessEnabled || !isAllowedAdultPage(providerId, url))) {
            return;
        }
        final Intent intent = new Intent(this.activity, (Class<?>) AnimePageActivity.class);
        intent.putExtra(AnimePageActivity.EXTRA_URL, url.trim());
        intent.putExtra(AnimePageActivity.EXTRA_TITLE, safeText(title, "Página del proveedor"));
        intent.putExtra(AnimePageActivity.EXTRA_PROVIDER, providerId);
        this.activity.runOnUiThread(new Runnable() { // from class: com.kawaiimanga.app.AnimeBridge$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                AnimeBridge.this.lambda$openBrowserPage$1(intent);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$openBrowserPage$1(Intent intent) {
        if (this.closed || this.activity.isFinishing()) {
            return;
        }
        this.activity.startActivity(intent);
    }

    private static String safeAlternatives(String json, String current) {
        JSONArray out = new JSONArray();
        try {
            JSONArray values = new JSONArray(json == null ? HttpUrl.PATH_SEGMENT_ENCODE_SET_URI : json);
            for (int i = 0; i < values.length() && out.length() < 12; i++) {
                String value = values.optString(i, "").trim();
                if (isHttpUrl(value) && !value.equals(current)) {
                    out.put(value);
                }
            }
        } catch (Exception e) {
        }
        return out.toString();
    }

    private static void prefetchAlternatives(String json) {
        List<TioAnimeService.ServerOption> candidates = new ArrayList<>();
        try {
            JSONArray values = new JSONArray(json == null ? HttpUrl.PATH_SEGMENT_ENCODE_SET_URI : json);
            for (int i = 0; i < values.length() && candidates.size() < 4; i++) {
                String value = values.optString(i, "").trim();
                if (isHttpUrl(value)) {
                    candidates.add(new TioAnimeService.ServerOption("Alternativo", value));
                }
            }
        } catch (Exception e) {
        }
        if (!candidates.isEmpty()) {
            ExtractorHub.prefetchAll(candidates);
        }
    }

    @JavascriptInterface
    public void setWebProtectionEnabled(final boolean enabled) {
        if (this.activity instanceof MainActivity) {
            this.activity.runOnUiThread(new Runnable() { // from class: com.kawaiimanga.app.AnimeBridge$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    AnimeBridge.this.lambda$setWebProtectionEnabled$2(enabled);
                }
            });
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$setWebProtectionEnabled$2(boolean enabled) {
        ((MainActivity) this.activity).setAnimeWebProtection(enabled);
    }

    @JavascriptInterface
    public void clearResolvedCache() {
        ExtractorHub.clearCache();
    }

    private static boolean isHttpUrl(String value) {
        if (value == null || value.trim().isEmpty()) {
            return false;
        }
        try {
            String scheme = Uri.parse(value.trim()).getScheme();
            return "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
        } catch (Exception e) {
            return false;
        }
    }

    private static boolean isAdultProvider(String providerId) {
        return "erome".equals(providerId) || "pornhub".equals(providerId) || "hentaila".equals(providerId);
    }

    private static boolean hostOrSubdomain(String host, String domain) {
        return host != null && (host.equals(domain) || host.endsWith("." + domain));
    }

    private static boolean isAllowedAdultPage(String providerId, String value) {
        try {
            Uri uri = Uri.parse(value.trim());
            String host = uri.getHost();
            if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null || uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) {
                return false;
            }
            if ("erome".equals(providerId)) return hostOrSubdomain(host.toLowerCase(), "erome.com");
            if ("pornhub".equals(providerId)) return hostOrSubdomain(host.toLowerCase(), "pornhub.com");
            if ("hentaila".equals(providerId)) return hostOrSubdomain(host.toLowerCase(), "hentaila.io");
        } catch (Exception ignored) { }
        return false;
    }

    private static String safeText(String value, String fallback) {
        if (value == null) {
            return fallback;
        }
        String result = value.trim();
        return result.length() > 180 ? result.substring(0, 180) : result;
    }

    private static void add(Map<String, AnimeProvider> map, AnimeProvider provider) {
        map.put(provider.getId(), provider);
    }

    @JavascriptInterface
    public void call(final String requestId, final String providerId, final String action, final String argsJson) {
        if (this.closed || requestId == null) {
            return;
        }
        if (requestId.matches("[A-Za-z0-9_-]{1,64}")) {
            if (isAdultProvider(providerId) && !this.adultAccessEnabled) {
                deliver(requestId, false, null, "Activa Proveedores adicionales para abrir esta fuente.");
                return;
            }
            this.workers.execute(new Runnable() { // from class: com.kawaiimanga.app.AnimeBridge.1
                @Override // java.lang.Runnable
                public void run() {
                    Object result;
                    try {
                        if (isAdultProvider(providerId) && !AnimeBridge.this.adultAccessEnabled) {
                            throw new SecurityException("Activa Proveedores adicionales para abrir esta fuente.");
                        }
                        AnimeProvider provider = (AnimeProvider) AnimeBridge.this.providers.get(providerId);
                        if (provider == null) {
                            throw new IllegalArgumentException("Proveedor de Anime desconocido");
                        }
                        JSONObject args = (argsJson == null || argsJson.trim().isEmpty()) ? new JSONObject() : new JSONObject(argsJson);
                        if ("latest".equals(action)) {
                            result = provider.latestEpisodesAdded();
                        } else if ("search".equals(action)) {
                            result = provider.search(args.optString("q", ""));
                        } else if ("info".equals(action)) {
                            result = provider.getAnimeInfo(args.optString("id", ""));
                            if (result == null) {
                                throw new IllegalStateException("El proveedor no devolvió la ficha");
                            }
                        } else if ("servers".equals(action)) {
                            String rawEpisode = args.optString("episode", "");
                            Matcher matcher = Pattern.compile("\\d+").matcher(rawEpisode);
                            if (!matcher.find()) {
                                throw new IllegalArgumentException("Número de episodio no válido");
                            }
                            int episode = Integer.parseInt(matcher.group());
                            result = provider.getAnimeEpisodeServers(args.optString("id", ""), episode);
                        } else if (!"genres".equals(action)) {
                            if ("genre".equals(action)) {
                                result = provider.getAnimesByGenre(args.optString("genre", ""));
                            } else {
                                throw new IllegalArgumentException("Acción de Anime no válida");
                            }
                        } else {
                            result = provider.getAllGenres();
                        }
                        AnimeBridge.this.deliver(requestId, true, result, null);
                    } catch (Exception e) {
                        String message = e.getMessage();
                        AnimeBridge.this.deliver(requestId, false, null, (message == null || message.trim().isEmpty()) ? "Error del proveedor" : message);
                    }
                }
            });
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void deliver(final String requestId, boolean ok, Object data, String error) {
        if (this.closed || this.webView == null) {
            return;
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ok", Boolean.valueOf(ok));
        if (ok) {
            result.put("data", data);
        } else {
            result.put("error", error);
        }
        final String json = GSON.toJson(result);
        this.webView.post(new Runnable() { // from class: com.kawaiimanga.app.AnimeBridge.2
            @Override // java.lang.Runnable
            public void run() {
                if (AnimeBridge.this.closed) {
                    return;
                }
                try {
                    AnimeBridge.this.webView.evaluateJavascript("window.__animeNativeResolve(" + JSONObject.quote(requestId) + "," + JSONObject.quote(json) + ")", null);
                } catch (Exception e) {
                }
            }
        });
    }

    public void shutdown() {
        this.closed = true;
        this.workers.shutdownNow();
    }
}
