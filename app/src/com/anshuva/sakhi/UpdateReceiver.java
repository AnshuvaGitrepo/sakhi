package com.anshuva.sakhi;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

/** Result of an in-app update install (PackageInstaller session). Not exported: only the system installer calls it. */
public class UpdateReceiver extends BroadcastReceiver {
    @Override
    @SuppressWarnings("deprecation")
    public void onReceive(Context ctx, Intent i) {
        if (!Updater.ACTION_INSTALL.equals(i.getAction())) return;
        int status = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -999);
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            // Android's own "Do you want to update this app?" screen: the user taps Update
            Intent confirm = Build.VERSION.SDK_INT >= 33
                ? i.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class)
                : (Intent) i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { ctx.startActivity(confirm); } catch (Exception e) { MainActivity.installResult("failed", ""); }
            }
            return;
        }
        String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        String code;
        switch (status) {
            case PackageInstaller.STATUS_SUCCESS: code = "success"; break;
            case PackageInstaller.STATUS_FAILURE_ABORTED: code = "cancelled"; break;
            case PackageInstaller.STATUS_FAILURE_CONFLICT: code = "conflict"; break;
            case PackageInstaller.STATUS_FAILURE_INCOMPATIBLE: code = "incompatible"; break;
            case PackageInstaller.STATUS_FAILURE_STORAGE: code = "storage"; break;
            case PackageInstaller.STATUS_FAILURE_BLOCKED: code = "blocked"; break;
            default: code = "failed";
        }
        MainActivity.installResult(code, msg == null ? "" : msg);
    }
}
