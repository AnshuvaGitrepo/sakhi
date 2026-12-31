package com.anshuva.sakhi;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;

final class Alarms {
    static final String ACTION = "com.anshuva.sakhi.ALARM";
    static final int ONCE_BASE = 100, DAILY_BASE = 5000;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("alarms", Context.MODE_PRIVATE); }

    static synchronized void store(Context c, String json) {
        prefs(c).edit().putString("json", json).apply();
        apply(c);
    }

    static PendingIntent pi(Context c, int code, Intent extras) {
        Intent i = extras != null ? extras : new Intent(c, AlarmReceiver.class);
        i.setAction(ACTION);
        i.setClass(c, AlarmReceiver.class);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void set(AlarmManager am, long t, PendingIntent p) {
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
            else am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, p);
        }
    }

    static synchronized void apply(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences p = prefs(c);
        int oldOnce = p.getInt("onceCount", 0), oldDaily = p.getInt("dailyCount", 0);
        for (int i = 0; i < oldOnce; i++) { PendingIntent x = pi(c, ONCE_BASE + i, null); am.cancel(x); x.cancel(); }
        for (int i = 0; i < oldDaily; i++) { PendingIntent x = pi(c, DAILY_BASE + i, null); am.cancel(x); x.cancel(); }
        int once = 0, daily = 0;
        try {
            String js = p.getString("json", null);
            if (js != null) {
                JSONObject o = new JSONObject(js);
                if (o.has("channel")) Notify.ensureChannel(c, o.optString("channel", "Reminders"));
                JSONArray a = o.optJSONArray("once");
                long now = System.currentTimeMillis();
                if (a != null) for (int i = 0; i < a.length() && once < 400; i++) {
                    JSONObject x = a.getJSONObject(i);
                    long t = x.getLong("t");
                    if (t <= now) continue;
                    Intent in = new Intent();
                    in.putExtra("title", x.optString("title")).putExtra("body", x.optString("body"))
                      .putExtra("id", ONCE_BASE + once).putExtra("daily", false);
                    set(am, t, pi(c, ONCE_BASE + once, in));
                    once++;
                }
                JSONArray d = o.optJSONArray("daily");
                if (d != null) for (int i = 0; i < d.length() && daily < 10; i++) {
                    JSONObject x = d.getJSONObject(i);
                    int h = x.optInt("h", 9), m = x.optInt("m", 0);
                    Intent in = new Intent();
                    in.putExtra("title", x.optString("title")).putExtra("body", x.optString("body"))
                      .putExtra("id", DAILY_BASE + daily).putExtra("daily", true).putExtra("h", h).putExtra("m", m);
                    set(am, nextTime(h, m), pi(c, DAILY_BASE + daily, in));
                    daily++;
                }
            }
        } catch (Exception e) { /* bad json: nothing scheduled */ }
        p.edit().putInt("onceCount", once).putInt("dailyCount", daily).apply();
    }

    static long nextTime(int h, int m) {
        Calendar cal = Calendar.getInstance();
        cal.set(Calendar.HOUR_OF_DAY, h); cal.set(Calendar.MINUTE, m); cal.set(Calendar.SECOND, 0); cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 5000) cal.add(Calendar.DAY_OF_YEAR, 1);
        return cal.getTimeInMillis();
    }
}
