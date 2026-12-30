package com.example.animestreaming;

import java.util.List;

/* JADX INFO: loaded from: classes3.dex */
public final class HenaoJaraProvider implements AnimeProvider {
    private static final String ID = "henaojara";

    @Override // com.example.animestreaming.AnimeProvider
    public String getId() {
        return ID;
    }

    @Override // com.example.animestreaming.AnimeProvider
    public String getDisplayName() {
        return "HenaoJara";
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> latestEpisodesAdded() {
        return AdditionalProviderService.latest(ID);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> search(String q) {
        return AdditionalProviderService.search(ID, q);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public TioAnimeService.AnimeInfo getAnimeInfo(String id) {
        return AdditionalProviderService.info(ID, id);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.ServerOption> getAnimeEpisodeServers(String id, int ep) {
        return AdditionalProviderService.servers(ID, id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.DownloadItem> downloadAnimeEpisode(String id, String ep) {
        return AdditionalProviderService.downloads(ID, id, ep);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<String> getAllGenres() {
        return AdditionalProviderService.genres(ID);
    }

    @Override // com.example.animestreaming.AnimeProvider
    public List<TioAnimeService.AnimeItem> getAnimesByGenre(String g) {
        return AdditionalProviderService.byGenre(ID, g);
    }
}
