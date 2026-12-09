package com.gsscollection.orderalert;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.Map;

/**
 * Capacitor native bridge exposing the Android OrderAlarmService to the React UI.
 */
@CapacitorPlugin(name = "OrderAlarm")
public class OrderAlarmPlugin extends Plugin {
    private static WeakReference<OrderAlarmPlugin> activePluginRef = new WeakReference<>(null);
    private static final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        super.load();
        activePluginRef = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        OrderAlarmPlugin current = activePluginRef.get();
        if (current == this) {
            activePluginRef.clear();
        }
        super.handleOnDestroy();
    }

    public static void emitAlarmStarted() {
        OrderAlarmPlugin plugin = activePluginRef.get();
        if (plugin == null) return;
        JSObject payload = buildRingingStateJS();
        mainHandler.post(() -> plugin.notifyListeners("alarmStarted", payload));
    }

    public static void emitAlarmStopped(String orderNo) {
        OrderAlarmPlugin plugin = activePluginRef.get();
        if (plugin == null) return;
        JSObject payload = new JSObject();
        if (orderNo != null && !orderNo.isEmpty()) {
            payload.put("orderNo", orderNo);
        }
        mainHandler.post(() -> plugin.notifyListeners("alarmStopped", payload));
    }

    private static JSObject buildRingingStateJS() {
        JSObject ret = new JSObject();
        boolean isRinging = OrderAlarmService.isCurrentlyRinging();
        ret.put("ringing", isRinging);
        if (isRinging) {
            Map<String, String> data = OrderAlarmService.getActivePayload();
            ret.put("orderNo", data.get(OrderAlarmService.EXTRA_ORDER_NO));
            ret.put("formattedTotal", data.get(OrderAlarmService.EXTRA_FORMATTED_TOTAL));
            ret.put("customerName", data.get(OrderAlarmService.EXTRA_CUSTOMER_NAME));
            ret.put("city", data.get(OrderAlarmService.EXTRA_CITY));
            ret.put("payMethod", data.get(OrderAlarmService.EXTRA_PAY_METHOD));
            ret.put("firstItem", data.get(OrderAlarmService.EXTRA_FIRST_ITEM));
            ret.put("itemCount", data.get(OrderAlarmService.EXTRA_ITEM_COUNT));
        }
        return ret;
    }

    @PluginMethod
    public void startAlarm(PluginCall call) {
        Map<String, String> data = new HashMap<>();
        data.put(OrderAlarmService.EXTRA_ORDER_NO, call.getString("orderNo", "NEW-ORDER"));
        data.put(OrderAlarmService.EXTRA_FORMATTED_TOTAL, call.getString("formattedTotal", ""));
        data.put(OrderAlarmService.EXTRA_CUSTOMER_NAME, call.getString("customerName", "Customer"));
        data.put(OrderAlarmService.EXTRA_CITY, call.getString("city", ""));
        data.put(OrderAlarmService.EXTRA_PAY_METHOD, call.getString("payMethod", "COD"));
        data.put(OrderAlarmService.EXTRA_FIRST_ITEM, call.getString("firstItem", "New Jewellery Order"));
        data.put(OrderAlarmService.EXTRA_ITEM_COUNT, call.getString("itemCount", "1"));

        OrderAlarmService.start(getContext(), data);
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopAlarm(PluginCall call) {
        OrderAlarmService.stop(getContext());
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void isRinging(PluginCall call) {
        call.resolve(buildRingingStateJS());
    }

    @PluginMethod
    public void testAlarm(PluginCall call) {
        Map<String, String> data = new HashMap<>();
        data.put(OrderAlarmService.EXTRA_ORDER_NO, "GSS-TEST");
        data.put(OrderAlarmService.EXTRA_FORMATTED_TOTAL, "Rs. 9,999");
        data.put(OrderAlarmService.EXTRA_CUSTOMER_NAME, "Test Customer");
        data.put(OrderAlarmService.EXTRA_CITY, "Lahore");
        data.put(OrderAlarmService.EXTRA_PAY_METHOD, "COD");
        data.put(OrderAlarmService.EXTRA_FIRST_ITEM, "Test 925 Silver Ring (Emerald, Size 7)");
        data.put(OrderAlarmService.EXTRA_ITEM_COUNT, "1");

        OrderAlarmService.start(getContext(), data);
        JSObject ret = new JSObject();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setAlarmConfig(PluginCall call) {
        boolean overrideSilent = Boolean.TRUE.equals(call.getBoolean("overrideSilent", true));
        String repeatMode = call.getString("repeatMode", "continuous");
        Integer maxDurObj = call.getInt("maxDurationSec", 600);
        int maxDurationSec = maxDurObj != null ? maxDurObj : 600;

        OrderAlarmService.saveConfig(getContext(), overrideSilent, repeatMode, maxDurationSec);
        JSObject ret = new JSObject();
        ret.put("saved", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + pkg));
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + pkg));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception ex) {
            try {
                Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void getPendingOrderToOpen(PluginCall call) {
        String orderNo = MainActivity.consumePendingOrderNo();
        JSObject ret = new JSObject();
        if (orderNo != null && !orderNo.isEmpty()) {
            ret.put("orderNo", orderNo);
        }
        call.resolve(ret);
    }
}
