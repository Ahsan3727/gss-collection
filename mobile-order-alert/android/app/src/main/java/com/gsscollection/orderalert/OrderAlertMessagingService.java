package com.gsscollection.orderalert;

import androidx.annotation.NonNull;

import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * Custom FirebaseMessagingService extending Capacitor's MessagingService.
 * Runs even when the app is backgrounded, locked, or swiped away to start/stop OrderAlarmService
 * immediately on high-priority data-only FCM pushes, while still forwarding events to Capacitor JS.
 */
public class OrderAlertMessagingService extends MessagingService {
    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        Map<String, String> data = remoteMessage.getData();
        if (data != null && !data.isEmpty()) {
            String type = data.get("type");
            if ("NEW_ORDER".equals(type)) {
                OrderAlarmService.start(getApplicationContext(), data);
            } else if ("STOP_ALARM".equals(type)) {
                OrderAlarmService.stop(getApplicationContext());
            }
        }
        super.onMessageReceived(remoteMessage);
    }
}
