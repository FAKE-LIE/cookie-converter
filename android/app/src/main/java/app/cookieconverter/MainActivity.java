package app.cookieconverter;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int REQUEST_EXTRACT_COOKIES = 1001;

    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setDefaultTextEncodingName("utf-8");

        webView.setBackgroundColor(0xFF171411);
        webView.addJavascriptInterface(new Bridge(), "AndroidApp");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("http".equals(scheme) || "https".equals(scheme) || "mailto".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // No app available to handle this link.
                    }
                    return true;
                }
                return false;
            }
        });
        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) ->
                Toast.makeText(MainActivity.this, "请使用页面里的「下载」按钮保存文件", Toast.LENGTH_SHORT).show());

        webView.loadUrl("file:///android_asset/www/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_EXTRACT_COOKIES
                || resultCode != RESULT_OK
                || data == null) {
            return;
        }

        String url = data.getStringExtra(CookieExtractorActivity.EXTRA_URL);
        String cookie = data.getStringExtra(CookieExtractorActivity.EXTRA_COOKIE);
        if (cookie == null || cookie.trim().isEmpty()) {
            return;
        }

        try {
            JSONObject payload = new JSONObject();
            payload.put("url", url == null ? "" : url);
            payload.put("cookie", cookie);
            String script = "window.__cookieConverterOnExtract && "
                    + "window.__cookieConverterOnExtract(" + payload + ")";
            webView.evaluateJavascript(script, null);
        } catch (JSONException ignored) {
            // The page already received valid cookie data; this should not happen.
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private class Bridge {
        @JavascriptInterface
        public void saveFile(final String rawFilename, final String content) {
            runOnUiThread(() -> {
                String filename = sanitizeFilename(rawFilename);
                try {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                    values.put(
                            MediaStore.Downloads.MIME_TYPE,
                            filename.endsWith(".json") ? "application/json" : "text/plain");
                    values.put(
                            MediaStore.Downloads.RELATIVE_PATH,
                            Environment.DIRECTORY_DOWNLOADS + "/CookieConverter");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri uri = getContentResolver().insert(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                            values);
                    if (uri == null) {
                        throw new IllegalStateException("无法创建下载文件");
                    }

                    try (OutputStream stream = getContentResolver().openOutputStream(uri)) {
                        if (stream == null) {
                            throw new IllegalStateException("无法写入下载文件");
                        }
                        stream.write((content == null ? "" : content).getBytes(StandardCharsets.UTF_8));
                    }

                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, values, null, null);

                    Toast.makeText(
                            MainActivity.this,
                            "已保存到 下载/CookieConverter/" + filename,
                            Toast.LENGTH_LONG).show();
                } catch (Exception error) {
                    Toast.makeText(
                            MainActivity.this,
                            "保存失败：" + error.getMessage(),
                            Toast.LENGTH_LONG).show();
                }
            });
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(() -> {
                ClipboardManager clipboard =
                        (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                if (clipboard == null) {
                    return;
                }
                clipboard.setPrimaryClip(
                        ClipData.newPlainText("Cookie", text == null ? "" : text));
                Toast.makeText(MainActivity.this, "已复制", Toast.LENGTH_SHORT).show();
            });
        }

        @JavascriptInterface
        public void openCookieExtractor() {
            runOnUiThread(() -> startActivityForResult(
                    new Intent(MainActivity.this, CookieExtractorActivity.class),
                    REQUEST_EXTRACT_COOKIES));
        }

        private String sanitizeFilename(String filename) {
            if (filename == null || filename.isEmpty()) {
                return "cookies.txt";
            }
            String safe = filename.replaceAll("[^A-Za-z0-9._-]", "_");
            if (safe.length() > 80) {
                safe = safe.substring(0, 80);
            }
            return safe;
        }
    }
}
