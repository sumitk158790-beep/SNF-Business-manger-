# SNF Business Manager — Android APK Build & Install Guide

- **App Name:** `SNF Business Manager`
- **Application ID:** `com.snf.businessmanager`
- **Brand:** SUGA NATIONAL FISH (SNF)
- **Min / Target SDK:** Android 7.0 (`minSdk 24`) / Android 15 (`targetSdk 35`)
- **Source Project Folder:** `android/`

> **Important:** Google AI Studio runs a web/Node container without Java, Gradle, or the Android SDK, so the `.apk` file is **not** built inside AI Studio. Use Option A (Android Studio), Option B (Gradle CLI), or Option C (GitHub Actions cloud build) below to produce the real installable APK.

---

## Option A — Build Debug APK in Android Studio (Recommended for Local Builds)

1. Sync or download this project to your computer.
2. Open **Android Studio** (Ladybug or newer) and click **Open**, then select the **`android/`** folder (not the repo root).
3. Wait for Gradle Sync to complete (JDK 17 and Android SDK 35 will download if missing).
4. Optional: To point the APK at your own custom HTTPS deployment URL, update `SNF_APP_URL` inside `android/gradle.properties`.
5. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
6. When finished, locate the generated debug APK at:
   `android/app/build/outputs/apk/debug/app-debug.apk`

## Option B — Build Debug APK from Terminal (Gradle CLI)

With **JDK 17**, **Android SDK (API 35)**, and **Gradle 8.9+** installed:

```bash
cd android
gradle assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

To override the hosted HTTPS URL without editing files:

```bash
gradle assembleDebug -PSNF_APP_URL="https://your-https-domain.example"
```

## Option C — Build Downloadable Debug APK via GitHub Actions (No Local Setup)

1. Push this project to a GitHub repository.
2. Open the **Actions** tab → select **Build SNF Android Debug APK** → click **Run workflow**.
3. Wait ~3–5 minutes for the build and verification check to complete.
4. Download the **`SNF-Business-Manager-debug-apk`** ZIP artifact at the bottom of the workflow summary, then unzip it to get **`app-debug.apk`**.

---

## Building a Signed Release APK (Keep Keys Private!)

1. Generate a private keystore stored **outside** this repository:
   ```bash
   keytool -genkey -v -keystore ~/snf-release-keystore.jks \
     -keyalg RSA -keysize 2048 -validity 10000 -alias snf_release_key
   ```
2. Copy `android/keystore.properties.example` to `android/keystore.properties` (this file is gitignored — **never commit it or share passwords**).
3. Fill in your local keystore path, alias, and passwords inside `android/keystore.properties`.
4. Build the signed release APK:
   ```bash
   cd android
   gradle assembleRelease
   # Output: android/app/build/outputs/apk/release/app-release.apk
   ```
5. Or use Android Studio: **Build → Generate Signed Bundle / APK → APK → release**.

---

## Installing & Testing on an Android Phone

- **Direct install (sideload):**
  1. Copy `app-debug.apk` (or `app-release.apk`) to your Android phone.
  2. Tap the APK file in **Files** and allow installation from unknown sources when prompted.
  3. Tap **Install** → **Open**.
- **USB install (`adb`):**
  1. Enable **Developer options → USB debugging** on the phone and connect via USB.
  2. Run `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
- **On-device test checklist:**
  - Verify launch screen & SNF Navy/Gold branded bar with **Print** button.
  - Test Mobile OTP Login (requires Phone Auth enabled in Firebase Console + authorized domain).
  - Test Admin vs Employee access controls, Customer/Supplier management, Fish Stock (`KG` & `BOX` only), Purchase Entry, Billing & Invoice PDF/Print.
  - Test Company Settings logo upload (triggers Android file picker).
  - Test manual WhatsApp invoice sharing (opens installed WhatsApp / WhatsApp Business app).
  - Turn on Airplane Mode to confirm the offline retry screen appears cleanly.
  - Note: For in-app `blob:` PDF/Excel downloads on Android WebView, use **Print → Save as PDF** or open the hosted HTTPS link in Chrome for direct file download.

---

## Firebase Android Checklist (Do Not Commit Secrets)

- In Firebase Console, add an Android app with package name **`com.snf.businessmanager`**.
- Register your debug/release **SHA-1** and **SHA-256** fingerprints (obtain via `gradle signingReport` or `keytool -list -v`).
- Confirm the hosted `SNF_APP_URL` domain is listed under **Authentication → Settings → Authorized domains**.
- Keep all WhatsApp Business Cloud API and Twilio SMS credentials strictly on the HTTPS backend server environment — never inside the Android app.
