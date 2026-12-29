package com.arquitechthor.kopichess;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Closes the open question, if there is one, and says whether there was. */
    private static final String CLOSE_DIALOG =
        "(() => { const open = document.querySelector('dialog[open]'); if (open) open.close(); return !!open; })()";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(DatabasePlugin.class);
        registerPlugin(ScreenPlugin.class);
        registerPlugin(ExportPlugin.class);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                goBack();
            }
        });
    }

    /**
     * Capacitor leaves the back button to a plugin this app does not use. It closes a question,
     * else goes to the previous screen, else puts the app away without ending it, so a review
     * under way is not cut short.
     */
    private void goBack() {
        WebView webView = getBridge().getWebView();
        webView.evaluateJavascript(CLOSE_DIALOG, closed -> {
            if ("true".equals(closed)) {
                return;
            }
            if (webView.canGoBack()) {
                webView.goBack();
            } else {
                moveTaskToBack(true);
            }
        });
    }
}
