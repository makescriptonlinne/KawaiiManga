package com.example.animestreaming;

import java.util.List;

/* JADX INFO: loaded from: classes3.dex */
public interface AnimeProvider {
    List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String str, String str2);

    List<String> getAllGenres();

    List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String str, int i);

    TioAnimeService.AnimeInfo getAnimeInfo(String str);

    List<TioAnimeService.AnimeItem> getAnimesByGenre(String str);

    String getDisplayName();

    String getId();

    List<TioAnimeService.AnimeItem> latestEpisodesAdded();

    List<TioAnimeService.AnimeItem> search(String str);
}
