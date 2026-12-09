# GSS Order Alert — Android Companion App (Capacitor APK)

A dedicated Android owner companion app for **GSS Collection (`https://gsscollection.com`)** that:
- Receives instant **Firebase Cloud Messaging (FCM)** high-priority pushes whenever a customer places an order — even when your phone screen is **locked** or the app is **closed**.
- Plays a **continuous looping order chime + vibration** via a native Android foreground service (`OrderAlarmService`) that **will not stop until you manually view the order or tap "Silence Alarm"** (plus a configurable 10-minute safety timeout).
- Shows full order details right on your phone: Order No, total, payment method (COD / Bank), customer name, phone (**one-tap Call & WhatsApp**), delivery address (**one-tap Copy**), itemized product list (stone, size, qty, price), and one-tap status updates (`Mark Paid`, `Processing`, `Shipped`, `Delivered`, `Cancel`).

---

## 1. Free 3-Minute Firebase Setup (Required for Locked-Phone Push Alerts)

1. Open [Firebase Console](https://console.firebase.google.com) and click **Create a project** (e.g. `gss-order-alert`).
2. Click the **Android icon** (`Add app`) and register:
   - **Android package name:** `com.gsscollection.orderalert` *(must match exactly)*
   - **App nickname:** `GSS Order Alert`
   - Download **`google-services.json`**.
3. Generate the backend push key:
   - In Firebase Console, go to **Project Settings → Service accounts → Generate new private key**.
   - Download the JSON file (e.g. `gss-order-alert-firebase-adminsdk.json`).
4. Add that Service Account JSON to **Hostinger Node.js Environment Variables** (and `.env.local` if testing locally):
   - **Variable name:** `FIREBASE_SERVICE_ACCOUNT_JSON`
   - **Value:** Paste the entire JSON contents on a single line (or base64-encoded — the backend supports both raw JSON and base64!).
   - Redeploy / restart your Hostinger Node.js app.

---

## 2. How to Get Your Installable `.apk`

### Option A — Build Automatically in the Cloud via GitHub Actions (No Android Studio Required!)
1. Push your repository to GitHub.
2. In your GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret**:
   - **Name:** `GOOGLE_SERVICES_JSON`
   - **Value:** Paste the full contents of the `google-services.json` file you downloaded from Firebase.
3. Open the **Actions** tab → click **Build GSS Order Alert APK** → click **Run workflow**.
4. Wait ~2 minutes, then download **`GSS-Order-Alert-APK`** (unzip it to get `GSS-Order-Alert.apk`).
5. Copy `GSS-Order-Alert.apk` to your Android phone and tap it to install (allow "Install unknown apps" when Android prompts).

### Option B — Build Locally with Android Studio (Requires JDK 17 + Android SDK)
1. Copy your Firebase `google-services.json` into:
   ```
   mobile-order-alert/android/app/google-services.json
   ```
2. Run inside `mobile-order-alert/`:
   ```bash
   npm install
   npm run cap:sync
   npm run cap:open
   ```
3. In Android Studio, click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Grab the output APK from `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 3. First-Time Setup on Your Android Phone

1. Open **GSS Order Alert** and sign in:
   - **Store URL:** `https://gsscollection.com`
   - **Admin Email:** `eshop@gsscollection.com`
   - **Password:** Your current GSS admin password
2. Tap **Allow** when Android asks for Notification permission.
3. Open the **Settings** tab inside the app:
   - Tap **Disable Battery Optimization** and choose **Unrestricted / Don't optimize** (crucial on Samsung, Xiaomi, Vivo, Oppo, Realme, and Pixel phones so alerts arrive instantly even while sleeping).
   - Tap **Test Beep Now** to verify the continuous chime works (it keeps ringing until you tap **Silence Alarm**).
   - Tap **Send Cloud Push Test** to verify end-to-end Firebase push delivery from `gsscollection.com` to your phone!

---

## Architecture Summary

| Component | Location | Role |
|---|---|---|
| Mobile Auth & Push Backend | `lib/mobile-auth.ts`, `lib/push.ts`, `lib/models/OwnerDevice.ts` | Token auth, device registry, zero-dependency FCM HTTP v1 sender |
| Mobile REST APIs | `app/api/mobile/*` | Login, Logout, Device Register, Orders Feed/Detail/Update, Acknowledge, Test Push |
| Order Creation Hook | `app/api/orders/route.ts` | Non-blocking `sendNewOrderPush()` triggered immediately after order creation |
| Multi-Phone Silence Hook | `app/api/admin/orders/[id]/route.ts`, `app/api/mobile/orders/[orderNo]/acknowledge/route.ts` | Sends `STOP_ALARM` push to silence secondary owner devices when an order is viewed/updated |
| Companion App UI | `mobile-order-alert/src/` | Vite + React + Tailwind dark obsidian/gold UI + pulsing live alarm overlay |
| Native Android Alarm | `mobile-order-alert/android/app/src/main/java/com/gsscollection/orderalert/` | `OrderAlertMessagingService`, `OrderAlarmService`, `AlarmActionReceiver`, `OrderAlarmPlugin`, `MainActivity` |
| Custom Order Chime | `mobile-order-alert/android/app/src/main/res/raw/order_beep.wav` | Synthesized high-clarity ascending order chime |
