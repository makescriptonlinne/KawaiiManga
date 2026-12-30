package com.kawaiimanga.app;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.util.Locale;

/* JADX INFO: loaded from: classes4.dex */
public final class AnimePageActivity extends Activity {
    public static final String EXTRA_PROVIDER = "anime_page_provider";
    public static final String EXTRA_TITLE = "anime_page_title";
    public static final String EXTRA_URL = "anime_page_url";
    private TextView pageHost;
    private TextView pageTitle;
    private ProgressBar progress;
    private WebView webView;

    private static int dp(Activity activity, int value) {
        return (int) ((value * activity.getResources().getDisplayMetrics().density) + 0.5f);
    }

    /* JADX INFO: Access modifiers changed from: private */
    private static boolean isHttp(Uri uri) {
        if (uri == null) {
            return false;
        }
        String scheme = uri.getScheme();
        return "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme);
    }

    private static boolean isAdultProvider(String provider) {
        return "erome".equals(provider) || "pornhub".equals(provider) || "hentaila".equals(provider);
    }

    private static boolean hostOrSubdomain(String host, String domain) {
        String value = host == null ? "" : host.toLowerCase(Locale.ROOT);
        return value.equals(domain) || value.endsWith("." + domain);
    }

    private static boolean isAllowedAdultUrl(String provider, Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null
                || uri.getUserInfo() != null || (uri.getPort() != -1 && uri.getPort() != 443)) {
            return false;
        }
        String host = uri.getHost();
        if ("erome".equals(provider)) return hostOrSubdomain(host, "erome.com");
        if ("pornhub".equals(provider)) return hostOrSubdomain(host, "pornhub.com");
        if ("hentaila".equals(provider)) return hostOrSubdomain(host, "hentaila.io");
        return false;
    }

    @Override // android.app.Activity
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(12, 11, 18));
        getWindow().setNavigationBarColor(Color.rgb(12, 11, 18));
        String url = getIntent().getStringExtra(EXTRA_URL);
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        String provider = getIntent().getStringExtra(EXTRA_PROVIDER);
        Uri requested = url == null ? null : Uri.parse(url.trim());
        if (isHttp(requested) && provider != null && !provider.trim().isEmpty()
                && (!isAdultProvider(provider) || isAllowedAdultUrl(provider, requested))) {
            LinearLayout root = new LinearLayout(this);
            root.setOrientation(1);
            root.setBackgroundColor(Color.rgb(12, 11, 18));
            root.setLayoutParams(new LinearLayout.LayoutParams(-1, -1));
            LinearLayout toolbar = new LinearLayout(this);
            toolbar.setOrientation(0);
            toolbar.setGravity(16);
            toolbar.setPadding(dp(this, 12), 0, dp(this, 12), 0);
            toolbar.setBackgroundColor(Color.rgb(23, 21, 32));
            toolbar.setLayoutParams(new LinearLayout.LayoutParams(-1, dp(this, 58)));
            TextView back = new TextView(this);
            back.setText("‹  Volver");
            back.setTextColor(Color.rgb(255, 121, 174));
            back.setTextSize(15.0f);
            back.setTypeface(Typeface.DEFAULT, 1);
            back.setGravity(16);
            back.setPadding(0, 0, dp(this, 12), 0);
            toolbar.addView(back, new LinearLayout.LayoutParams(dp(this, 88), -1));
            back.setOnClickListener(new View.OnClickListener() { // from class: com.kawaiimanga.app.AnimePageActivity$$ExternalSyntheticLambda0
                @Override // android.view.View.OnClickListener
                public final void onClick(View view) {
                    AnimePageActivity.this.lambda$onCreate$0(view);
                }
            });
            LinearLayout labels = new LinearLayout(this);
            labels.setOrientation(1);
            labels.setGravity(16);
            toolbar.addView(labels, new LinearLayout.LayoutParams(0, -1, 1.0f));
            this.pageTitle = new TextView(this);
            this.pageTitle.setText((title == null || title.trim().isEmpty()) ? "Página del proveedor" : title.trim());
            this.pageTitle.setTextColor(-1);
            this.pageTitle.setTextSize(14.0f);
            this.pageTitle.setTypeface(Typeface.DEFAULT, 1);
            this.pageTitle.setMaxLines(1);
            labels.addView(this.pageTitle, new LinearLayout.LayoutParams(-1, -2));
            this.pageHost = new TextView(this);
            this.pageHost.setTextColor(Color.rgb(175, 169, 190));
            this.pageHost.setTextSize(11.0f);
            this.pageHost.setMaxLines(1);
            labels.addView(this.pageHost, new LinearLayout.LayoutParams(-1, -2));
            this.progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            this.progress.setMax(100);
            this.progress.setIndeterminate(false);
            root.addView(this.progress, new LinearLayout.LayoutParams(-1, dp(this, 3)));
            this.webView = new WebView(this);
            this.webView.setBackgroundColor(Color.rgb(12, 11, 18));
            this.webView.setOverScrollMode(2);
            this.webView.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1.0f));
            WebSettings settings = this.webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(false);
            settings.setAllowContentAccess(false);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setLoadsImagesAutomatically(true);
            settings.setBlockNetworkImage(false);
            settings.setSupportMultipleWindows(false);
            settings.setJavaScriptCanOpenWindowsAutomatically(false);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
            settings.setMixedContentMode(1);
            CookieManager.getInstance().setAcceptCookie(true);
            CookieManager.getInstance().setAcceptThirdPartyCookies(this.webView, true);
            this.webView.setWebChromeClient(new WebChromeClient() { // from class: com.kawaiimanga.app.AnimePageActivity.1
                @Override // android.webkit.WebChromeClient
                public void onProgressChanged(WebView view, int value) {
                    if (AnimePageActivity.this.progress == null) {
                        return;
                    }
                    AnimePageActivity.this.progress.setProgress(value);
                    AnimePageActivity.this.progress.setVisibility(value >= 100 ? 8 : 0);
                }
            });
            this.webView.setWebViewClient(new WebViewClient() { // from class: com.kawaiimanga.app.AnimePageActivity.2
                @Override // android.webkit.WebViewClient
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    Uri next = request.getUrl();
                    return !AnimePageActivity.isHttp(next)
                            || (AnimePageActivity.isAdultProvider(provider) && !AnimePageActivity.isAllowedAdultUrl(provider, next));
                }

                @Override // android.webkit.WebViewClient
                public boolean shouldOverrideUrlLoading(WebView view, String nextUrl) {
                    Uri next = Uri.parse(nextUrl);
                    return !AnimePageActivity.isHttp(next)
                            || (AnimePageActivity.isAdultProvider(provider) && !AnimePageActivity.isAllowedAdultUrl(provider, next));
                }

                @Override // android.webkit.WebViewClient
                public void onPageStarted(WebView view, String nextUrl, Bitmap icon) {
                    super.onPageStarted(view, nextUrl, icon);
                    if (AnimePageActivity.this.pageHost != null) {
                        Uri current = Uri.parse(nextUrl);
                        AnimePageActivity.this.pageHost.setText(current.getHost() == null ? "" : current.getHost());
                    }
                    if (AnimePageActivity.this.progress != null) {
                        AnimePageActivity.this.progress.setVisibility(0);
                    }
                }
            });
            root.addView(this.webView);
            setContentView(root);
            this.pageHost.setText(requested.getHost() == null ? "" : requested.getHost());
            this.webView.loadUrl(requested.toString());
            return;
        }
        finish();
    }

    /* JADX INFO: Access modifiers changed from: private */
    public /* synthetic */ void lambda$onCreate$0(View v) {
        finish();
    }

    @Override // android.app.Activity
    public void onBackPressed() {
        if (this.webView == null || !this.webView.canGoBack()) {
            super.onBackPressed();
        } else {
            this.webView.goBack();
        }
    }

    @Override // android.app.Activity
    protected void onDestroy() {
        if (this.webView != null) {
            this.webView.stopLoading();
            this.webView.loadUrl("about:blank");
            this.webView.clearHistory();
            this.webView.removeAllViews();
            this.webView.destroy();
            this.webView = null;
        }
        super.onDestroy();
    }
}
