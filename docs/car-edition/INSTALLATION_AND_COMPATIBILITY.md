# MASTER CLOUD – CAR EDITION: Installation & Device Compatibility Report

## 1. Target Head Unit Compatibility Audit

| Specification | Target Hardware | App Design & Compatibility Status |
| :--- | :--- | :--- |
| **OS** | Android 15 (API 35) | Built with `compileSdk 35`, `targetSdk 35`, `minSdk 26`; complies with Android 14/15 `FOREGROUND_SERVICE_MEDIA_PLAYBACK` and `FOREGROUND_SERVICE_DATA_SYNC` rules. |
| **Physical RAM** | 2 GB DDR RAM | Pure native Kotlin + AndroidX ViewBinding (no Chromium/WebView runtime). `largeHeap="false"`, single active module Fragment lifecycle, `ComponentCallbacks2` (`onTrimMemory`) cache eviction, and auto-enabled Low-RAM Mode when `totalMem <= 2.5 GB`. |
| **Internal Storage** | 32 GB FLASH | Small APK footprint; internal fallback cache tightly capped (`<= 512 MB`) and yields to USB cache pool whenever mounted. |
| **CPU / ABI** | Quad-core ARM Cortex-A7 @ 1.5 GHz | APK packages `armeabi-v7a` (32-bit Cortex-A7), `arm64-v8a`, and `x86_64`. Zero heavy Compose/WebView recomposition loops; video decoding uses hardware `MediaCodec` first with automatic software fallback. |
| **Display** | 1024 × 600 Landscape | Landscape-first cockpit (`sensorLandscape`), left `88dp` touch rail, `48dp+` automotive buttons, high-contrast dark graphite + cyan/blue palette, and default `600p` ExoPlayer resolution cap. |
| **MCU 4.2** | Automotive Head Unit MCU | Standard unprivileged Android APKs cannot access proprietary MCU serial/CAN buses without OEM SDK/root; steering-wheel media keys work via Android `MediaButtonReceiver` / `MediaSession`, and unsupported battery/thermal HAL sensors are reported honestly as unavailable. |
| **USB Flash Drive** | 32 GB USB (5 GB Target Cache) | Uses Android `UsbManager`, `StorageManager.getStorageVolumes()`, `StatFs`/`fstatvfs`, and Storage Access Framework (`ACTION_OPEN_DOCUMENT_TREE`). Non-destructive `MasterCloudCache/` directory; never formats USB or overwrites user files. |

## 2. USB Swap vs. USB Cache Honesty Notice

- Android 15 SELinux & app sandboxing restrict `mkswap` / `swapon` (`CAP_SYS_ADMIN`) for unprivileged APKs.
- `MASTER RAM` performs a **read-only kernel/ZRAM/swap diagnostic** (`/proc/meminfo`, `/proc/swaps`, `/sys/block/zram0/*`) and honestly displays Physical RAM, ZRAM, Kernel Swap, and USB Cache separately.
- Rather than faking RAM expansion, the 5 GB USB allocation operates as a real bounded **Application Cache, Media Buffer, Temp Processing, Offline Drive Cache, and Download Staging Area**.

## 3. Installation Instructions

### Option A: Sideload APK onto Android Car Head Unit (USB / ADB)
1. Copy `releases/MasterCloud-CarEdition-v1.0.0.apk` onto a FAT32/exFAT USB flash drive (or use `adb install`).
2. On the car head unit: open **File Manager**, tap the APK, and allow **Install unknown apps** if prompted.
3. Alternatively via USB/Wi-Fi ADB:
   ```powershell
   adb install -r "releases\MasterCloud-CarEdition-v1.0.0.apk"
   ```
4. Launch **MASTER CLOUD**, open **RAM -> Authorize USB Folder** to pick your 32 GB USB drive (creates only `MasterCloudCache/`), and open **System** to sign into your Master Cloud account and enter your Car Gateway URL.

### Option B: Start the Car Gateway Server (for Remote GPU & 15B Cloud AI)
```powershell
cd "d:\Im Share X\Master Cloud"
npm run car:gateway
```
Note the printed `Car Gateway Pairing Token` (or sign in with your Supabase account). Expose port `9070` over LAN Wi-Fi hotspot, Tailscale, or an HTTPS tunnel (`cloudflared tunnel --url http://127.0.0.1:9070`) and enter the HTTPS URL + pairing token in **System -> Car Gateway**.
