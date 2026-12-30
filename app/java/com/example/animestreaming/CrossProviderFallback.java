package com.example.animestreaming;

import android.util.Log;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/* JADX INFO: loaded from: classes3.dex */
public final class CrossProviderFallback {
    private static final Map<String, Cache> CACHE = new ConcurrentHashMap();
    private static final int MAX_CANDIDATES = 8;
    private static final long TTL_MS = 90000;

    private static final class Cache {
        final long created = System.currentTimeMillis();
        final List<Candidate> value;

        Cache(List<Candidate> v) {
            this.value = v;
        }
    }

    public static final class Candidate {
        public final String providerId;
        public final String referer;
        public final String url;

        public Candidate(String url, String referer, String providerId) {
            this.url = url;
            this.referer = referer;
            this.providerId = providerId;
        }
    }

    private CrossProviderFallback() {
    }

    private static String normalize(String value) {
        if (value == null) {
            return "";
        }
        String v = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return v.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ").trim().replaceAll("(?i)\\b(episodio|episode|capitulo|chapter|temporada|season|ova|hd|latino|sub|espanol)\\b", "").replaceAll("\\s+", " ").trim();
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code duplicated, block: B:26:0x004e  */
    private static String providerReferer(String id) {
        switch (id) {
            case "tioanime":
                return "https://tioanime.com/";
            case "animeav":
                return "https://animeav1.com/";
            case "jkanime":
                return "https://monoschinos.st/";
            case "jk2anime":
                return "https://jkanime.net/";
            case "animeflv":
                return "https://animeflv.or.at/";
            case "animejara":
                return "https://animejara.com/";
            case "henaojara":
                return "https://ww1.henaojara.net/";
            default:
                return "";
        }
    }

    private static String idFor(String providerId) {
        return providerId == null ? "" : providerId.trim().toLowerCase(Locale.ROOT);
    }

    public static List<Candidate> find(String title, String episode, String currentProviderId) {
        String key = normalize(title) + "|" + (episode == null ? "" : episode) + "|" + idFor(currentProviderId);
        if (key.startsWith("|")) {
            return new ArrayList();
        }
        Cache hit = CACHE.get(key);
        if (hit != null && System.currentTimeMillis() - hit.created < TTL_MS) {
            return hit.value;
        }
        List<Candidate> out = new ArrayList<>();
        int targetEpisode = parseInt(episode);
        String current = idFor(currentProviderId);
        String[] strArr = {"tioanime", "jkanime", "animeav", "animeflv", "animejara", "henaojara", "jk2anime", "latanime", "topanimes"};
        for (int i = 0; i < 9; i++) {
            String provider = strArr[i];
            if (out.size() >= 8) {
                break;
            }
            if (!provider.equals(current)) {
                try {
                    collect(provider, title, targetEpisode, out);
                } catch (Exception e) {
                    Log.w("CrossFallback", provider + ": " + e.getMessage());
                }
            }
        }
        CACHE.put(key, new Cache(out));
        return out;
    }

    private static void collect(String providerId, String title, int episode, List<Candidate> out) {
        TioAnimeService.AnimeItem best;
        TioAnimeService.AnimeInfo info;
        List<TioAnimeService.AnimeItem> results = searchOn(providerId, title);
        if (results.isEmpty() || (best = pickBest(results, title)) == null || (info = infoOn(providerId, best.id)) == null) {
            return;
        }
        int target = episode > 0 ? episode : 1;
        boolean exists = false;
        for (TioAnimeService.Episode e : info.episodes) {
            if (parseInt(e.episode) == target) {
                exists = true;
                break;
            }
        }
        if (!exists) {
            if (info.episodes.isEmpty()) {
                return;
            }
            target = parseInt(info.episodes.get(0).episode);
            if (target <= 0) {
                target = 1;
            }
        }
        List<TioAnimeService.ServerOption> servers = serversOn(providerId, best.id, target);
        String referer = providerReferer(providerId);
        for (TioAnimeService.ServerOption s : servers) {
            if (out.size() < 8) {
                if (s.url != null && s.url.startsWith("http") && !s.browserOnly) {
                    boolean dup = false;
                    for (Candidate c : out) {
                        if (c.url.equals(s.url)) {
                            dup = true;
                            break;
                        }
                    }
                    if (!dup) {
                        out.add(new Candidate(s.url, referer, providerId));
                    }
                }
            } else {
                return;
            }
        }
    }

    private static TioAnimeService.AnimeItem pickBest(List<TioAnimeService.AnimeItem> items, String title) {
        String strNormalize = normalize(title);
        if (strNormalize.isEmpty()) {
            return null;
        }
        TioAnimeService.AnimeItem best = null;
        int bestScore = 0;
        for (TioAnimeService.AnimeItem item : items) {
            String strNormalize2 = normalize(item.title);
            if (!strNormalize2.isEmpty()) {
                int score = 0;
                if (strNormalize2.equals(strNormalize)) {
                    score = 100;
                } else if (strNormalize2.startsWith(strNormalize) || strNormalize.startsWith(strNormalize2)) {
                    score = 70;
                } else if (strNormalize2.contains(strNormalize) || strNormalize.contains(strNormalize2)) {
                    score = 45;
                }
                if (score > bestScore) {
                    bestScore = score;
                    best = item;
                }
            }
        }
        if (bestScore >= 45) {
            return best;
        }
        return null;
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code duplicated, block: B:14:0x0026  */
    private static List<TioAnimeService.AnimeItem> searchOn(String providerId, String title) {
        switch (providerId) {
            case "tioanime":
                return TioAnimeService.search(title);
            case "jkanime":
                return JKanimeService.search(title);
            case "animeav":
                return AnimeAVService.search(title);
            default:
                return AdditionalProviderService.search(providerId, title);
        }
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code duplicated, block: B:14:0x0026  */
    private static TioAnimeService.AnimeInfo infoOn(String providerId, String slug) {
        switch (providerId) {
            case "tioanime":
                return TioAnimeService.getAnimeInfo(slug);
            case "jkanime":
                return JKanimeService.getAnimeInfo(slug);
            case "animeav":
                return AnimeAVService.getAnimeInfo(slug);
            default:
                return AdditionalProviderService.info(providerId, slug);
        }
    }

    /* JADX WARN: Can't fix incorrect switch cases order, some code will duplicate */
    /* JADX WARN: Code duplicated, block: B:14:0x0026  */
    private static List<TioAnimeService.ServerOption> serversOn(String providerId, String slug, int episode) {
        switch (providerId) {
            case "tioanime":
                return TioAnimeService.getAnimeEpisodeServers(slug, episode);
            case "jkanime":
                return JKanimeService.getAnimeEpisodeServers(slug, episode);
            case "animeav":
                return AnimeAVService.getAnimeEpisodeServers(slug, episode);
            default:
                return AdditionalProviderService.servers(providerId, slug, episode);
        }
    }

    private static int parseInt(String value) {
        if (value == null) {
            return 0;
        }
        try {
            Matcher m = Pattern.compile("\\d+").matcher(value);
            if (m.find()) {
                return Integer.parseInt(m.group());
            }
            return 0;
        } catch (Exception e) {
            return 0;
        }
    }

    public static void clear() {
        CACHE.clear();
    }
}
