package com.gsscollection.orderalert;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Handles the "Silence Alarm" notification button directly from the lockscreen or notification shade.
 */
public class AlarmActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        if (OrderAlarmService.ACTION_STOP.equals(intent.getAction())) {
            OrderAlarmService.stop(context);
        }
    }
}
