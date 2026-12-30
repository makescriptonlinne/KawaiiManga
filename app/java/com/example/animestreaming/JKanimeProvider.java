package com.example.animestreaming;

import java.util.List;

/* JADX INFO: loaded from: classes3.dex */
public final class JKanimeProvider implements AnimeProvider {
    @Override // com.example.animestreaming.AnimeProvider
    public String getId() {
        return "jkanime";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public String getDisplayName() {
        return "MonosChinos";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
        return JKanimeService.latestEpisodesAdded();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> search(String q) {
        return JKanimeService.search(q);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
        return JKanimeService.getAnimeInfo(id);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int ep) {
        return JKanimeService.getAnimeEpisodeServers(id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String ep) {
        return JKanimeService.downloadAnimeEpisode(id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<String> getAllGenres() {
        return JKanimeService.getAllGenres();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> getAnimesByGenre(String g) {
        return JKanimeService.getAnimesByGenre(g);
    }
}
