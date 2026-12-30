package com.kawaiimanga.app;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.Semaphore;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.CipherOutputStream;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Private, encrypted chapter store. No files are written to shared Downloads or MediaStore. */
final class OfflineVault {
    interface Progress {
        void onProgress(int completed, int total);
    }

    private static final String KEY_ALIAS = "kawaiimanga_offline_vault_v1";
    private static final int MAX_PAGES = 2000;
    private static final int MAX_PARALLEL_PAGES = 3;
    private static final long MAX_PAGE_BYTES = 30L * 1024L * 1024L;
    private static final long MAX_CHAPTER_BYTES = 300L * 1024L * 1024L;
    private static final int MAX_CACHED_CHAPTER_INDEXES = 32;
    private static final Semaphore GLOBAL_PAGE_SLOTS = new Semaphore(MAX_PARALLEL_PAGES, true);
    private static final ConcurrentHashMap<String, Object> CHAPTER_LOCKS = new ConcurrentHashMap<>();
    private final File root;
    private final Object keyLock = new Object();
    private volatile SecretKey cachedKey;
    private final LinkedHashMap<String, CachedPageMetadata> pageMetadataCache = new LinkedHashMap<>(16, 0.75f, true);

    private static final class CachedPageMetadata {
        final long length;
        final long modified;
        final int pages;
        final String[] mimes;
        CachedPageMetadata(long length, long modified, int pages, String[] mimes) {
            this.length = length; this.modified = modified; this.pages = pages; this.mimes = mimes;
        }
    }

    OfflineVault(Context context) {
        root = new File(context.getNoBackupFilesDir(), "offline_vault_v1");
        if (!root.exists() && !root.mkdirs()) throw new IllegalStateException("No se pudo crear el almacén privado");
        recoverInterruptedCommits();
    }

    private Object chapterLock(String id) {
        Object created = new Object();
        Object existing = CHAPTER_LOCKS.putIfAbsent(id, created);
        return existing == null ? created : existing;
    }

    private void recoverInterruptedCommits() {
        File[] entries = root.listFiles();
        if (entries == null) return;
        for (File entry : entries) {
            String name = entry.getName();
            if (name.matches("[a-f0-9]{64}\\.tmp-.*")) deleteTree(entry);
            else if (name.matches("[a-f0-9]{64}\\.backup-.*")) {
                String id = name.substring(0, 64);
                File target = new File(root, id);
                if (!target.exists()) entry.renameTo(target); else deleteTree(entry);
            }
        }
    }

    private SecretKey key() throws Exception {
        SecretKey key = cachedKey;
        if (key != null) return key;
        synchronized (keyLock) {
            key = cachedKey;
            if (key != null) return key;
            KeyStore store = KeyStore.getInstance("AndroidKeyStore");
            store.load(null);
            if (store.containsAlias(KEY_ALIAS)) key = (SecretKey) store.getKey(KEY_ALIAS, null);
            else {
                KeyGenerator gen = KeyGenerator.getInstance("AES", "AndroidKeyStore");
                KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(KEY_ALIAS,
                        KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                        .setKeySize(256)
                        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                        .setRandomizedEncryptionRequired(true)
                        .build();
                gen.init(spec);
                key = gen.generateKey();
            }
            if (key == null) throw new IllegalStateException("No se pudo recuperar la clave del almacén seguro");
            cachedKey = key;
            return key;
        }
    }

    static boolean supports(String source) {
        return source != null && new HashSet<>(Arrays.asList(
                "mangadex", "manhwaweb", "mangapill", "hitomi", "leermanhwas", "nhentai"
        )).contains(source);
    }

    private static String host(String value) throws Exception {
        URL url = new URL(value);
        String protocol = url.getProtocol().toLowerCase(Locale.ROOT);
        if (!"https".equals(protocol) || url.getUserInfo() != null || url.getHost() == null) {
            throw new SecurityException("Solo se aceptan URL HTTPS públicas sin credenciales embebidas");
        }
        return url.getHost().toLowerCase(Locale.ROOT);
    }

    private static boolean domain(String host, String domain) {
        return host.equals(domain) || host.endsWith("." + domain);
    }

    private static boolean allowedHost(String source, String host) {
        if ("mangadex".equals(source)) return domain(host, "mangadex.org") || domain(host, "mangadex.network");
        if ("manhwaweb".equals(source)) return domain(host, "manhwaweb.com") || host.equals("img1mw.xyz") || host.equals("img2mw.xyz");
        if ("mangapill".equals(source)) return domain(host, "mangapill.com") || domain(host, "readdetectiveconan.com");
        if ("hitomi".equals(source)) return domain(host, "hitomi.la") || domain(host, "gold-usergeneratedcontent.net");
        if ("leermanhwas".equals(source)) return domain(host, "leermanhwas.com");
        if ("nhentai".equals(source)) return domain(host, "nhentai.net");
        return false;
    }

    private static String referer(String source) {
        if ("mangadex".equals(source)) return "https://mangadex.org/";
        if ("manhwaweb".equals(source)) return "https://manhwaweb.com/";
        if ("mangapill".equals(source)) return "https://mangapill.com/";
        if ("hitomi".equals(source)) return "https://hitomi.la/";
        if ("leermanhwas".equals(source)) return "https://leermanhwas.com/";
        return "https://nhentai.net/";
    }

    private static String safeId(String value) {
        return value != null && value.matches("[a-f0-9]{64}") ? value : null;
    }

    private static String digest(String value) throws Exception {
        byte[] bytes = MessageDigest.getInstance("SHA-256").digest(value.getBytes("UTF-8"));
        StringBuilder out = new StringBuilder(64);
        for (byte b : bytes) out.append(String.format(Locale.ROOT, "%02x", b & 255));
        return out.toString();
    }

    private Cipher cipher(int mode, byte[] iv) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        if (mode == Cipher.ENCRYPT_MODE) cipher.init(mode, key());
        else cipher.init(mode, key(), new GCMParameterSpec(128, iv));
        return cipher;
    }

    private File encryptBytes(File destination, byte[] value) throws Exception {
        File temp = new File(destination.getParentFile(), destination.getName() + ".part");
        Cipher cipher = cipher(Cipher.ENCRYPT_MODE, null);
        byte[] iv = cipher.getIV();
        try (FileOutputStream file = new FileOutputStream(temp)) {
            file.write(iv);
            try (CipherOutputStream encrypted = new CipherOutputStream(file, cipher)) {
                encrypted.write(value);
            }
        }
        if (!temp.renameTo(destination)) {
            temp.delete();
            throw new IllegalStateException("No se pudo finalizar el archivo cifrado");
        }
        return destination;
    }

    private byte[] decryptBytes(File file, int limit) throws Exception {
        if (!file.isFile() || file.length() < 29 || file.length() > (long) limit + 64L) throw new IllegalStateException("Archivo offline incompleto o fuera de límites");
        byte[] iv = new byte[12];
        try (FileInputStream in = new FileInputStream(file)) {
            if (in.read(iv) != iv.length) throw new IllegalStateException("Vector de cifrado incompleto");
            CipherInputStream decrypted = new CipherInputStream(in, cipher(Cipher.DECRYPT_MODE, iv));
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16384];
            int count;
            while ((count = decrypted.read(buffer)) != -1) {
                if (out.size() + count > limit) throw new IllegalStateException("Archivo offline supera el límite de lectura");
                out.write(buffer, 0, count);
            }
            decrypted.close();
            return out.toByteArray();
        }
    }

    private void rememberPageMetadata(String id, File file, JSONObject metadata) {
        int pages = metadata.optInt("pages", 0);
        if (!id.equals(metadata.optString("id", "")) || pages < 1 || pages > MAX_PAGES) return;
        JSONArray storedMimes = metadata.optJSONArray("mimes");
        String[] mimes = new String[pages];
        for (int i = 0; i < pages; i++) mimes[i] = storedMimes != null ? storedMimes.optString(i, "image/jpeg") : "image/jpeg";
        CachedPageMetadata cached = new CachedPageMetadata(file.length(), file.lastModified(), pages, mimes);
        synchronized (pageMetadataCache) {
            pageMetadataCache.put(id, cached);
            while (pageMetadataCache.size() > MAX_CACHED_CHAPTER_INDEXES) {
                String eldest = pageMetadataCache.keySet().iterator().next();
                pageMetadataCache.remove(eldest);
            }
        }
    }

    private CachedPageMetadata pageMetadata(String id, File file) throws Exception {
        if (!file.isFile()) throw new IllegalStateException("Metadata offline no encontrada");
        long length = file.length(), modified = file.lastModified();
        synchronized (pageMetadataCache) {
            CachedPageMetadata cached = pageMetadataCache.get(id);
            if (cached != null && cached.length == length && cached.modified == modified) return cached;
        }
        JSONObject metadata = new JSONObject(new String(decryptBytes(file, 1024 * 1024), "UTF-8"));
        if (!id.equals(metadata.optString("id", ""))) throw new SecurityException("Metadata offline no corresponde al capítulo");
        rememberPageMetadata(id, file, metadata);
        synchronized (pageMetadataCache) {
            CachedPageMetadata cached = pageMetadataCache.get(id);
            if (cached == null) throw new IllegalStateException("Índice de páginas offline no válido");
            return cached;
        }
    }

    private static void validateImagePrefix(byte[] prefix, int length) throws Exception {
        boolean jpeg = length >= 3 && (prefix[0] & 255) == 255 && (prefix[1] & 255) == 216 && (prefix[2] & 255) == 255;
        boolean png = length >= 8 && (prefix[0] & 255) == 137 && prefix[1] == 80 && prefix[2] == 78 && prefix[3] == 71;
        boolean gif = length >= 6 && prefix[0] == 71 && prefix[1] == 73 && prefix[2] == 70;
        boolean webp = length >= 12 && prefix[0] == 82 && prefix[1] == 73 && prefix[2] == 70 && prefix[3] == 70 && prefix[8] == 87 && prefix[9] == 69 && prefix[10] == 66 && prefix[11] == 80;
        if (!jpeg && !png && !gif && !webp) throw new IllegalStateException("El proveedor no devolvió una página de imagen válida");
    }

    private static final class PageResult {
        final int index;
        final String mime;
        PageResult(int index, String mime) { this.index = index; this.mime = mime; }
    }

    private static void disconnectActive(Set<HttpURLConnection> activeConnections) {
        synchronized (activeConnections) {
            for (HttpURLConnection connection : activeConnections) {
                try { connection.disconnect(); } catch (Exception ignored) { }
            }
            activeConnections.clear();
        }
    }

    private String encryptUrl(String source, String rawUrl, File destination, AtomicBoolean cancelled,
                              long[] byteTally, Object tallyLock, Set<HttpURLConnection> activeConnections) throws Exception {
        if (cancelled.get()) throw new InterruptedException("Descarga cancelada");
        URL url = new URL(rawUrl);
        String requestedHost = host(url.toString());
        if (!allowedHost(source, requestedHost)) throw new SecurityException("Host de imagen no autorizado para " + source + ": " + requestedHost);
        HttpURLConnection connection = null;
        File temp = new File(destination.getParentFile(), destination.getName() + ".part");
        try {
            int status;
            int redirects = 0;
            while (true) {
                if (cancelled.get()) throw new InterruptedException("Descarga cancelada");
                connection = (HttpURLConnection) url.openConnection();
                synchronized (activeConnections) { activeConnections.add(connection); }
                if (cancelled.get()) throw new InterruptedException("Descarga cancelada");
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(35000);
                connection.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36");
                connection.setRequestProperty("Referer", referer(source));
                connection.setRequestProperty("Accept", "image/avif,image/webp,image/*,*/*;q=0.8");
                status = connection.getResponseCode();
                if (status < 300 || status >= 400) break;
                if (++redirects > 5) throw new IOException("Demasiadas redirecciones al descargar una página");
                String location = connection.getHeaderField("Location");
                if (location == null || location.trim().isEmpty()) throw new IOException("Redirección sin destino");
                URL next = new URL(url, location);
                String nextHost = host(next.toString());
                if (!allowedHost(source, nextHost)) throw new SecurityException("Redirección fuera del proveedor permitida denegada");
                synchronized (activeConnections) { activeConnections.remove(connection); }
                connection.disconnect();
                connection = null;
                url = next;
            }
            if (status < 200 || status >= 300) throw new IOException("HTTP " + status + " al descargar una página");
            String finalHost = host(connection.getURL().toString());
            if (!allowedHost(source, finalHost)) throw new SecurityException("Redirección fuera del proveedor permitida denegada");
            String mime = connection.getContentType();
            if (mime == null || !mime.toLowerCase(Locale.ROOT).startsWith("image/")) throw new IOException("La respuesta del proveedor no es una imagen");
            int length = connection.getContentLength();
            if (length > MAX_PAGE_BYTES) throw new IOException("La página supera 30 MB");
            Cipher cipher = cipher(Cipher.ENCRYPT_MODE, null);
            byte[] iv = cipher.getIV();
            long pageBytes = 0;
            try (InputStream sourceStream = new BufferedInputStream(connection.getInputStream());
                 FileOutputStream file = new FileOutputStream(temp)) {
                file.write(iv);
                try (CipherOutputStream encrypted = new CipherOutputStream(file, cipher)) {
                    byte[] buffer = new byte[16384];
                    byte[] prefix = new byte[12];
                    int prefixLength = 0;
                    int count;
                    while ((count = sourceStream.read(buffer)) != -1) {
                        if (cancelled.get() || Thread.currentThread().isInterrupted()) throw new InterruptedException("Descarga cancelada");
                        if (pageBytes + count > MAX_PAGE_BYTES) throw new IOException("La página supera 30 MB");
                        synchronized (tallyLock) {
                            if (byteTally[0] + count > MAX_CHAPTER_BYTES) throw new IOException("El capítulo supera el límite de almacenamiento de 300 MB");
                            byteTally[0] += count;
                        }
                        if (prefixLength < prefix.length) {
                            int copy = Math.min(count, prefix.length - prefixLength);
                            System.arraycopy(buffer, 0, prefix, prefixLength, copy);
                            prefixLength += copy;
                            if (prefixLength >= prefix.length) validateImagePrefix(prefix, prefixLength);
                        }
                        encrypted.write(buffer, 0, count);
                        pageBytes += count;
                    }
                    if (pageBytes == 0) throw new IOException("Página vacía");
                    validateImagePrefix(prefix, prefixLength);
                }
            }
            if (!temp.renameTo(destination)) throw new IOException("No se pudo finalizar una página cifrada");
            return mime.split(";")[0].trim().toLowerCase(Locale.ROOT);
        } catch (Exception ex) {
            temp.delete();
            throw ex;
        } finally {
            if (connection != null) {
                synchronized (activeConnections) { activeConnections.remove(connection); }
                connection.disconnect();
            }
        }
    }

    private String encryptUrlWithGlobalLimit(String source, String rawUrl, File destination, AtomicBoolean cancelled,
                                              long[] byteTally, Object tallyLock, Set<HttpURLConnection> activeConnections) throws Exception {
        GLOBAL_PAGE_SLOTS.acquire();
        try {
            if (cancelled.get() || Thread.currentThread().isInterrupted()) throw new InterruptedException("Descarga cancelada");
            return encryptUrl(source, rawUrl, destination, cancelled, byteTally, tallyLock, activeConnections);
        } finally { GLOBAL_PAGE_SLOTS.release(); }
    }

    JSONObject save(String source, String mangaId, String chapterId, String title, String cover,
                    String label, String urlsJson, AtomicBoolean cancelled, Progress progress) throws Exception {
        if (source == null || mangaId == null || chapterId == null) throw new IllegalArgumentException("Identificador de capítulo no válido");
        String id = digest(source + "\n" + mangaId + "\n" + chapterId);
        synchronized (chapterLock(id)) {
            return saveLocked(source, mangaId, chapterId, title, cover, label, urlsJson, cancelled, progress, id);
        }
    }

    private JSONObject saveLocked(String source, String mangaId, String chapterId, String title, String cover,
                    String label, String urlsJson, AtomicBoolean cancelled, Progress progress, String id) throws Exception {
        if (!supports(source)) throw new SecurityException("Este proveedor no tiene guardado offline habilitado");
        if (mangaId == null || mangaId.length() > 500 || chapterId == null || chapterId.length() > 1500) throw new IllegalArgumentException("Identificador de capítulo no válido");
        JSONArray urls = new JSONArray(urlsJson == null ? "[]" : urlsJson);
        if (urls.length() < 1 || urls.length() > MAX_PAGES) throw new IllegalArgumentException("El capítulo debe tener entre 1 y " + MAX_PAGES + " páginas");
        File tempDir = new File(root, id + ".tmp-" + System.nanoTime());
        if (!tempDir.mkdirs()) throw new IOException("No se pudo crear el espacio temporal privado");
        long[] tally = {0L};
        Object tallyLock = new Object();
        JSONArray mimes = new JSONArray();
        Set<HttpURLConnection> activeConnections = Collections.synchronizedSet(new HashSet<HttpURLConnection>());
        ExecutorService pagePool = Executors.newFixedThreadPool(Math.min(MAX_PARALLEL_PAGES, urls.length()));
        CompletionService<PageResult> completion = new ExecutorCompletionService<>(pagePool);
        ArrayList<Future<PageResult>> futures = new ArrayList<>();
        try {
            int submitted = 0;
            int completed = 0;
            int initial = Math.min(MAX_PARALLEL_PAGES, urls.length());
            while (submitted < initial) {
                final int page = submitted++;
                futures.add(completion.submit(() -> {
                    String raw = urls.optString(page, "");
                    String mime = encryptUrlWithGlobalLimit(source, raw, new File(tempDir, String.format(Locale.ROOT, "page-%05d.enc", page)), cancelled, tally, tallyLock, activeConnections);
                    return new PageResult(page, mime);
                }));
            }
            while (completed < urls.length()) {
                if (cancelled.get()) throw new InterruptedException("Descarga cancelada");
                PageResult result;
                Future<PageResult> finished = completion.poll(200, TimeUnit.MILLISECONDS);
                if (finished == null) continue;
                try { result = finished.get(); }
                catch (ExecutionException failed) {
                    Throwable cause = failed.getCause();
                    if (cause instanceof Exception) throw (Exception) cause;
                    throw new IOException("Falló la descarga de una página", cause);
                }
                mimes.put(result.index, result.mime);
                completed++;
                progress.onProgress(completed, urls.length());
                if (submitted < urls.length()) {
                    final int page = submitted++;
                    futures.add(completion.submit(() -> {
                        String raw = urls.optString(page, "");
                        String mime = encryptUrlWithGlobalLimit(source, raw, new File(tempDir, String.format(Locale.ROOT, "page-%05d.enc", page)), cancelled, tally, tallyLock, activeConnections);
                        return new PageResult(page, mime);
                    }));
                }
            }
            if (cancelled.get() || Thread.currentThread().isInterrupted()) throw new InterruptedException("Descarga cancelada");
            pagePool.shutdown();
            JSONObject metadata = new JSONObject();
            metadata.put("formatVersion", 1); metadata.put("id", id); metadata.put("source", source); metadata.put("mangaId", mangaId);
            metadata.put("chapterId", chapterId); metadata.put("title", safeText(title, 250));
            metadata.put("cover", safeCover(source, cover)); metadata.put("label", safeText(label, 180));
            metadata.put("pages", urls.length()); metadata.put("bytes", tally[0]); metadata.put("createdAt", System.currentTimeMillis());
            metadata.put("mimes", mimes);
            encryptBytes(new File(tempDir, "metadata.enc"), metadata.toString().getBytes("UTF-8"));
            if (cancelled.get() || Thread.currentThread().isInterrupted()) throw new InterruptedException("Descarga cancelada");
            File target = new File(root, id);
            File backup = new File(root, id + ".backup-" + System.nanoTime());
            if (target.exists() && !target.renameTo(backup)) throw new IOException("No se pudo actualizar la copia anterior");
            if (cancelled.get() || Thread.currentThread().isInterrupted()) {
                if (backup.exists()) backup.renameTo(target);
                throw new InterruptedException("Descarga cancelada");
            }
            if (!tempDir.renameTo(target)) {
                if (backup.exists()) backup.renameTo(target);
                throw new IOException("No se pudo confirmar el capítulo offline");
            }
            deleteTree(backup);
            synchronized (pageMetadataCache) { pageMetadataCache.remove(id); }
            rememberPageMetadata(id, new File(target, "metadata.enc"), metadata);
            return metadata;
        } catch (Exception ex) {
            cancelled.set(true);
            disconnectActive(activeConnections);
            for (Future<PageResult> future : futures) future.cancel(true);
            pagePool.shutdownNow();
            try { pagePool.awaitTermination(40, TimeUnit.SECONDS); }
            catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); }
            deleteTree(tempDir);
            throw ex;
        } finally {
            pagePool.shutdown();
        }
    }

    private static String safeText(String value, int limit) {
        if (value == null) return "";
        String clean = value.replaceAll("[\\p{Cntrl}]", " ").trim();
        return clean.length() > limit ? clean.substring(0, limit) : clean;
    }

    private static String safeCover(String source, String value) {
        try {
            String h = host(value);
            return allowedHost(source, h) ? value : "";
        } catch (Exception e) { return ""; }
    }

    JSONObject list() throws Exception {
        ArrayList<JSONObject> items = new ArrayList<>();
        File[] dirs = root.listFiles();
        if (dirs != null) for (File dir : dirs) {
            if (!dir.isDirectory() || safeId(dir.getName()) == null) continue;
            try {
                String id = dir.getName();
                synchronized (chapterLock(id)) {
                    JSONObject item = new JSONObject(new String(decryptBytes(new File(dir, "metadata.enc"), 1024 * 1024), "UTF-8"));
                    if (id.equals(item.optString("id", "")) && safeId(item.optString("id", "")) != null
                            && item.optInt("formatVersion", 1) <= 1 && item.optInt("pages", 0) > 0 && item.optInt("pages", 0) <= MAX_PAGES) {
                        int pages = Math.min(MAX_PAGES, item.optInt("pages", 0));
                        int missing = 0;
                        for (int i = 0; i < pages; i++) {
                            File page = new File(dir, String.format(Locale.ROOT, "page-%05d.enc", i));
                            if (!page.isFile() || page.length() < 29 || page.length() > MAX_PAGE_BYTES + 64L) missing++;
                        }
                        item.put("missingPages", missing);
                        item.put("integrityStatus", missing == 0 ? "files-present" : "incomplete");
                        item.put("storageBytes", treeSize(dir));
                        rememberPageMetadata(id, new File(dir, "metadata.enc"), item);
                        items.add(item);
                    }
                }
            } catch (Exception ignored) { }
        }
        Collections.sort(items, new Comparator<JSONObject>() {
            @Override public int compare(JSONObject a, JSONObject b) { return Long.compare(b.optLong("createdAt"), a.optLong("createdAt")); }
        });
        JSONArray result = new JSONArray();
        for (JSONObject item : items) result.put(item);
        JSONObject output = new JSONObject(); output.put("items", result); return output;
    }

    JSONObject get(String idValue) throws Exception {
        String id = safeId(idValue);
        if (id == null) throw new SecurityException("Identificador offline no válido");
        File dir = new File(root, id);
        if (!dir.isDirectory()) return null;
        synchronized (chapterLock(id)) {
            File metadataFile = new File(dir, "metadata.enc");
            JSONObject item = new JSONObject(new String(decryptBytes(metadataFile, 1024 * 1024), "UTF-8"));
            int pages = item.optInt("pages", 0);
            if (!id.equals(item.optString("id", "")) || item.optInt("formatVersion", 1) > 1 || pages < 1 || pages > MAX_PAGES) {
                throw new IllegalStateException("Metadatos offline no válidos");
            }
            rememberPageMetadata(id, metadataFile, item);
            return item;
        }
    }

    WebResourceResponse response(String idValue, int index) throws Exception {
        String id = safeId(idValue);
        if (id == null) throw new SecurityException("Identificador offline no válido");
        synchronized (chapterLock(id)) { return responseLocked(id, index); }
    }

    private WebResourceResponse responseLocked(String id, int index) throws Exception {
        File dir = new File(root, id);
        CachedPageMetadata metadata = pageMetadata(id, new File(dir, "metadata.enc"));
        int pages = metadata.pages;
        if (index < 0 || index >= pages || pages > MAX_PAGES) throw new IndexOutOfBoundsException("Página offline no encontrada");
        File file = new File(dir, String.format(Locale.ROOT, "page-%05d.enc", index));
        if (!file.isFile() || file.length() < 29 || file.length() > MAX_PAGE_BYTES + 64L) throw new IllegalStateException("Página offline incompleta");
        FileInputStream input = new FileInputStream(file);
        byte[] iv = new byte[12];
        if (input.read(iv) != iv.length) { input.close(); throw new IllegalStateException("Vector de cifrado incompleto"); }
        String mime = index < metadata.mimes.length && metadata.mimes[index] != null ? metadata.mimes[index] : "image/jpeg";
        HashMap<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        return new WebResourceResponse(mime, null, 200, "OK", headers,
                new BufferedInputStream(new CipherInputStream(input, cipher(Cipher.DECRYPT_MODE, iv)), 64 * 1024));
    }

    boolean delete(String idValue) {
        String id = safeId(idValue);
        if (id == null) return false;
        synchronized (chapterLock(id)) {
            boolean deleted = deleteTree(new File(root, id));
            synchronized (pageMetadataCache) { pageMetadataCache.remove(id); }
            return deleted;
        }
    }

    private static boolean deleteTree(File file) {
        if (file == null || !file.exists()) return true;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) for (File child : children) deleteTree(child);
        }
        return file.delete();
    }

    private static long treeSize(File file) {
        if (file == null || !file.exists()) return 0L;
        if (file.isFile()) return file.length();
        long total = 0L;
        File[] children = file.listFiles();
        if (children != null) for (File child : children) {
            long size = treeSize(child);
            if (Long.MAX_VALUE - total < size) return Long.MAX_VALUE;
            total += size;
        }
        return total;
    }
}
