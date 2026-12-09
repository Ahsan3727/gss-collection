package com.gsscollection.orderalert;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import java.util.HashMap;
import java.util.Map;

/**
 * Foreground Android service that loops the GSS new-order chime and vibrates continuously
 * until the store owner manually opens the order or taps "Silence Alarm" (or the safety timeout hits).
 */
public class OrderAlarmService extends Service {
    private static final String TAG = "OrderAlarmService";

    public static final String CHANNEL_ID = "gss_new_orders_alarm_v1";
    public static final int NOTIFICATION_ID = 9001;

    public static final String ACTION_START = "com.gsscollection.orderalert.ACTION_START_ALARM";
    public static final String ACTION_STOP = "com.gsscollection.orderalert.ACTION_STOP_ALARM";

    public static final String EXTRA_ORDER_NO = "orderNo";
    public static final String EXTRA_FORMATTED_TOTAL = "formattedTotal";
    public static final String EXTRA_CUSTOMER_NAME = "customerName";
    public static final String EXTRA_CITY = "city";
    public static final String EXTRA_PAY_METHOD = "payMethod";
    public static final String EXTRA_FIRST_ITEM = "firstItem";
    public static final String EXTRA_ITEM_COUNT = "itemCount";

    private static final String PREFS_NAME = "gss_order_alarm_prefs";
    private static final String KEY_OVERRIDE_SILENT = "overrideSilent";
    private static final String KEY_REPEAT_MODE = "repeatMode";
    private static final String KEY_MAX_DURATION_SEC = "maxDurationSec";

    // Live volatile state queried by OrderAlarmPlugin
    private static volatile boolean ringing = false;
    private static volatile String activeOrderNo = "";
    private static volatile String activeFormattedTotal = "";
    private static volatile String activeCustomerName = "";
    private static volatile String activeCity = "";
    private static volatile String activePayMethod = "";
    private static volatile String activeFirstItem = "";
    private static volatile String activeItemCount = "";

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable intervalBeepRunnable;
    private Runnable autoStopRunnable;

    public static boolean isCurrentlyRinging() {
        return ringing;
    }

    public static Map<String, String> getActivePayload() {
        Map<String, String> map = new HashMap<>();
        map.put(EXTRA_ORDER_NO, activeOrderNo);
        map.put(EXTRA_FORMATTED_TOTAL, activeFormattedTotal);
        map.put(EXTRA_CUSTOMER_NAME, activeCustomerName);
        map.put(EXTRA_CITY, activeCity);
        map.put(EXTRA_PAY_METHOD, activePayMethod);
        map.put(EXTRA_FIRST_ITEM, activeFirstItem);
        map.put(EXTRA_ITEM_COUNT, activeItemCount);
        return map;
    }

    public static void saveConfig(
            Context context,
            boolean overrideSilent,
            String repeatMode,
            int maxDurationSec
    ) {
        int clamped = Math.max(60, Math.min(3600, maxDurationSec));
        String mode = "interval5s".equals(repeatMode) ? "interval5s" : "continuous";
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putBoolean(KEY_OVERRIDE_SILENT, overrideSilent)
                .putString(KEY_REPEAT_MODE, mode)
                .putInt(KEY_MAX_DURATION_SEC, clamped)
                .apply();
    }

    public static void start(Context context, Map<String, String> data) {
        Intent intent = new Intent(context, OrderAlarmService.class);
        intent.setAction(ACTION_START);
        intent.putExtra(EXTRA_ORDER_NO, safeStr(data.get(EXTRA_ORDER_NO), "NEW-ORDER"));
        intent.putExtra(EXTRA_FORMATTED_TOTAL, safeStr(data.get(EXTRA_FORMATTED_TOTAL), ""));
        intent.putExtra(EXTRA_CUSTOMER_NAME, safeStr(data.get(EXTRA_CUSTOMER_NAME), "Customer"));
        intent.putExtra(EXTRA_CITY, safeStr(data.get(EXTRA_CITY), ""));
        intent.putExtra(EXTRA_PAY_METHOD, safeStr(data.get(EXTRA_PAY_METHOD), "COD"));
        intent.putExtra(EXTRA_FIRST_ITEM, safeStr(data.get(EXTRA_FIRST_ITEM), "New Jewellery Order"));
        intent.putExtra(EXTRA_ITEM_COUNT, safeStr(data.get(EXTRA_ITEM_COUNT), "1"));

        try {
            ContextCompat.startForegroundService(context, intent);
        } catch (Exception ex) {
            Log.e(TAG, "Foreground service start blocked by OS; falling back to high-priority notification", ex);
            postFallbackNotification(context, intent);
        }
    }

    public static void stop(Context context) {
        String prevOrder = activeOrderNo;
        ringing = false;
        try {
            context.stopService(new Intent(context, OrderAlarmService.class));
        } catch (Exception ex) {
            Log.w(TAG, "stopService warning", ex);
        }
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(NOTIFICATION_ID);
            }
        } catch (Exception ignored) {
        }
        OrderAlarmPlugin.emitAlarmStopped(prevOrder);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }

        activeOrderNo = intent != null ? safeStr(intent.getStringExtra(EXTRA_ORDER_NO), "NEW-ORDER") : "NEW-ORDER";
        activeFormattedTotal = intent != null ? safeStr(intent.getStringExtra(EXTRA_FORMATTED_TOTAL), "") : "";
        activeCustomerName = intent != null ? safeStr(intent.getStringExtra(EXTRA_CUSTOMER_NAME), "Customer") : "Customer";
        activeCity = intent != null ? safeStr(intent.getStringExtra(EXTRA_CITY), "") : "";
        activePayMethod = intent != null ? safeStr(intent.getStringExtra(EXTRA_PAY_METHOD), "COD") : "COD";
        activeFirstItem = intent != null ? safeStr(intent.getStringExtra(EXTRA_FIRST_ITEM), "New Jewellery Order") : "New Jewellery Order";
        activeItemCount = intent != null ? safeStr(intent.getStringExtra(EXTRA_ITEM_COUNT), "1") : "1";

        ensureNotificationChannel(this);
        Notification notification = buildAlarmNotification(
                this,
                activeOrderNo,
                activeFormattedTotal,
                activeCustomerName,
                activeCity,
                activePayMethod,
                activeFirstItem,
                activeItemCount
        );

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }

        ringing = true;
        OrderAlarmPlugin.emitAlarmStarted();

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean overrideSilent = prefs.getBoolean(KEY_OVERRIDE_SILENT, true);
        String repeatMode = prefs.getString(KEY_REPEAT_MODE, "continuous");
        int maxDurationSec = Math.max(60, Math.min(3600, prefs.getInt(KEY_MAX_DURATION_SEC, 600)));

        acquireWakeLock(maxDurationSec);
        startBeepPlayback(overrideSilent, repeatMode);
        startVibration();
        scheduleAutoStop(maxDurationSec);

        return START_STICKY;
    }

    private void acquireWakeLock(int maxDurationSec) {
        try {
            releaseWakeLock();
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GSSOrderAlert::AlarmWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire((maxDurationSec + 10L) * 1000L);
            }
        } catch (Exception ex) {
            Log.w(TAG, "Unable to acquire WakeLock", ex);
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
        wakeLock = null;
    }

    private void startBeepPlayback(boolean overrideSilent, String repeatMode) {
        stopBeepPlayback();
        try {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(overrideSilent
                            ? AudioAttributes.USAGE_ALARM
                            : AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();

            mediaPlayer = new MediaPlayer();
            AssetFileDescriptor afd = getResources().openRawResourceFd(R.raw.order_beep);
            try {
                mediaPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
            } finally {
                afd.close();
            }
            mediaPlayer.setAudioAttributes(attrs);
            boolean continuous = !"interval5s".equals(repeatMode);
            mediaPlayer.setLooping(continuous);
            mediaPlayer.prepare();
            mediaPlayer.start();

            if (!continuous) {
                intervalBeepRunnable = new Runnable() {
                    @Override
                    public void run() {
                        if (!ringing || mediaPlayer == null) return;
                        try {
                            mediaPlayer.seekTo(0);
                            mediaPlayer.start();
                        } catch (Exception ex) {
                            Log.w(TAG, "Interval replay error", ex);
                        }
                        handler.postDelayed(this, 5000L);
                    }
                };
                handler.postDelayed(intervalBeepRunnable, 5000L);
            }
        } catch (Exception ex) {
            Log.e(TAG, "Failed to start order chime MediaPlayer", ex);
        }
    }

    private void stopBeepPlayback() {
        if (intervalBeepRunnable != null) {
            handler.removeCallbacks(intervalBeepRunnable);
            intervalBeepRunnable = null;
        }
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    @SuppressWarnings("deprecation")
    private void startVibration() {
        stopVibration();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;

            long[] pattern = new long[]{0, 450, 220, 450, 950};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
            } else {
                vibrator.vibrate(pattern, 0);
            }
        } catch (Exception ex) {
            Log.w(TAG, "Vibration unavailable", ex);
        }
    }

    private void stopVibration() {
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {
            }
            vibrator = null;
        }
    }

    private void scheduleAutoStop(int maxDurationSec) {
        if (autoStopRunnable != null) {
            handler.removeCallbacks(autoStopRunnable);
        }
        autoStopRunnable = () -> {
            Log.i(TAG, "Alarm auto-stop safety timeout reached (" + maxDurationSec + "s)");
            stopSelf();
        };
        handler.postDelayed(autoStopRunnable, maxDurationSec * 1000L);
    }

    @Override
    public void onDestroy() {
        String prevOrder = activeOrderNo;
        ringing = false;
        if (autoStopRunnable != null) {
            handler.removeCallbacks(autoStopRunnable);
            autoStopRunnable = null;
        }
        stopBeepPlayback();
        stopVibration();
        releaseWakeLock();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            stopForeground(true);
        }
        OrderAlarmPlugin.emitAlarmStopped(prevOrder);
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private static void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
        if (existing != null) return;

        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "New Order Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("Continuous alert sound when a new GSS Collection order arrives");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setBypassDnd(true);
        channel.enableVibration(true);
        // Service handles looping MediaPlayer audio directly so channel sound stays silent to prevent double-audio
        channel.setSound(null, null);
        nm.createNotificationChannel(channel);
    }

    private static Notification buildAlarmNotification(
            Context context,
            String orderNo,
            String formattedTotal,
            String customerName,
            String city,
            String payMethod,
            String firstItem,
            String itemCount
    ) {
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT
                | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra(MainActivity.EXTRA_OPEN_ORDER_NO, orderNo);
        PendingIntent viewOrderPi = PendingIntent.getActivity(context, 1001, openIntent, pendingFlags);

        Intent silenceIntent = new Intent(context, AlarmActionReceiver.class);
        silenceIntent.setAction(ACTION_STOP);
        PendingIntent silencePi = PendingIntent.getBroadcast(context, 1002, silenceIntent, pendingFlags);

        String title = "New Order " + orderNo + (formattedTotal.isEmpty() ? "" : " — " + formattedTotal);
        String summary = customerName
                + (city.isEmpty() ? "" : " (" + city + ")")
                + " • " + payMethod;
        String detail = summary + "\n" + firstItem
                + ("1".equals(itemCount) ? "" : " (+" + itemCount + " items)");

        return new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_order_alert)
                .setColor(0xFFC59B27)
                .setContentTitle(title)
                .setContentText(summary)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(detail))
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(viewOrderPi)
                .setFullScreenIntent(viewOrderPi, true)
                .addAction(0, "View Order", viewOrderPi)
                .addAction(0, "Silence Alarm", silencePi)
                .build();
    }

    private static void postFallbackNotification(Context context, Intent intent) {
        try {
            ensureNotificationChannel(context);
            Notification n = buildAlarmNotification(
                    context,
                    safeStr(intent.getStringExtra(EXTRA_ORDER_NO), "NEW-ORDER"),
                    safeStr(intent.getStringExtra(EXTRA_FORMATTED_TOTAL), ""),
                    safeStr(intent.getStringExtra(EXTRA_CUSTOMER_NAME), "Customer"),
                    safeStr(intent.getStringExtra(EXTRA_CITY), ""),
                    safeStr(intent.getStringExtra(EXTRA_PAY_METHOD), "COD"),
                    safeStr(intent.getStringExtra(EXTRA_FIRST_ITEM), "New Jewellery Order"),
                    safeStr(intent.getStringExtra(EXTRA_ITEM_COUNT), "1")
            );
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(NOTIFICATION_ID, n);
            }
        } catch (Exception ignored) {
        }
    }

    private static String safeStr(@Nullable String val, String fallback) {
        return (val != null && !val.trim().isEmpty()) ? val.trim() : fallback;
    }
}
