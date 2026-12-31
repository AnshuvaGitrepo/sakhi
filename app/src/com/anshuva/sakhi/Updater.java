package com.anshuva.sakhi;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * In-app updates from Sakhi's GitHub Releases (v1.1.0). This is the ONLY code in Sakhi that uses the internet.
 *
 * 1. check(): reads the latest release of REPO. Sends nothing about the user: no cycle data, diary, profile or
 *    device ID, only the generic User-Agent "Sakhi/<version>".
 * 2. download(): downloads the release's APK into the app's private cache and checks it before anything is
 *    installed: SHA-256 equals the line in the release's SHA256SUMS.txt, the package is Sakhi, the versionCode
 *    is higher, and (Android 9+) the signing certificate is the same as the installed app's.
 * 3. install(): hands the file to Android's own installer (PackageInstaller session); the user confirms.
 *
 * Only HTTPS and only the hosts in HOSTS are contacted, redirects included. The download URL is never taken from
 * the page: it is the one this class found in the release, so the WebView cannot make the app fetch anything else.
 */
final class Updater {
    static final String REPO = "AnshuvaGitrepo/sakhi";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String[] HOSTS = {
        "api.github.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"
    };
    private static final long MAX_APK = 64L * 1024 * 1024;
    private static final int MAX_TEXT = 1024 * 1024;
    static final String ACTION_INSTALL = "com.anshuva.sakhi.UPDATE_INSTALL";

    interface Js { void run(String code); }

    private final Activity a;
    private final Js js;
    private String apkUrl, sumsUrl, apkName, newVer;
    private long apkSize;
    private File ready;
    private volatile boolean busy, cancel;

    Updater(Activity a, Js js) { this.a = a; this.js = js; }

    private File dir() { return new File(a.getCacheDir(), "update"); }

    /** Removes any old download (called at app start and before each check). */
    void cleanup() {
        if (busy) return;
        File[] fs = dir().listFiles();
        if (fs != null) for (File f : fs) f.delete();
        ready = null;
    }

    String installedVersion() {
        try { return a.getPackageManager().getPackageInfo(a.getPackageName(), 0).versionName; }
        catch (Exception e) { return "0"; }
    }

    private long installedCode() {
        try { return code(a.getPackageManager().getPackageInfo(a.getPackageName(), 0)); }
        catch (Exception e) { return Long.MAX_VALUE; }
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) { return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode; }

    /** -1, 0, 1 for "1.0.1" vs "v1.1.0"; a leading v and any "-suffix" are ignored. */
    static int compare(String x, String y) {
        int[] p = parts(x), q = parts(y);
        for (int i = 0; i < 3; i++) if (p[i] != q[i]) return p[i] < q[i] ? -1 : 1;
        return 0;
    }

    private static int[] parts(String v) {
        int[] r = new int[3];
        if (v == null) return r;
        v = v.trim();
        if (v.startsWith("v") || v.startsWith("V")) v = v.substring(1);
        int dash = v.indexOf('-');
        if (dash >= 0) v = v.substring(0, dash);
        String[] s = v.split("\\.");
        for (int i = 0; i < 3 && i < s.length; i++) {
            try { r[i] = Integer.parseInt(s[i].replaceAll("[^0-9]", "")); } catch (Exception e) { r[i] = 0; }
        }
        return r;
    }

    // ---------- network (HTTPS, allowed hosts only, redirects checked hop by hop) ----------
    private static boolean allowed(URL u) {
        if (!"https".equals(u.getProtocol())) return false;
        String h = u.getHost();
        for (String ok : HOSTS) if (ok.equalsIgnoreCase(h)) return true;
        return false;
    }

    private HttpURLConnection open(String url, String accept) throws Exception {
        URL u = new URL(url);
        for (int hop = 0; hop < 6; hop++) {
            if (!allowed(u)) throw new SecurityException("host");
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            // Generic label only: no phone model, Android version or any user data. GitHub requires a User-Agent.
            c.setRequestProperty("User-Agent", "Sakhi/" + installedVersion());
            c.setRequestProperty("Accept", accept);
            int code = c.getResponseCode();
            if (code >= 300 && code < 400) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null) throw new Exception("redirect");
                u = new URL(u, loc);
                continue;
            }
            return c;
        }
        throw new Exception("redirects");
    }

    private static String readText(InputStream in) throws Exception {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
            b.write(buf, 0, n);
            if (b.size() > MAX_TEXT) throw new Exception("too big");
        }
        in.close();
        return new String(b.toByteArray(), "UTF-8");
    }

    private void call(String fn, String arg) { js.run("window." + fn + "&&" + fn + "(" + arg + ")"); }
    private void fail(String code) { busy = false; call("onUpdErr", JSONObject.quote(code)); }

    // ---------- 1. check ----------
    void check() {
        if (busy) return;
        cleanup();
        busy = true;
        new Thread(new Runnable() { public void run() {
            try {
                HttpURLConnection c = open(API, "application/vnd.github+json");
                int code = c.getResponseCode();
                if (code == 404) { fail("norelease"); return; }
                if (code == 403 || code == 429) { fail("rate"); return; }
                if (code != 200) { fail("net"); return; }
                JSONObject r = new JSONObject(readText(c.getInputStream()));
                String tag = r.optString("tag_name", "");
                JSONArray as = r.optJSONArray("assets");
                apkUrl = null; sumsUrl = null; apkName = null; apkSize = 0;
                if (as != null) for (int i = 0; i < as.length(); i++) {
                    JSONObject o = as.getJSONObject(i);
                    String n = o.optString("name", "");
                    if (n.toLowerCase().endsWith(".apk") && apkUrl == null) {
                        apkName = n; apkUrl = o.optString("browser_download_url", null); apkSize = o.optLong("size", 0);
                    } else if (n.equalsIgnoreCase("SHA256SUMS.txt")) {
                        sumsUrl = o.optString("browser_download_url", null);
                    }
                }
                String cur = installedVersion();
                JSONObject out = new JSONObject();
                out.put("cur", cur);
                out.put("ver", tag.startsWith("v") ? tag.substring(1) : tag);
                out.put("notes", trim(r.optString("body", ""), 4000));
                out.put("date", r.optString("published_at", ""));
                out.put("size", apkSize);
                if (compare(cur, tag) >= 0) out.put("status", "latest");
                else if (apkUrl == null || sumsUrl == null) out.put("status", "noasset");
                else { out.put("status", "new"); newVer = tag; }
                busy = false;
                call("onUpdCheck", JSONObject.quote(out.toString()));
            } catch (SecurityException e) {
                fail("host");
            } catch (Exception e) {
                fail("net");
            }
        }}).start();
    }

    private static String trim(String s, int max) { return s.length() > max ? s.substring(0, max) + "…" : s; }

    // ---------- 2. download + verify ----------
    void cancelDownload() { cancel = true; }

    void download() {
        if (busy || apkUrl == null || sumsUrl == null) { if (!busy) fail("nocheck"); return; }
        busy = true; cancel = false;
        new Thread(new Runnable() { public void run() {
            File d = dir(), part = new File(d, "sakhi-update.apk.part"), apk = new File(d, "sakhi-update.apk");
            try {
                d.mkdirs();
                part.delete(); apk.delete(); ready = null;
                HttpURLConnection sc = open(sumsUrl, "text/plain");
                if (sc.getResponseCode() != 200) { fail("net"); return; }
                String want = null;
                for (String line : readText(sc.getInputStream()).split("\n")) {
                    String[] p = line.trim().split("\\s+", 2);
                    if (p.length == 2 && p[0].matches("[0-9a-fA-F]{64}") && p[1].replace("*", "").trim().equals(apkName)) want = p[0].toLowerCase();
                }
                if (want == null) { fail("nosum"); return; }

                HttpURLConnection c = open(apkUrl, "application/octet-stream");
                if (c.getResponseCode() != 200) { fail("net"); return; }
                long total = c.getContentLength();
                if (total <= 0) total = apkSize;
                if (total > MAX_APK) { fail("bad"); return; }
                MessageDigest md = MessageDigest.getInstance("SHA-256");
                InputStream in = c.getInputStream();
                OutputStream o = new FileOutputStream(part);
                byte[] buf = new byte[16384];
                long got = 0; int n, last = -1;
                while ((n = in.read(buf)) > 0) {
                    if (cancel) { in.close(); o.close(); part.delete(); busy = false; call("onUpdErr", JSONObject.quote("cancel")); return; }
                    o.write(buf, 0, n); md.update(buf, 0, n); got += n;
                    if (got > MAX_APK) throw new Exception("too big");
                    int pct = total > 0 ? (int) Math.min(100, got * 100 / total) : -1;
                    if (pct != last && (pct % 2 == 0 || pct == 100)) { last = pct; call("onUpdProgress", pct + "," + got); }
                }
                in.close(); o.close();
                if (!hex(md.digest()).equals(want)) { part.delete(); fail("hash"); return; }
                if (!part.renameTo(apk)) { part.delete(); fail("bad"); return; }

                PackageManager pm = a.getPackageManager();
                PackageInfo pi = pm.getPackageArchiveInfo(apk.getPath(), 0);
                if (pi == null || !a.getPackageName().equals(pi.packageName)) { apk.delete(); fail("bad"); return; }
                if (code(pi) <= installedCode()) { apk.delete(); fail("old"); return; }
                Boolean same = sameSigner(apk);
                if (same != null && !same) { apk.delete(); fail("sig"); return; }
                ready = apk;
                busy = false;
                call("onUpdReady", JSONObject.quote(newVer == null ? "" : newVer));
            } catch (SecurityException e) {
                part.delete(); fail("host");
            } catch (Exception e) {
                part.delete(); fail("net");
            }
        }}).start();
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    /** true/false when both certificates could be read (Android 9+), null when unknown (Android then checks it). */
    private Boolean sameSigner(File apk) {
        if (Build.VERSION.SDK_INT < 28) return null;
        try {
            PackageManager pm = a.getPackageManager();
            PackageInfo mine = pm.getPackageInfo(a.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
            PackageInfo theirs = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNING_CERTIFICATES);
            if (mine == null || theirs == null || mine.signingInfo == null || theirs.signingInfo == null) return null;
            Signature[] x = mine.signingInfo.getApkContentsSigners(), y = theirs.signingInfo.getApkContentsSigners();
            if (x == null || y == null || x.length == 0 || y.length == 0) return null;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String hx = hex(md.digest(x[0].toByteArray()));
            String hy = hex(md.digest(y[0].toByteArray()));
            return hx.equals(hy);
        } catch (Exception e) { return null; }
    }

    // ---------- 3. install ----------
    boolean canInstall() {
        return Build.VERSION.SDK_INT < 26 || a.getPackageManager().canRequestPackageInstalls();
    }

    void openInstallSettings() {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + a.getPackageName())));
        } catch (Exception e) { fail("settings"); }
    }

    void install() {
        if (ready == null || !ready.exists()) { fail("nofile"); return; }
        if (!canInstall()) { call("onUpdNeedPerm", ""); return; }
        new Thread(new Runnable() { public void run() {
            PackageInstaller.Session s = null;
            try {
                PackageInstaller pi = a.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                p.setAppPackageName(a.getPackageName());
                p.setSize(ready.length());
                int id = pi.createSession(p);
                s = pi.openSession(id);
                OutputStream o = s.openWrite("sakhi.apk", 0, ready.length());
                InputStream in = new FileInputStream(ready);
                byte[] buf = new byte[65536]; int n;
                while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
                in.close();
                s.fsync(o);
                o.close();
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                Intent cb = new Intent(a, UpdateReceiver.class).setAction(ACTION_INSTALL).setPackage(a.getPackageName());
                PendingIntent pend = PendingIntent.getBroadcast(a, 7, cb, flags);
                s.commit(pend.getIntentSender());
                s.close();
                call("onUpdInstall", JSONObject.quote("started") + ",''");
            } catch (Exception e) {
                if (s != null) try { s.abandon(); } catch (Exception x) {}
                fail("install");
            }
        }}).start();
    }
}
