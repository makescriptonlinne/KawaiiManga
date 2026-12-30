package com.example.animestreaming;

import java.util.List;

/* JADX INFO: loaded from: classes3.dex */
public final class AnimeAVProvider implements AnimeProvider {
    @Override // com.example.animestreaming.AnimeProvider
    public String getId() {
        return "animeav";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public String getDisplayName() {
        return "AnimeAV1";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
        return AnimeAVService.latestEpisodesAdded();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> search(String q) {
        return AnimeAVService.search(q);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
        return AnimeAVService.getAnimeInfo(id);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int ep) {
        return AnimeAVService.getAnimeEpisodeServers(id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String ep) {
        return AnimeAVService.downloadAnimeEpisode(id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<String> getAllGenres() {
        return AnimeAVService.getAllGenres();
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> getAnimesByGenre(String g) {
        return AnimeAVService.getAnimesByGenre(g);
    }
}
