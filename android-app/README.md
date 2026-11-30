# Android app (WebView wrapper)

This folder builds a small Android app that opens the live School Election website
(the address in `capacitor.config.json`). It contains no election logic and no secrets:
all voting rules, login and security stay on the server.

The APK is built by GitHub Actions (`.github/workflows/build-apk.yml`) and attached to a
GitHub Release. It is a *debug-signed* APK for sideloading, not a Play Store build.

To point the app at a different address, change `server.url` in `capacitor.config.json`
and push; a new APK is built.
