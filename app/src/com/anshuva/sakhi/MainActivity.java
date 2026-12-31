package com.anshuva.sakhi;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.ValueCallback;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    static final int REQ_EXPORT = 11, REQ_IMPORT = 12, REQ_NOTIF = 13;
    WebView web;
    String pendingExport;
    Updater updater;
    /** The running screen, so UpdateReceiver can report an install result back to the page. */
    static java.lang.ref.WeakReference<MainActivity> current = new java.lang.ref.WeakReference<MainActivity>(null);

    static void installResult(String code, String msg) {
        MainActivity m = current.get();
        if (m != null) m.js("window.onUpdInstall&&onUpdInstall(" + JSONObject.quote(code) + "," + JSONObject.quote(msg) + ")");
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new java.lang.ref.WeakReference<MainActivity>(this);
        updater = new Updater(this, new Updater.Js() { public void run(String code) { js(code); } });
        updater.cleanup(); // remove a downloaded update that was already installed or abandoned
        Notify.ensureChannel(this, null);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#FFF7F9"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(true);
        s.setSupportZoom(false);
        // Sakhi has the INTERNET permission only for the native updater (Updater.java). The page itself may never
        // use the network: block all WebView network loads, and answer any non-asset request with nothing.
        s.setBlockNetworkLoads(true);
        s.setTextZoom(Math.min(130, Math.max(85, (int) (getResources().getConfiguration().fontScale * 100))));
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return !r.getUrl().toString().startsWith("file:///android_asset/");
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                if (r.getUrl().toString().startsWith("file:///android_asset/")) return null;
                return new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override protected void onDestroy() { if (current.get() == this) current.clear(); if (web != null) web.destroy(); super.onDestroy(); }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(window.appBack && window.appBack()) ? 'y' : 'n'", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (v == null || !v.contains("y")) moveTaskToBack(true);
            }
        });
    }

    void js(final String code) {
        runOnUiThread(new Runnable() { public void run() { if (web != null) web.evaluateJavascript(code, null); } });
    }

    File dataFile() { return new File(getFilesDir(), "sakhi_data.json"); }

    class Bridge {
        @JavascriptInterface
        public String loadData() {
            try {
                File f = dataFile();
                if (!f.exists()) { File bak = new File(getFilesDir(), "sakhi_data.bak"); if (bak.exists()) f = bak; else return null; }
                return Util.readFile(f);
            } catch (Exception e) { return null; }
        }

        @JavascriptInterface
        public synchronized void saveData(String json) {
            try {
                File f = dataFile(), tmp = new File(getFilesDir(), "sakhi_data.tmp"), bak = new File(getFilesDir(), "sakhi_data.bak");
                FileOutputStream o = new FileOutputStream(tmp);
                o.write(json.getBytes("UTF-8")); o.getFD().sync(); o.close();
                if (f.exists()) { bak.delete(); f.renameTo(bak); }
                if (!tmp.renameTo(f)) { Util.writeFile(f, json); }
            } catch (Exception e) { /* ignore */ }
        }

        @JavascriptInterface
        public void setAlarms(String json) { Alarms.store(MainActivity.this, json); }

        @JavascriptInterface
        public boolean notificationsEnabled() { return Notify.enabled(MainActivity.this); }

        @JavascriptInterface
        public void requestNotificationPermission() {
            runOnUiThread(new Runnable() { public void run() {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, REQ_NOTIF);
                } else if (!Notify.enabled(MainActivity.this)) {
                    try {
                        Intent i = new Intent("android.settings.APP_NOTIFICATION_SETTINGS");
                        i.putExtra("android.provider.extra.APP_PACKAGE", getPackageName());
                        startActivity(i);
                    } catch (Exception e) {
                        Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
                        startActivity(i);
                    }
                }
            }});
        }

        @JavascriptInterface
        public void testNotification(String title, String body) {
            Notify.show(MainActivity.this, 9999, title, body);
        }

        @JavascriptInterface
        public void exportBackup(final String json, final String name) {
            runOnUiThread(new Runnable() { public void run() {
                pendingExport = json;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("application/json");
                i.putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, REQ_EXPORT); } catch (Exception e) { js("window.onExportResult(false)"); }
            }});
        }

        // ---- in-app updates from GitHub Releases (see Updater) ----
        @JavascriptInterface public String appVersion() { return updater.installedVersion(); }
        @JavascriptInterface public void updCheck() { updater.check(); }
        @JavascriptInterface public void updDownload() { updater.download(); }
        @JavascriptInterface public void updCancel() { updater.cancelDownload(); }
        @JavascriptInterface public boolean updCanInstall() { return updater.canInstall(); }
        @JavascriptInterface public void updOpenSettings() {
            runOnUiThread(new Runnable() { public void run() { updater.openInstallSettings(); }});
        }
        @JavascriptInterface public void updInstall() { updater.install(); }

        @JavascriptInterface
        public void importBackup() {
            runOnUiThread(new Runnable() { public void run() {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try { startActivityForResult(i, REQ_IMPORT); } catch (Exception e) { js("window.onImportResult('')"); }
            }});
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        Uri uri = (res == RESULT_OK && data != null) ? data.getData() : null;
        if (req == REQ_EXPORT) {
            boolean ok = false;
            if (uri != null && pendingExport != null) {
                try {
                    OutputStream o = getContentResolver().openOutputStream(uri, "wt");
                    o.write(pendingExport.getBytes("UTF-8")); o.close(); ok = true;
                } catch (Exception e) { ok = false; }
            }
            pendingExport = null;
            if (uri != null) js("window.onExportResult(" + ok + ")");
        } else if (req == REQ_IMPORT && uri != null) {
            try {
                InputStream in = getContentResolver().openInputStream(uri);
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[8192]; int n; long total = 0;
                while ((n = in.read(buf)) > 0) { bo.write(buf, 0, n); total += n; if (total > 20_000_000) break; }
                in.close();
                js("window.onImportResult(" + JSONObject.quote(bo.toString("UTF-8")) + ")");
            } catch (Exception e) { js("window.onImportResult('')"); }
        }
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] results) {
        if (req == REQ_NOTIF) {
            boolean g = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
            js("window.onNotifPermission && window.onNotifPermission(" + g + ")");
        }
    }
}
