package com.example.animestreaming;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.core.view.ViewCompat;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.DeviceInfo;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import androidx.media3.common.Metadata;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.PlaybackParameters;
import androidx.media3.common.Player;
import androidx.media3.common.Timeline;
import androidx.media3.common.TrackSelectionParameters;
import androidx.media3.common.Tracks;
import androidx.media3.common.VideoSize;
import androidx.media3.common.text.CueGroup;
import androidx.media3.datasource.DefaultHttpDataSource;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.dash.DashMediaSource;
import androidx.media3.exoplayer.hls.HlsMediaSource;
import androidx.media3.exoplayer.source.MediaSource;
import androidx.media3.exoplayer.source.ProgressiveMediaSource;
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector;
import androidx.media3.extractor.ts.TsExtractor;
import androidx.media3.ui.DefaultTimeBar;
import androidx.media3.ui.PlayerView;
import androidx.media3.ui.R;
import androidx.media3.ui.TrackSelectionDialogBuilder;
import com.google.common.collect.UnmodifiableIterator;
import com.google.common.net.HttpHeaders;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.HttpUrl;
import org.json.JSONArray;
import org.json.JSONObject;

/* JADX INFO: loaded from: classes3.dex */
public final class ExoPlayerActivity extends Activity {
    public static final String EXTRA_ALTERNATIVE_PROVIDERS = "extra_alternative_providers";
    public static final String EXTRA_ALTERNATIVE_REFERERS = "extra_alternative_referers";
    public static final String EXTRA_ALTERNATIVE_URLS = "extra_alternative_urls";
    public static final String EXTRA_ANIME_ID = "extra_anime_id";
    public static final String EXTRA_CROSS_PROVIDER_ATTEMPTED = "extra_cross_provider_attempted";
    public static final String EXTRA_EPISODE = "extra_episode";
    public static final String EXTRA_NEXT_TITLE = "extra_next_stream_title";
    public static final String EXTRA_NEXT_URL = "extra_next_stream_url";
    public static final String EXTRA_PREVIOUS_TITLE = "extra_previous_stream_title";
    public static final String EXTRA_PREVIOUS_URL = "extra_previous_stream_url";
    public static final String EXTRA_PROVIDER_ID = "extra_provider_id";
    public static final String EXTRA_REFERER = "extra_stream_referer";
    public static final String EXTRA_RESOLVE_INPUT = "extra_resolve_input";
    public static final String EXTRA_TITLE = "extra_stream_title";
    public static final String EXTRA_URL = "extra_stream_url";
    private boolean captureStarted;
    private WebView captureView;
    private boolean crossProviderAttempted;
    private String currentTitle;
    private TextView episodeLabel;
    private boolean failureHandling;
    private ProgressBar loading;
    private LinearLayout loadingBox;
    private Button nextEpisodeButton;
    private String nextTitle;
    private String nextUrl;
    private String originalInput;
    private ExoPlayer player;
    private int playerErrorGeneration;
    private PlayerView playerView;
    private boolean prepared;
    private Button previousEpisodeButton;
    private String previousTitle;
    private String previousUrl;
    private Button qualityButton;
    private Button skipEndingButton;
    private Button skipOpeningButton;
    private Button speedButton;
    private TextView status;
    private boolean streamCaptured;
    private DefaultTrackSelector trackSelector;
    private volatile int validationGeneration;
    private final ArrayList<String> alternativeUrls = new ArrayList<>();
    private final Map<String, String> alternativeReferers = new HashMap();
    private final Map<String, String> alternativeProviderIds = new HashMap();
    private String activeReferer = "";
    private float playbackSpeed = 1.0f;
    private final Handler endingHandler = new Handler(Looper.getMainLooper());
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Set<String> capturedCandidates = new HashSet();
    private final Runnable bufferingWatchdog = new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda6
        @Override // java.lang.Runnable
        public final void run() {
            ExoPlayerActivity.this.lambda$new$0();
        }
    };
    private final Runnable endingChecker = new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity.1
        @Override // java.lang.Runnable
        public void run() {
            ExoPlayerActivity.this.updateSmartEndingButton();
            ExoPlayerActivity.this.updateSmartOpeningButton();
            if (!ExoPlayerActivity.this.isFinishing()) {
                ExoPlayerActivity.this.endingHandler.postDelayed(this, 1000L);
            }
        }
    };

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$new$0() {
        if (!isFinishing() && this.player != null && this.player.getPlaybackState() == 2) {
            handlePlayerFailure(this.activeReferer);
        }
    }

    @Override // android.app.Activity
    protected void onCreate(Bundle state) {
        String stringExtra;
        super.onCreate(state);
        ExtractorHub.initialize(this);
        StreamProxy.start(getApplicationContext());
        enterImmersiveMode();
        getWindow().addFlags(128);
        FrameLayout frameLayout = new FrameLayout(this);
        frameLayout.setBackgroundColor(ViewCompat.MEASURED_STATE_MASK);
        this.playerView = new PlayerView(this);
        this.playerView.setUseController(true);
        this.playerView.setControllerVisibilityListener(new PlayerView.ControllerVisibilityListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda13
            @Override // androidx.media3.ui.PlayerView.ControllerVisibilityListener
            public final void onVisibilityChanged(int i) {
                ExoPlayerActivity.this.lambda$onCreate$1(i);
            }
        });
        frameLayout.addView(this.playerView, new FrameLayout.LayoutParams(-1, -1));
        LinearLayout linearLayout = new LinearLayout(this);
        linearLayout.setOrientation(1);
        linearLayout.setPadding(24, 18, 24, 14);
        TextView titleLabel = new TextView(this);
        titleLabel.setTextColor(-1);
        titleLabel.setTextSize(17.0f);
        titleLabel.setMaxLines(2);
        titleLabel.setEllipsize(TextUtils.TruncateAt.END);
        this.episodeLabel = new TextView(this);
        this.episodeLabel.setTextColor(Color.rgb(255, TsExtractor.TS_STREAM_TYPE_HDMV_DTS, TsExtractor.TS_STREAM_TYPE_HDMV_DTS));
        this.episodeLabel.setTextSize(12.0f);
        linearLayout.addView(titleLabel, new LinearLayout.LayoutParams(-1, -2));
        linearLayout.addView(this.episodeLabel, new LinearLayout.LayoutParams(-1, -2));
        frameLayout.addView(linearLayout, new FrameLayout.LayoutParams(-1, -2, 48));
        FrameLayout frameLayout2 = new FrameLayout(this);
        frameLayout2.setAlpha(0.0f);
        this.skipOpeningButton = redButton("Saltar opening");
        this.skipOpeningButton.setVisibility(8);
        this.skipOpeningButton.setOnClickListener(new View.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda14
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                ExoPlayerActivity.this.lambda$onCreate$2(view);
            }
        });
        this.skipEndingButton = redButton("Saltar ending");
        this.skipEndingButton.setVisibility(8);
        this.skipEndingButton.setOnClickListener(new View.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda15
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                ExoPlayerActivity.this.lambda$onCreate$3(view);
            }
        });
        this.nextEpisodeButton = redButton("Siguiente episodio");
        this.nextEpisodeButton.setVisibility(8);
        this.nextEpisodeButton.setOnClickListener(new View.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda16
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                ExoPlayerActivity.this.lambda$onCreate$4(view);
            }
        });
        this.previousEpisodeButton = redButton("Episodio anterior");
        this.previousEpisodeButton.setVisibility(8);
        this.previousEpisodeButton.setOnClickListener(new View.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda17
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                ExoPlayerActivity.this.lambda$onCreate$5(view);
            }
        });
        FrameLayout.LayoutParams previousParams = new FrameLayout.LayoutParams(-2, dp(40), 8388659);
        previousParams.setMargins(dp(18), dp(74), 0, 0);
        frameLayout2.addView(this.previousEpisodeButton, previousParams);
        FrameLayout.LayoutParams openingParams = new FrameLayout.LayoutParams(-2, dp(40), 8388691);
        openingParams.setMargins(dp(18), 0, 0, dp(118));
        frameLayout2.addView(this.skipOpeningButton, openingParams);
        FrameLayout.LayoutParams endingParams = new FrameLayout.LayoutParams(-2, dp(40), 8388693);
        endingParams.setMargins(0, 0, dp(18), dp(118));
        frameLayout2.addView(this.skipEndingButton, endingParams);
        FrameLayout.LayoutParams nextParams = new FrameLayout.LayoutParams(-2, dp(40), 8388661);
        nextParams.setMargins(0, dp(74), dp(18), 0);
        frameLayout2.addView(this.nextEpisodeButton, nextParams);
        LinearLayout settingsBar = new LinearLayout(this);
        this.speedButton = redButton("1×");
        this.speedButton.setOnClickListener(new View.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda18
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                ExoPlayerActivity.this.lambda$onCreate$6(view);
            }
        });
        this.qualityButton = redButton("Calidad");
        this.qualityButton.setVisibility(8);
        this.qualityButton.setOnClickListener(new View.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda19
            @Override // android.view.View.OnClickListener
            public final void onClick(View view) {
                ExoPlayerActivity.this.lambda$onCreate$7(view);
            }
        });
        settingsBar.addView(this.speedButton, new LinearLayout.LayoutParams(-2, dp(40)));
        LinearLayout.LayoutParams qualityParams = new LinearLayout.LayoutParams(-2, dp(40));
        qualityParams.setMargins(dp(8), 0, 0, 0);
        settingsBar.addView(this.qualityButton, qualityParams);
        FrameLayout.LayoutParams settingsParams = new FrameLayout.LayoutParams(-2, -2, 49);
        settingsParams.setMargins(0, dp(74), 0, 0);
        frameLayout2.addView(settingsBar, settingsParams);
        frameLayout.addView(frameLayout2, new FrameLayout.LayoutParams(-1, -1));
        this.loadingBox = new LinearLayout(this);
        this.loadingBox.setOrientation(1);
        this.loadingBox.setGravity(1);
        this.loadingBox.setPadding(32, 24, 32, 24);
        this.loading = new ProgressBar(this);
        this.loading.setIndeterminate(true);
        this.loadingBox.addView(this.loading, new LinearLayout.LayoutParams(64, 64));
        this.status = new TextView(this);
        this.status.setTextColor(-1);
        this.status.setTextSize(15.0f);
        this.status.setGravity(17);
        this.status.setPadding(8, 16, 8, 0);
        this.loadingBox.addView(this.status, new LinearLayout.LayoutParams(-2, -2));
        frameLayout.addView(this.loadingBox, new FrameLayout.LayoutParams(-2, -2, 17));
        this.captureView = new WebView(this);
        WebSettings ws = this.captureView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(2);
        ws.setUserAgentString("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(this.captureView, true);
        this.captureView.setAlpha(0.01f);
        this.captureView.setVisibility(8);
        frameLayout.addView(this.captureView, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frameLayout);
        frameLayout.setAlpha(0.0f);
        frameLayout.animate().alpha(1.0f).setDuration(360L).start();
        String source = getIntent().getStringExtra(EXTRA_URL);
        if (source == null) {
            source = "";
        }
        final String input = source;
        String resolveInput = getIntent().getStringExtra(EXTRA_RESOLVE_INPUT);
        this.originalInput = (resolveInput == null || resolveInput.trim().isEmpty()) ? input : resolveInput;
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        this.currentTitle = title == null ? "Anime" : title;
        final String referer = getIntent().getStringExtra(EXTRA_REFERER);
        this.activeReferer = referer == null ? "" : referer;
        this.crossProviderAttempted = getIntent().getBooleanExtra(EXTRA_CROSS_PROVIDER_ATTEMPTED, false);
        this.previousUrl = getIntent().getStringExtra(EXTRA_PREVIOUS_URL);
        this.previousTitle = getIntent().getStringExtra(EXTRA_PREVIOUS_TITLE);
        this.nextUrl = getIntent().getStringExtra(EXTRA_NEXT_URL);
        this.nextTitle = getIntent().getStringExtra(EXTRA_NEXT_TITLE);
        try {
            if (getIntent().getStringExtra(EXTRA_ALTERNATIVE_URLS) != null) {
                stringExtra = getIntent().getStringExtra(EXTRA_ALTERNATIVE_URLS);
            } else {
                stringExtra = HttpUrl.PATH_SEGMENT_ENCODE_SET_URI;
            }
            JSONArray alternatives = new JSONArray(stringExtra);
            for (int i = 0; i < alternatives.length() && this.alternativeUrls.size() < 18; i++) {
                String candidate = alternatives.optString(i, "").trim();
                if (isHttpUrl(candidate) && !candidate.equals(input)) {
                    this.alternativeUrls.add(candidate);
                }
            }
        } catch (Exception e) {
        }
        readCandidateMetadata(getIntent().getStringExtra(EXTRA_ALTERNATIVE_REFERERS), this.alternativeReferers);
        readCandidateMetadata(getIntent().getStringExtra(EXTRA_ALTERNATIVE_PROVIDERS), this.alternativeProviderIds);
        titleLabel.setText((title == null || title.trim().isEmpty()) ? "KawaiiAnime" : title);
        String episodeText = extractEpisodeLabel(title);
        this.episodeLabel.setText(episodeText.isEmpty() ? "Reproducción nativa" : episodeText);
        this.previousEpisodeButton.setVisibility((this.previousUrl == null || this.previousUrl.trim().isEmpty()) ? 8 : 0);
        this.nextEpisodeButton.setVisibility((this.nextUrl == null || this.nextUrl.trim().isEmpty()) ? 8 : 0);
        syncSkipControls(true);
        this.endingHandler.post(this.endingChecker);
        final int generation = this.validationGeneration + 1;
        this.validationGeneration = generation;
        this.status.setText(title == null ? "Obteniendo enlace del servidor…" : title + "\n\nObteniendo enlace del servidor…");
        new Thread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda20
            @Override // java.lang.Runnable
            public final void run() {
                ExoPlayerActivity.this.lambda$onCreate$11(input, referer, generation);
            }
        }, "kawaii-extractor").start();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$1(int visibility) {
        syncSkipControls(visibility == 0);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$2(View v) {
        skipOpening();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$3(View v) {
        skipEnding();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$4(View v) {
        openNeighbor(true);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$5(View v) {
        openNeighbor(false);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$6(View v) {
        showSpeedDialog();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$7(View v) {
        showQualityDialog();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$11(final String input, final String referer, final int generation) {
        try {
            ExtractorHub.Resolved resolved = ExtractorHub.resolveDetailed(input, referer);
            if (resolved == null || resolved.needsWebView || !ExtractorHub.isPlayable(resolved.url)) {
                throw new Exception("El extractor no devolvió un enlace reproducible");
            }
            final String local = StreamProxy.localize(resolved.url, resolved.headers);
            StreamValidator.Result checked = StreamValidator.probe(local, null);
            if (!checked.isMedia()) {
                throw new Exception(checked.message);
            }
            runOnUiThread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda21
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.this.lambda$onCreate$8(generation, local, referer);
                }
            });
        } catch (Exception e) {
            runOnUiThread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda22
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.this.lambda$onCreate$10(generation, referer, input);
                }
            });
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$8(int generation, String finalUrl, String referer) {
        if (generation != this.validationGeneration || this.prepared) {
            return;
        }
        prepare(finalUrl, referer);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$10(int generation, final String referer, final String input) {
        if (generation == this.validationGeneration && !tryNextAlternative()) {
            startCrossProviderSearch(referer, new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda12
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.this.lambda$onCreate$9(input, referer);
                }
            });
        }
    }

    private void prepare(String url, String referer) {
        MediaSource source;
        if (url != null) {
            try {
                if (ExtractorHub.isPlayable(url)) {
                    if (this.prepared) {
                        return;
                    }
                    this.prepared = true;
                    this.streamCaptured = this.captureStarted;
                    stopCapturePlayback();
                    if (this.captureView != null) {
                        this.captureView.stopLoading();
                        this.captureView.setVisibility(8);
                    }
                    DefaultHttpDataSource.Factory ds = new DefaultHttpDataSource.Factory().setUserAgent("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36").setAllowCrossProtocolRedirects(true).setConnectTimeoutMs(15000).setReadTimeoutMs(20000);
                    if (!url.startsWith("http://127.0.0.1:") && referer != null && !referer.isEmpty()) {
                        ds.setDefaultRequestProperties(Collections.singletonMap(HttpHeaders.REFERER, referer));
                    }
                    MediaItem item = MediaItem.fromUri(url);
                    String lower = url.toLowerCase(Locale.ROOT);
                    if (ExtractorHub.isHlsUrl(lower)) {
                        source = new HlsMediaSource.Factory(ds).createMediaSource(item);
                    } else {
                        source = lower.contains(".mpd") ? new DashMediaSource.Factory(ds).createMediaSource(item) : new ProgressiveMediaSource.Factory(ds).createMediaSource(item);
                    }
                    this.trackSelector = new DefaultTrackSelector(this);
                    this.player = new ExoPlayer.Builder(this).setTrackSelector(this.trackSelector).build();
                    this.playerView.setPlayer(this.player);
                    tintProgressBarRed();
                    this.player.addListener(new AnonymousClass2(referer));
                    this.player.setMediaSource(source);
                    this.player.prepare();
                    this.player.play();
                    return;
                }
            } catch (Exception error) {
                this.prepared = false;
                showError(error.getMessage());
                return;
            }
        }
        showError("Enlace no reproducible");
    }

    /* JADX INFO: renamed from: com.example.animestreaming.ExoPlayerActivity$2, reason: invalid class name */
    class AnonymousClass2 implements Player.Listener {
        final /* synthetic */ String val$referer;

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onAudioAttributesChanged(AudioAttributes audioAttributes) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onAudioSessionIdChanged(int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onAvailableCommandsChanged(Player.Commands commands) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onCues(CueGroup cueGroup) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onCues(List list) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onDeviceInfoChanged(DeviceInfo deviceInfo) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onDeviceVolumeChanged(int i, boolean z) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onEvents(Player player, Player.Events events) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onIsLoadingChanged(boolean z) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onLoadingChanged(boolean z) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onMaxSeekToPreviousPositionChanged(long j) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onMediaItemTransition(MediaItem mediaItem, int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onMediaMetadataChanged(MediaMetadata mediaMetadata) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onMetadata(Metadata metadata) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPlayWhenReadyChanged(boolean z, int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPlaybackParametersChanged(PlaybackParameters playbackParameters) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPlaybackSuppressionReasonChanged(int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPlayerErrorChanged(PlaybackException playbackException) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPlayerStateChanged(boolean z, int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPlaylistMetadataChanged(MediaMetadata mediaMetadata) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPositionDiscontinuity(int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onPositionDiscontinuity(Player.PositionInfo positionInfo, Player.PositionInfo positionInfo2, int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onRenderedFirstFrame() {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onRepeatModeChanged(int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onSeekBackIncrementChanged(long j) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onSeekForwardIncrementChanged(long j) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onShuffleModeEnabledChanged(boolean z) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onSkipSilenceEnabledChanged(boolean z) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onSurfaceSizeChanged(int i, int i2) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onTimelineChanged(Timeline timeline, int i) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onTrackSelectionParametersChanged(TrackSelectionParameters trackSelectionParameters) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onVideoSizeChanged(VideoSize videoSize) {
            // Default Player.Listener callback; no action required.
        }

        @Override // androidx.media3.common.Player.Listener
        public /* synthetic */ void onVolumeChanged(float f) {
            // Default Player.Listener callback; no action required.
        }

        AnonymousClass2(String str) {
            this.val$referer = str;
        }

        @Override // androidx.media3.common.Player.Listener
        public void onPlaybackStateChanged(int playbackState) {
            if (playbackState == 3) {
                ExoPlayerActivity.this.mainHandler.removeCallbacks(ExoPlayerActivity.this.bufferingWatchdog);
                ExoPlayerActivity.this.hideLoading();
            } else {
                if (playbackState == 2) {
                    ExoPlayerActivity.this.activeReferer = this.val$referer == null ? "" : this.val$referer;
                    ExoPlayerActivity.this.mainHandler.removeCallbacks(ExoPlayerActivity.this.bufferingWatchdog);
                    ExoPlayerActivity.this.mainHandler.postDelayed(ExoPlayerActivity.this.bufferingWatchdog, 18000L);
                    return;
                }
                ExoPlayerActivity.this.mainHandler.removeCallbacks(ExoPlayerActivity.this.bufferingWatchdog);
            }
        }

        @Override // androidx.media3.common.Player.Listener
        public void onIsPlayingChanged(boolean isPlaying) {
            if (isPlaying) {
                ExoPlayerActivity.this.mainHandler.removeCallbacks(ExoPlayerActivity.this.bufferingWatchdog);
                ExoPlayerActivity.this.hideLoading();
            }
        }

        @Override // androidx.media3.common.Player.Listener
        public void onTracksChanged(Tracks tracks) {
            ExoPlayerActivity.this.updateQualityAvailability();
        }

        @Override // androidx.media3.common.Player.Listener
        public void onPlayerError(PlaybackException error) {
            ExoPlayerActivity.this.mainHandler.removeCallbacks(ExoPlayerActivity.this.bufferingWatchdog);
            if (ExoPlayerActivity.this.player != null && (ExoPlayerActivity.this.player.isPlaying() || ExoPlayerActivity.this.player.getPlaybackState() == 3)) {
                ExoPlayerActivity.this.hideLoading();
                return;
            }
            ExoPlayerActivity exoPlayerActivity = ExoPlayerActivity.this;
            final int errorGeneration = exoPlayerActivity.playerErrorGeneration + 1;
            exoPlayerActivity.playerErrorGeneration = errorGeneration;
            Handler handler = ExoPlayerActivity.this.mainHandler;
            final String str = this.val$referer;
            handler.postDelayed(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$2$$ExternalSyntheticLambda0
                @Override // java.lang.Runnable
                public final void run() {
                    AnonymousClass2.this.lambda$onPlayerError$0(errorGeneration, str);
                }
            }, 2500L);
        }

        /* JADX INFO: Access modifiers changed from: private */
        public /* synthetic */ void lambda$onPlayerError$0(int errorGeneration, String referer) {
            if (errorGeneration != ExoPlayerActivity.this.playerErrorGeneration) {
                return;
            }
            if (ExoPlayerActivity.this.player == null || (ExoPlayerActivity.this.prepared && (ExoPlayerActivity.this.player.isPlaying() || ExoPlayerActivity.this.player.getPlaybackState() == 3))) {
                ExoPlayerActivity.this.hideLoading();
            } else {
                ExoPlayerActivity.this.handlePlayerFailure(referer);
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void handlePlayerFailure(final String referer) {
        if (this.failureHandling) {
            return;
        }
        if (this.player != null && (this.player.isPlaying() || this.player.getPlaybackState() == 3)) {
            hideLoading();
            return;
        }
        this.failureHandling = true;
        this.mainHandler.removeCallbacks(this.bufferingWatchdog);
        this.playerErrorGeneration++;
        if (tryNextAlternative()) {
            return;
        }
        startCrossProviderSearch(referer, new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda1
            @Override // java.lang.Runnable
            public final void run() {
                ExoPlayerActivity.this.lambda$handlePlayerFailure$12(referer);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX INFO: renamed from: fallbackToWebView, reason: merged with bridge method [inline-methods] */
    public void lambda$handlePlayerFailure$12(String referer) {
        this.failureHandling = false;
        if (!this.captureStarted) {
            this.validationGeneration++;
            this.prepared = false;
            stopCapturePlayback();
            if (this.player != null) {
                this.player.release();
                this.player = null;
            }
            lambda$onCreate$9(this.originalInput, referer);
            return;
        }
        if (this.captureView != null && this.captureView.getVisibility() == 0) {
            this.status.setText("Buscando enlace reproducible…");
        } else {
            showError("No se pudo reproducir este enlace");
        }
    }

    private void startCrossProviderSearch(String referer, final Runnable noResult) {
        if (this.crossProviderAttempted) {
            noResult.run();
            return;
        }
        this.crossProviderAttempted = true;
        final String providerId = getIntent().getStringExtra(EXTRA_PROVIDER_ID);
        final String episode = getIntent().getStringExtra(EXTRA_EPISODE);
        final String title = this.currentTitle;
        this.status.setText("Este servidor no inició. Buscando el mismo episodio en otras fuentes…");
        this.loadingBox.setVisibility(0);
        this.loading.setVisibility(0);
        new Thread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda3
            @Override // java.lang.Runnable
            public final void run() {
                ExoPlayerActivity.this.lambda$startCrossProviderSearch$14(title, episode, providerId, noResult);
            }
        }, "kawaii-cross-provider-search").start();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$startCrossProviderSearch$14(String title, String episode, String providerId, final Runnable noResult) {
        final List<CrossProviderFallback.Candidate> candidates = CrossProviderFallback.find(title, episode, providerId);
        runOnUiThread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda7
            @Override // java.lang.Runnable
            public final void run() {
                ExoPlayerActivity.this.lambda$startCrossProviderSearch$13(candidates, noResult);
            }
        });
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$startCrossProviderSearch$13(List candidates, Runnable noResult) {
        if (isFinishing()) {
            return;
        }
        Iterator it = candidates.iterator();
        while (it.hasNext()) {
            CrossProviderFallback.Candidate c = (CrossProviderFallback.Candidate) it.next();
            if (c != null && isHttpUrl(c.url) && this.alternativeUrls.size() < 18 && !this.alternativeUrls.contains(c.url)) {
                this.alternativeUrls.add(c.url);
                this.alternativeReferers.put(c.url, c.referer);
                this.alternativeProviderIds.put(c.url, c.providerId);
            }
        }
        this.failureHandling = false;
        if (!tryNextAlternative()) {
            noResult.run();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    /* JADX INFO: renamed from: captureWithWebView, reason: merged with bridge method [inline-methods] */
    public void lambda$onCreate$9(String embed, String referer) {
        if (this.captureStarted || embed == null || embed.trim().isEmpty()) {
            showError("No se pudo obtener un enlace reproducible");
            return;
        }
        this.captureStarted = true;
        this.capturedCandidates.clear();
        this.status.setText("Buscando enlace reproducible…");
        this.loadingBox.setVisibility(0);
        this.loading.setVisibility(0);
        this.captureView.getSettings().setMediaPlaybackRequiresUserGesture(false);
        this.captureView.onResume();
        this.captureView.setVisibility(0);
        this.captureView.bringToFront();
        this.loadingBox.bringToFront();
        this.captureView.setWebViewClient(new AnonymousClass3(referer));
        this.captureView.loadUrl(embed, Collections.singletonMap(HttpHeaders.REFERER, referer == null ? embed : referer));
        this.mainHandler.postDelayed(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda5
            @Override // java.lang.Runnable
            public final void run() {
                ExoPlayerActivity.this.lambda$captureWithWebView$15();
            }
        }, C.DEFAULT_SEEK_FORWARD_INCREMENT_MS);
    }

    /* JADX INFO: renamed from: com.example.animestreaming.ExoPlayerActivity$3, reason: invalid class name */
    class AnonymousClass3 extends WebViewClient {
        final /* synthetic */ String val$referer;

        AnonymousClass3(String str) {
            this.val$referer = str;
        }

        @Override // android.webkit.WebViewClient
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return false;
        }

        @Override // android.webkit.WebViewClient
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String u = request.getUrl() == null ? "" : request.getUrl().toString();
            if (ExtractorHub.isPlayable(u)) {
                ExoPlayerActivity.this.validateCapturedCandidate(u, this.val$referer);
            }
            return super.shouldInterceptRequest(view, request);
        }

        @Override // android.webkit.WebViewClient
        public void onPageFinished(WebView view, String url) {
            final String str = this.val$referer;
            view.evaluateJavascript("(function(){var q='video,video source,source,iframe,[data-video-url],[data-video],[data-src],[data-file],[data-url],[data-embed]';var a=document.querySelectorAll(q);for(var i=0;i<a.length;i++){var x=a[i];var u=x.currentSrc||x.src||x.getAttribute('data-video-url')||x.getAttribute('data-video')||x.getAttribute('data-src')||x.getAttribute('data-file')||x.getAttribute('data-url')||x.getAttribute('data-embed')||'';if(/\\.(m3u8|mp4|mpd)(?:[?#]|$)|\\/(?:hls_playlist|stream)\\//i.test(u))return u;}return '';})()", new ValueCallback() { // from class: com.example.animestreaming.ExoPlayerActivity$3$$ExternalSyntheticLambda0
                @Override // android.webkit.ValueCallback
                public final void onReceiveValue(Object obj) {
                    AnonymousClass3.this.lambda$onPageFinished$0(str, (String) obj);
                }
            });
        }

        /* JADX INFO: Access modifiers changed from: private */
        public /* synthetic */ void lambda$onPageFinished$0(String referer, String value) {
            if (value != null) {
                String u = value.replace("\\\"", "").replaceAll("^\"|\"$", "");
                if (ExtractorHub.isPlayable(u)) {
                    ExoPlayerActivity.this.validateCapturedCandidate(u, referer);
                }
            }
        }

        @Override // android.webkit.WebViewClient
        public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
            if (ExoPlayerActivity.this.prepared || ExoPlayerActivity.this.streamCaptured || ExoPlayerActivity.this.captureHasPlayablePlayer()) {
                return;
            }
            ExoPlayerActivity.this.status.setText("Buscando enlace reproducible…");
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$captureWithWebView$15() {
        if (!this.prepared && this.captureStarted && !captureHasPlayablePlayer() && !tryNextAlternative()) {
            showError("No se encontró un enlace reproducible en este servidor");
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void validateCapturedCandidate(String url, final String referer) {
        if (url == null || url.trim().isEmpty()) {
            return;
        }
        final String candidate = url.trim();
        synchronized (this.capturedCandidates) {
            if (this.capturedCandidates.add(candidate)) {
                final int generation = this.validationGeneration;
                new Thread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda0
                    @Override // java.lang.Runnable
                    public final void run() {
                        ExoPlayerActivity.this.lambda$validateCapturedCandidate$17(candidate, referer, generation);
                    }
                }, "kawaii-stream-probe").start();
            }
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$validateCapturedCandidate$17(String candidate, final String referer, final int generation) {
        try {
            ExtractorHub.Resolved r = ExtractorHub.resolveDetailed(candidate, referer);
            if (r != null && !r.needsWebView) {
                final String local = StreamProxy.localize(r.url, r.headers);
                final StreamValidator.Result result = StreamValidator.probe(local, null);
                try {
                    runOnUiThread(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda10
                        @Override // java.lang.Runnable
                        public final void run() {
                            ExoPlayerActivity.this.lambda$validateCapturedCandidate$16(generation, result, local, referer);
                        }
                    });
                } catch (Exception e) {
                }
            }
        } catch (Exception e2) {
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$validateCapturedCandidate$16(int generation, StreamValidator.Result result, String local, String referer) {
        if (generation != this.validationGeneration || this.prepared) {
            return;
        }
        if (!result.isMedia()) {
            if (result.status == StreamValidator.Status.PREMIUM_REQUIRED || result.status == StreamValidator.Status.AUTH_REQUIRED) {
                this.status.setText("Acceso requerido\n\n" + result.message);
                return;
            }
            return;
        }
        prepare(local, referer);
    }

    private boolean tryNextAlternative() {
        if (this.alternativeUrls.isEmpty() || isFinishing()) {
            return false;
        }
        String candidate = this.alternativeUrls.remove(0);
        String candidateReferer = this.alternativeReferers.remove(candidate);
        String candidateProviderId = this.alternativeProviderIds.remove(candidate);
        if (candidateReferer == null || candidateReferer.trim().isEmpty()) {
            candidateReferer = getIntent().getStringExtra(EXTRA_REFERER);
        }
        if (candidateProviderId == null || candidateProviderId.trim().isEmpty()) {
            candidateProviderId = getIntent().getStringExtra(EXTRA_PROVIDER_ID);
        }
        JSONArray remaining = new JSONArray();
        for (String url : this.alternativeUrls) {
            remaining.put(url);
        }
        Intent intent = new Intent(this, (Class<?>) ExoPlayerActivity.class);
        intent.putExtra(EXTRA_URL, candidate);
        intent.putExtra(EXTRA_RESOLVE_INPUT, candidate);
        intent.putExtra(EXTRA_TITLE, this.currentTitle == null ? "Anime" : this.currentTitle);
        intent.putExtra(EXTRA_REFERER, candidateReferer == null ? "" : candidateReferer);
        intent.putExtra(EXTRA_PROVIDER_ID, candidateProviderId != null ? candidateProviderId : "");
        intent.putExtra(EXTRA_ANIME_ID, getIntent().getStringExtra(EXTRA_ANIME_ID));
        intent.putExtra(EXTRA_EPISODE, getIntent().getStringExtra(EXTRA_EPISODE));
        intent.putExtra(EXTRA_ALTERNATIVE_URLS, remaining.toString());
        intent.putExtra(EXTRA_ALTERNATIVE_REFERERS, candidateMetadataJson(this.alternativeReferers));
        intent.putExtra(EXTRA_ALTERNATIVE_PROVIDERS, candidateMetadataJson(this.alternativeProviderIds));
        intent.putExtra(EXTRA_CROSS_PROVIDER_ATTEMPTED, this.crossProviderAttempted);
        intent.putExtra(EXTRA_PREVIOUS_URL, this.previousUrl);
        intent.putExtra(EXTRA_PREVIOUS_TITLE, this.previousTitle);
        intent.putExtra(EXTRA_NEXT_URL, this.nextUrl);
        intent.putExtra(EXTRA_NEXT_TITLE, this.nextTitle);
        startActivity(intent);
        finish();
        return true;
    }

    private static void readCandidateMetadata(String json, Map<String, String> output) {
        if (json == null || json.trim().isEmpty()) {
            return;
        }
        try {
            JSONObject o = new JSONObject(json);
            Iterator<String> keys = o.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                String v = o.optString(k, "").trim();
                if (!k.trim().isEmpty() && !v.isEmpty()) {
                    output.put(k, v);
                }
            }
        } catch (Exception e) {
        }
    }

    private static String candidateMetadataJson(Map<String, String> values) {
        JSONObject o = new JSONObject();
        try {
            for (Map.Entry<String, String> e : values.entrySet()) {
                if (e.getKey() != null && e.getValue() != null) {
                    o.put(e.getKey(), e.getValue());
                }
            }
        } catch (Exception e2) {
        }
        return o.toString();
    }

    private boolean isHttpUrl(String value) {
        if (value == null || value.trim().isEmpty()) {
            return false;
        }
        String scheme = Uri.parse(value.trim()).getScheme();
        return "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public boolean captureHasPlayablePlayer() {
        return this.player != null && (this.player.isPlaying() || this.player.getPlaybackState() == 3);
    }

    private void showError(String message) {
        this.playerErrorGeneration++;
        stopCapturePlayback();
        if (this.captureView != null) {
            this.captureView.setVisibility(8);
        }
        this.loadingBox.setVisibility(0);
        this.loadingBox.bringToFront();
        this.loading.setVisibility(8);
        this.status.setVisibility(0);
        this.status.setText("Error del reproductor\n\n" + (message == null ? "Enlace no compatible" : message));
        this.loadingBox.setAlpha(0.0f);
        this.loadingBox.animate().alpha(1.0f).setDuration(260L).start();
    }

    private void stopCapturePlayback() {
        if (this.captureView == null) {
            return;
        }
        this.captureView.evaluateJavascript("(function(){try{document.querySelectorAll('video,audio').forEach(function(m){m.pause();m.muted=true;});}catch(e){}})()", null);
        this.captureView.onPause();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void hideLoading() {
        if (this.loadingBox != null && this.loadingBox.getVisibility() == 0) {
            this.loadingBox.animate().alpha(0.0f).setDuration(220L).withEndAction(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda8
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.this.lambda$hideLoading$18();
                }
            }).start();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$hideLoading$18() {
        this.loadingBox.setVisibility(8);
        this.loadingBox.setAlpha(1.0f);
    }

    private Button redButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextColor(-1);
        b.setTextSize(11.0f);
        b.setAllCaps(false);
        b.setPadding(14, 0, 14, 0);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0);
        bg.setCornerRadius(999.0f);
        bg.setStroke(dp(1), -1);
        b.setBackground(bg);
        b.setStateListAnimator(null);
        return b;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void tintProgressBarRed() {
        if (this.playerView == null) {
            return;
        }
        View progress = this.playerView.findViewById(R.id.exo_progress);
        if (progress instanceof DefaultTimeBar) {
            DefaultTimeBar bar = (DefaultTimeBar) progress;
            bar.setPlayedColor(Color.rgb(235, 38, 58));
            bar.setScrubberColor(Color.rgb(255, 105, 105));
            bar.setBufferedColor(Color.rgb(145, 48, 58));
            bar.setUnplayedColor(Color.argb(125, 255, 255, 255));
        }
    }

    private void syncSkipControls(boolean visible) {
        final View parent;
        if (this.skipOpeningButton == null || this.skipEndingButton == null || (parent = (View) this.skipOpeningButton.getParent()) == null) {
            return;
        }
        if (visible) {
            parent.setVisibility(0);
            parent.animate().alpha(1.0f).setDuration(220L).start();
        } else {
            parent.animate().alpha(0.0f).setDuration(180L).withEndAction(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda23
                @Override // java.lang.Runnable
                public final void run() {
                    parent.setVisibility(4);
                }
            }).start();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void updateQualityAvailability() {
        if (this.player == null || this.qualityButton == null) {
            return;
        }
        int available = 0;
        UnmodifiableIterator<Tracks.Group> it = this.player.getCurrentTracks().getGroups().iterator();
        while (it.hasNext()) {
            Tracks.Group group = it.next();
            if (group.getType() == 2) {
                for (int i = 0; i < group.length; i++) {
                    if (group.isTrackSupported(i)) {
                        available++;
                    }
                }
            }
        }
        this.qualityButton.setVisibility(available > 1 ? 0 : 8);
    }

    private void showQualityDialog() {
        if (this.player == null || this.qualityButton == null || this.qualityButton.getVisibility() != 0) {
            return;
        }
        try {
            new TrackSelectionDialogBuilder(this, "Calidad de video", this.player, 2).setAllowAdaptiveSelections(true).setAllowMultipleOverrides(false).setShowDisableOption(false).build().show();
        } catch (Exception e) {
        }
    }

    private void showSpeedDialog() {
        if (this.player == null) {
            return;
        }
        final float[] speeds = {0.75f, 1.0f, 1.25f, 1.5f, 1.75f, 2.0f};
        final String[] labels = {"0.75×", "1×", "1.25×", "1.5×", "1.75×", "2×"};
        int checked = 1;
        for (int i = 0; i < speeds.length; i++) {
            if (Math.abs(speeds[i] - this.playbackSpeed) < 0.01f) {
                checked = i;
            }
        }
        new AlertDialog.Builder(this).setTitle("Velocidad de reproducción").setSingleChoiceItems(labels, checked, new DialogInterface.OnClickListener() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda11
            @Override // android.content.DialogInterface.OnClickListener
            public final void onClick(DialogInterface dialogInterface, int i2) {
                ExoPlayerActivity.this.lambda$showSpeedDialog$20(speeds, labels, dialogInterface, i2);
            }
        }).setNegativeButton("Cerrar", (DialogInterface.OnClickListener) null).show();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$showSpeedDialog$20(float[] speeds, String[] labels, DialogInterface dialog, int which) {
        this.playbackSpeed = speeds[which];
        this.player.setPlaybackParameters(new PlaybackParameters(this.playbackSpeed));
        this.speedButton.setText(labels[which]);
        dialog.dismiss();
    }

    private String extractEpisodeLabel(String title) {
        if (title == null) {
            return "";
        }
        Matcher m = Pattern.compile("(?i)(episodio\\s+[^·]+|episode\\s+[^·]+)").matcher(title);
        return m.find() ? m.group(1).trim() : "";
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void updateSmartEndingButton() {
        if (this.player == null || this.skipEndingButton == null) {
            return;
        }
        long duration = this.player.getDuration();
        long position = this.player.getCurrentPosition();
        animateSmartButton(this.skipEndingButton, duration > 180000 && position > duration / 2 && duration - position <= 150000);
    }

    /* JADX INFO: Access modifiers changed from: private */
    public void updateSmartOpeningButton() {
        if (this.player == null || this.skipOpeningButton == null) {
            return;
        }
        long duration = this.player.getDuration();
        long position = this.player.getCurrentPosition();
        animateSmartButton(this.skipOpeningButton, duration > 600000 && position >= 0 && position < 150000);
    }

    private void animateSmartButton(final Button button, boolean show) {
        if (button == null) {
            return;
        }
        if (show) {
            if (button.getVisibility() != 0) {
                button.setAlpha(0.0f);
                button.setVisibility(0);
                button.animate().alpha(1.0f).setDuration(220L).start();
                return;
            }
            return;
        }
        if (button.getVisibility() == 0) {
            button.animate().alpha(0.0f).setDuration(180L).withEndAction(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda2
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.lambda$animateSmartButton$21(button);
                }
            }).start();
        }
    }

    static /* synthetic */ void lambda$animateSmartButton$21(Button button) {
        button.setVisibility(8);
        button.setAlpha(1.0f);
    }

    private void skipOpening() {
        if (this.player == null) {
            return;
        }
        this.player.seekTo(90000L);
        if (this.skipOpeningButton != null) {
            this.skipOpeningButton.animate().alpha(0.0f).setDuration(180L).withEndAction(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda9
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.this.lambda$skipOpening$22();
                }
            }).start();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$skipOpening$22() {
        this.skipOpeningButton.setVisibility(8);
        this.skipOpeningButton.setAlpha(1.0f);
    }

    private void skipEnding() {
        if (this.player == null) {
            return;
        }
        long duration = this.player.getDuration();
        if (duration > 0) {
            this.player.seekTo(Math.max(0L, duration - 8000));
        }
        if (this.skipEndingButton != null) {
            this.skipEndingButton.animate().alpha(0.0f).setDuration(180L).withEndAction(new Runnable() { // from class: com.example.animestreaming.ExoPlayerActivity$$ExternalSyntheticLambda4
                @Override // java.lang.Runnable
                public final void run() {
                    ExoPlayerActivity.this.lambda$skipEnding$23();
                }
            }).start();
        }
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$skipEnding$23() {
        this.skipEndingButton.setVisibility(8);
    }

    private void openNeighbor(boolean next) {
        String str;
        String targetUrl = next ? this.nextUrl : this.previousUrl;
        if (targetUrl == null || targetUrl.trim().isEmpty()) {
            return;
        }
        String targetTitle = next ? this.nextTitle : this.previousTitle;
        Intent intent = new Intent(this, (Class<?>) ExoPlayerActivity.class);
        intent.putExtra(EXTRA_URL, targetUrl);
        intent.putExtra(EXTRA_RESOLVE_INPUT, targetUrl);
        if (targetTitle == null) {
            str = next ? "Siguiente episodio" : "Episodio anterior";
        } else {
            str = targetTitle;
        }
        intent.putExtra(EXTRA_TITLE, str);
        intent.putExtra(EXTRA_REFERER, getIntent().getStringExtra(EXTRA_REFERER));
        intent.putExtra(EXTRA_PROVIDER_ID, getIntent().getStringExtra(EXTRA_PROVIDER_ID));
        intent.putExtra(EXTRA_ANIME_ID, getIntent().getStringExtra(EXTRA_ANIME_ID));
        if (next) {
            intent.putExtra(EXTRA_PREVIOUS_URL, this.originalInput);
            intent.putExtra(EXTRA_PREVIOUS_TITLE, this.currentTitle);
        } else {
            intent.putExtra(EXTRA_NEXT_URL, this.originalInput);
            intent.putExtra(EXTRA_NEXT_TITLE, this.currentTitle);
        }
        startActivity(intent);
        finish();
    }

    private void enterImmersiveMode() {
        getWindow().setFlags(1024, 1024);
        getWindow().getDecorView().setSystemUiVisibility(5894);
        if (Build.VERSION.SDK_INT >= 30 && getWindow().getInsetsController() != null) {
            getWindow().getInsetsController().hide(WindowInsets.Type.systemBars());
            getWindow().getInsetsController().setSystemBarsBehavior(2);
        }
    }

    @Override // android.app.Activity, android.view.Window.Callback
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enterImmersiveMode();
        }
    }

    @Override // android.app.Activity
    protected void onStop() {
        super.onStop();
        if (this.player != null) {
            this.player.pause();
        }
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        this.validationGeneration++;
        this.endingHandler.removeCallbacksAndMessages(null);
        this.mainHandler.removeCallbacks(this.bufferingWatchdog);
        if (this.player != null) {
            this.player.release();
            this.player = null;
        }
        if (this.captureView != null) {
            this.captureView.stopLoading();
            this.captureView.destroy();
            this.captureView = null;
        }
        getWindow().clearFlags(128);
        super.onDestroy();
    }
}
