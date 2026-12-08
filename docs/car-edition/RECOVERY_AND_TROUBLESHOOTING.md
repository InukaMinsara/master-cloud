# MASTER CLOUD – CAR EDITION: Recovery & Troubleshooting Guide

## 1. Sudden Car Ignition / Power Cut Recovery
- **Settings Integrity**: `AppSettingsStore` writes a two-phase primary + backup JSON preferences store (`mc_car_settings_primary` + `mc_car_settings_backup`). If power drops mid-write, the valid backup restores automatically on next boot.
- **Interrupted Uploads & Downloads**: `TransferWorker` (`WorkManager`) checkpoints byte offsets in Room (`transfer_jobs`). Download tasks resume cleanly via HTTP `Range: bytes=<offset>-` from `MasterCloudCache/download_staging`. On boot or reconnect, `MasterCloudCarApp` re-enqueues unfinished transfers.
- **USB Bad Removal / Disconnect**: `UsbStorageManager` listens to `USB_DEVICE_DETACHED`, `MEDIA_EJECT`, `MEDIA_BAD_REMOVAL`, and `MEDIA_UNMOUNTED`, pausing USB cache writes and falling back to bounded internal cache without crashing.

## 2. Safe USB Removal Procedure
1. Open **MASTER RAM** (or tap the top **USB** pill).
2. Tap **Safe Eject Cache** before physically unplugging the USB drive.
3. Unplug the USB flash drive safely. When re-inserted later, tap **Resume USB Cache** (or reconnect automatically).

## 3. Common Issues & Diagnostics

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| **ZRAM or Thermal shows "Masked by Android 15 SELinux"** | Stock Android 15 restricts unprivileged `/sys/block/zram0` or `/sys/class/thermal` reads | Expected OS security behavior; Physical RAM (`ActivityManager.MemoryInfo`) and `/proc/meminfo` totals remain accurate. |
| **4K MKV/HEVC Video Stutters** | Cortex-A7 1.5 GHz & 2 GB RAM cannot decode high-bitrate 4K in software | Tap **600p Cap** or **SW Safe** in MASTER PLAYER, or offload transcoding to **MASTER GPU** (`video_transcode_1024x600`). |
| **Remote GPU or AI 15B says "Unavailable"** | Car Gateway offline, Offline Mode enabled, or non-HTTPS public URL rejected | Disable Offline Mode, verify `npm run car:gateway` is running, and use `https://` for public tunnels (LAN `192.168.x.x` / `10.0.2.2` HTTP is allowed). |
| **Equalizer Button Says Unsupported** | Car head unit audio HAL does not expose Android `AudioEffect` Equalizer | Hardware limitation of the head unit DSP/MCU firmware; playback continues normally. |
| **App Memory Spike on 2 GB Unit** | Heavy artwork/thumbnails or background cache growth | Ensure **Low-RAM Mode** is ON (Dashboard top-right), or tap **Clear Cache Pool** in MASTER RAM. |

## 4. Exporting Logs & Settings Backup
- Open **System -> Diagnostic & Recovery Logs** to inspect recent crashes, network warnings, and transfer events.
- Tap **System -> Backup JSON** to save a token-free configuration snapshot to USB or internal storage, and **Restore JSON** after reinstalling or updating the APK.
