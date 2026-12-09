package com.gsscollection.orderalert;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String EXTRA_OPEN_ORDER_NO = "OPEN_ORDER_NO";
    private static volatile String pendingOrderNo = null;

    public static String consumePendingOrderNo() {
        String val = pendingOrderNo;
        pendingOrderNo = null;
        return val;
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(OrderAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        captureOrderIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        captureOrderIntent(intent);
    }

    private void captureOrderIntent(Intent intent) {
        if (intent == null) return;
        String orderNo = intent.getStringExtra(EXTRA_OPEN_ORDER_NO);
        boolean wakeForAlarm = OrderAlarmService.isCurrentlyRinging()
                || (orderNo != null && !orderNo.trim().isEmpty());
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(wakeForAlarm);
            setTurnScreenOn(wakeForAlarm);
        }
        if (orderNo != null && !orderNo.trim().isEmpty()) {
            pendingOrderNo = orderNo.trim();
        }
    }
}
