package app.cookieconverter;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Toast;

public class CookieExtractorActivity extends Activity {
    public static final String EXTRA_URL = "extracted_url";
    public static final String EXTRA_COOKIE = "extracted_cookie";

    private WebView webView;
    private EditText addressBar;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_cookie_extractor);

        addressBar = findViewById(R.id.addressBar);
        Button openButton = findViewById(R.id.openButton);
        Button extractButton = findViewById(R.id.extractButton);
        Button cancelButton = findViewById(R.id.cancelButton);
        webView = findViewById(R.id.webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setDefaultTextEncodingName("utf-8");

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                return !("http".equals(scheme) || "https".equals(scheme));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (addressBar != null && !addressBar.hasFocus() && url != null) {
                    addressBar.setText(url);
                }
            }
        });
        webView.setWebChromeClient(new WebChromeClient());

        openButton.setOnClickListener(v -> loadUrlFromInput());
        extractButton.setOnClickListener(v -> extractCurrentCookies());
        cancelButton.setOnClickListener(v -> finish());
        addressBar.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO
                    || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                loadUrlFromInput();
                return true;
            }
            return false;
        });

        String initialUrl = getIntent().getStringExtra(EXTRA_URL);
        if (initialUrl != null && !initialUrl.trim().isEmpty()) {
            addressBar.setText(initialUrl.trim());
            loadUrlFromInput();
        }
    }

    private void loadUrlFromInput() {
        String input = addressBar.getText().toString().trim();
        if (input.isEmpty()) {
            addressBar.setError("请输入网址");
            return;
        }
        if (!input.startsWith("http://") && !input.startsWith("https://")) {
            input = "https://" + input;
        }
        if (input.startsWith("http://")) {
            input = "https://" + input.substring("http://".length());
        }

        Uri uri = Uri.parse(input);
        if (uri.getHost() == null || uri.getHost().isEmpty()) {
            addressBar.setError("网址格式不正确");
            return;
        }

        addressBar.setText(input);
        hideKeyboard();
        webView.loadUrl(input);
    }

    private void extractCurrentCookies() {
        String url = webView.getUrl();
        if (url == null || url.isEmpty()) {
            Toast.makeText(this, "请先打开一个网站", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            Toast.makeText(this, "请先打开一个 http/https 网站", Toast.LENGTH_SHORT).show();
            return;
        }

        String cookies = CookieManager.getInstance().getCookie(url);
        if (cookies == null || cookies.trim().isEmpty()) {
            Toast.makeText(this, "当前页面没有可提取的 Cookie，请确认已登录", Toast.LENGTH_LONG).show();
            return;
        }

        Intent result = new Intent();
        result.putExtra(EXTRA_URL, url);
        result.putExtra(EXTRA_COOKIE, cookies);
        setResult(RESULT_OK, result);
        finish();
    }

    private void hideKeyboard() {
        try {
            InputMethodManager manager = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (manager != null) {
                manager.hideSoftInputFromWindow(addressBar.getWindowToken(), 0);
            }
        } catch (Exception ignored) {
            // Keyboard hiding is best-effort.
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
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
