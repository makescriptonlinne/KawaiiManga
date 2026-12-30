package com.example.animestreaming;

import java.util.Collections;
import java.util.List;

/* JADX INFO: loaded from: classes3.dex */
public final class TioAnimeProvider implements AnimeProvider {
    @Override // com.example.animestreaming.AnimeProvider
    public String getId() {
        return "tioanime";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public String getDisplayName() {
        return "TioAnime";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
        return TioAnimeService.latestEpisodesAdded();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> search(String q) {
        return TioAnimeService.search(q);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
        return TioAnimeService.getAnimeInfo(id);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int ep) {
        return TioAnimeService.getAnimeEpisodeServers(id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String ep) {
        return Collections.emptyList();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<String> getAllGenres() {
        return TioAnimeService.getAllGenres();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> getAnimesByGenre(String genre) {
        return TioAnimeService.getAnimesByGenre(genre);
    }
}
