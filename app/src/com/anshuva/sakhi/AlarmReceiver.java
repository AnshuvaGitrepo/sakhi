package com.anshuva.sakhi;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        int id = i.getIntExtra("id", 1);
        String title = i.getStringExtra("title"), body = i.getStringExtra("body");
        if (title != null) Notify.show(c, id, title, body != null ? body : "");
        if (i.getBooleanExtra("daily", false)) {
            int h = i.getIntExtra("h", 9), m = i.getIntExtra("m", 0);
            Intent next = new Intent();
            next.putExtras(i);
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Alarms.set(am, Alarms.nextTime(h, m) + (Alarms.nextTime(h, m) - System.currentTimeMillis() < 60000 ? 86400000L : 0), Alarms.pi(c, id, next));
        }
    }
}
