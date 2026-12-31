package com.anshuva.sakhi;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;

final class Notify {
    static final String CH = "sakhi_reminders";

    static void ensureChannel(Context c, String name) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            NotificationChannel ch = nm.getNotificationChannel(CH);
            String nm2 = name != null ? name : "Reminders";
            if (ch == null) {
                ch = new NotificationChannel(CH, nm2, NotificationManager.IMPORTANCE_HIGH);
                ch.enableVibration(true);
                ch.enableLights(true);
                ch.setLightColor(Color.rgb(226, 51, 107));
                nm.createNotificationChannel(ch);
            } else if (name != null && !name.contentEquals(ch.getName())) {
                ch.setName(name);
                nm.createNotificationChannel(ch);
            }
        }
    }

    static boolean enabled(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (!nm.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = nm.getNotificationChannel(CH);
            if (ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return true;
    }

    static void show(Context c, int id, String title, String body) {
        ensureChannel(c, null);
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat)
         .setContentTitle(title)
         .setContentText(body)
         .setStyle(new Notification.BigTextStyle().bigText(body))
         .setColor(Color.rgb(226, 51, 107))
         .setAutoCancel(true)
         .setContentIntent(pi)
         .setCategory(Notification.CATEGORY_REMINDER)
         .setVisibility(Notification.VISIBILITY_PRIVATE)
         .setPublicVersion(new Notification.Builder(c).setSmallIcon(R.drawable.ic_stat).setContentTitle("Sakhi").setColor(Color.rgb(226, 51, 107)).build());
        if (Build.VERSION.SDK_INT < 26) b.setDefaults(Notification.DEFAULT_ALL).setPriority(Notification.PRIORITY_HIGH);
        try {
            ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(id, b.build());
        } catch (SecurityException e) { /* permission not granted */ }
    }
}
