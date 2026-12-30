package com.example.animestreaming;

import androidx.media3.common.MimeTypes;
import com.google.common.net.HttpHeaders;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;

/** Performs a bounded HTTP probe before handing a candidate stream to ExoPlayer. */
public final class StreamValidator {
    public enum Status {
        OK,
        AUTH_REQUIRED,
        PREMIUM_REQUIRED,
        NOT_FOUND,
        NOT_MEDIA,
        NETWORK_ERROR,
        INVALID_URL
    }

    public static final class Result {
        public final boolean dash;
        public final boolean hls;
        public final long length;
        public final String message;
        public final String mime;
        public final Status status;

        private Result(Status status, String message, String mime, long length, boolean hls, boolean dash) {
            this.status = status;
            this.message = message;
            this.mime = mime;
            this.length = length;
            this.hls = hls;
            this.dash = dash;
        }

        static Result of(Status status, String message, String mime, long length, boolean hls, boolean dash) {
            return new Result(status, message, mime, length, hls, dash);
        }

        public boolean isMedia() {
            return status == Status.OK && mime != null && !mime.startsWith("image/")
                    && !mime.contains("html") && !mime.contains("json");
        }
    }

    private StreamValidator() { }

    public static Result probe(String url, String referer) {
        if (url == null || !url.matches("(?i)^https?://.+")) {
            return Result.of(Status.INVALID_URL, "URL no válida", "", 0L, false, false);
        }

        boolean loopback = url.startsWith("http://127.0.0.1:") || url.startsWith("http://localhost:");
        boolean hlsUrl = ExtractorHub.isHlsUrl(url);
        boolean dashUrl = url.toLowerCase(Locale.ROOT).contains(".mpd");
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(url).openConnection();
            connection.setInstanceFollowRedirects(true);
            connection.setConnectTimeout(7000);
            connection.setReadTimeout(9000);
            connection.setRequestProperty(HttpHeaders.RANGE, "bytes=0-65535");
            connection.setRequestProperty(HttpHeaders.ACCEPT_ENCODING, "identity");
            Map<String, String> headers = loopback
                    ? Collections.singletonMap(HttpHeaders.ACCEPT, "*/*")
                    : HostRules.media(url, referer);
            for (Map.Entry<String, String> entry : headers.entrySet()) {
                connection.setRequestProperty(entry.getKey(), entry.getValue());
            }

            int code = connection.getResponseCode();
            String mime = connection.getContentType() == null
                    ? "" : connection.getContentType().toLowerCase(Locale.ROOT);
            long length = connection.getContentLength();
            if (code == 401 || code == 407) {
                return Result.of(Status.AUTH_REQUIRED, "El host exige inicio de sesión", mime, length, hlsUrl, dashUrl);
            }
            if (code == 402 || code == 403) {
                return Result.of(Status.PREMIUM_REQUIRED, "Acceso restringido (HTTP " + code + ")", mime, length, hlsUrl, dashUrl);
            }
            if (code == 404 || code == 410) {
                return Result.of(Status.NOT_FOUND, "El enlace caducó (HTTP " + code + ")", mime, length, hlsUrl, dashUrl);
            }
            if (code != HttpURLConnection.HTTP_OK && code != HttpURLConnection.HTTP_PARTIAL) {
                return Result.of(Status.NOT_MEDIA, "Respuesta inesperada (HTTP " + code + ")", mime, length, hlsUrl, dashUrl);
            }
            if (mime.startsWith("image/") || mime.contains("html")) {
                return Result.of(Status.NOT_MEDIA, "La URL devolvió " + mime, mime, length, hlsUrl, dashUrl);
            }

            byte[] head = new byte[4096];
            int count;
            try (InputStream input = connection.getInputStream()) {
                count = input.read(head);
            }
            if (count <= 0) {
                return Result.of(Status.NOT_MEDIA, "Respuesta vacía", mime, length, hlsUrl, dashUrl);
            }

            String sample = new String(head, 0, count, StandardCharsets.UTF_8);
            if (hlsUrl || mime.contains("mpegurl")) {
                if (!sample.contains("#EXTM3U")) {
                    return Result.of(Status.NOT_MEDIA, "El manifiesto no es HLS", mime, length, true, false);
                }
                if (sample.contains("#EXTINF") || sample.contains("#EXT-X-STREAM-INF")) {
                    return Result.of(Status.OK, "HLS válido", "application/vnd.apple.mpegurl", length, true, false);
                }
                return Result.of(Status.NOT_MEDIA, "El manifiesto HLS está vacío", mime, length, true, false);
            }

            if (dashUrl || sample.contains("<MPD") || sample.contains("<mpd")) {
                return Result.of(Status.OK, "DASH válido", MimeTypes.APPLICATION_MPD, length, false, true);
            }

            String mediaMime = mime.isEmpty() ? MimeTypes.VIDEO_MP4 : mime;
            return Result.of(Status.OK, "Media progresiva", mediaMime, length, false, false);
        } catch (Exception error) {
            String message = error.getMessage() == null ? "Error de red" : error.getMessage();
            return Result.of(Status.NETWORK_ERROR, message, "", 0L, hlsUrl, dashUrl);
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }
}
