package com.blackwaterleaf.app;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import androidx.browser.customtabs.CustomTabsIntent;

/** Native APK shell for the complete BlackWaterLeaf web application. */
public final class MainActivity extends Activity {
    private static final String START_URL = "https://blackwaterleaf.com/";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        openWebApp();
    }

    private void openWebApp() {
        CustomTabsIntent tabs = new CustomTabsIntent.Builder()
            .setShowTitle(false)
            .setUrlBarHidingEnabled(true)
            .build();
        tabs.launchUrl(this, Uri.parse(START_URL));
    }
}
