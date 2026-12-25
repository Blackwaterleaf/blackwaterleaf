# BlackWaterLeaf native Android APK

This is a native Android shell around the production BlackWaterLeaf web app. It opens `https://blackwaterleaf.com/` in an Android Custom Tab so the APK keeps the complete web application: routes, backend session, uploads, AI, admin area, database, map, feed, marketplace, and Google OAuth.

A WebView is intentionally not used: Google OAuth and secure cookie/session handling are more reliable in the system browser/Custom Tab. The APK does not duplicate or fork the web UI and does not contain provider keys.

The GitHub Actions workflow builds a directly installable debug APK for QA. It is not a Play Store release signing configuration.
