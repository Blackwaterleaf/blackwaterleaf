package com.blackwaterleaf.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsIntent;
import java.util.List;
import java.util.Locale;

/** Native APK shell for the complete BlackWaterLeaf web application. */
public final class MainActivity extends Activity {
    private static final String START_URL = "https://www.blackwaterleaf.com/";
    private static final int TOOLBAR_COLOR = Color.parseColor("#030806");

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        openWebApp(resolveTargetUri(getIntent()));
        finish();
    }

    private Uri resolveTargetUri(Intent intent) {
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction())) {
            Uri data = intent.getData();
            if (data != null && "https".equalsIgnoreCase(data.getScheme())) {
                String host = data.getHost();
                if (host != null) {
                    String normalized = host.toLowerCase(Locale.ROOT);
                    if ("blackwaterleaf.com".equals(normalized) || "www.blackwaterleaf.com".equals(normalized)) {
                        return data;
                    }
                }
            }
        }
        return Uri.parse(START_URL);
    }

    private void openWebApp(Uri targetUri) {
        String customTabsPackage = CustomTabsClient.getPackageName(this, null);
        if (customTabsPackage != null && !customTabsPackage.equals(getPackageName())) {
            CustomTabColorSchemeParams darkParams = new CustomTabColorSchemeParams.Builder()
                .setToolbarColor(TOOLBAR_COLOR)
                .setNavigationBarColor(TOOLBAR_COLOR)
                .build();
            CustomTabsIntent tabs = new CustomTabsIntent.Builder()
                .setColorScheme(CustomTabsIntent.COLOR_SCHEME_DARK)
                .setDefaultColorSchemeParams(darkParams)
                .setShowTitle(false)
                .setUrlBarHidingEnabled(true)
                .build();
            tabs.intent.setPackage(customTabsPackage);
            try {
                tabs.launchUrl(this, targetUri);
                return;
            } catch (ActivityNotFoundException ignored) {
                // Fall through to external browser lookup.
            }
        }

        Intent fallback = new Intent(Intent.ACTION_VIEW, targetUri);
        fallback.addCategory(Intent.CATEGORY_BROWSABLE);
        List<ResolveInfo> handlers = getPackageManager().queryIntentActivities(fallback, 0);
        for (ResolveInfo info : handlers) {
            if (info.activityInfo != null && !getPackageName().equals(info.activityInfo.packageName)) {
                fallback.setPackage(info.activityInfo.packageName);
                try {
                    startActivity(fallback);
                    return;
                } catch (ActivityNotFoundException ignored) {
                    // Try next browser handler.
                }
            }
        }
    }
}
