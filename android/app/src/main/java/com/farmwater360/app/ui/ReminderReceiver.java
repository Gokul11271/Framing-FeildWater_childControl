package com.farmwater360.app.ui;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import com.farmwater360.app.R;

/**
 * Posts the "please switch OFF the motor" notification when the irrigation timer ends.
 * Scheduled through AlarmManager, so it works even when the app is closed.
 */
public class ReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL_ID = "farmwater_alerts";
    static final String EXTRA_OPEN_TIMER = "open_timer";
    private static final String EXTRA_TITLE = "title";
    private static final String EXTRA_MESSAGE = "message";
    private static final String EXTRA_ID = "id";

    @Override
    public void onReceive(Context context, Intent intent) {
        String id = intent.getStringExtra(EXTRA_ID);
        show(context, id == null ? 1 : id.hashCode(), intent.getStringExtra(EXTRA_TITLE), intent.getStringExtra(EXTRA_MESSAGE));
    }

    static PendingIntent pendingIntent(Context ctx, String id, String title, String message) {
        Intent i = new Intent(ctx, ReminderReceiver.class)
                .setAction("com.farmwater360.REMINDER." + id)
                .putExtra(EXTRA_ID, id)
                .putExtra(EXTRA_TITLE, title)
                .putExtra(EXTRA_MESSAGE, message);
        return PendingIntent.getBroadcast(ctx, id.hashCode(), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void createChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Irrigation reminders", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Motor switch-off reminders, rain and irrigation alerts");
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[]{0, 400, 200, 400, 200, 400});
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.createNotificationChannel(ch);
    }

    static void show(Context ctx, int notifId, String title, String message) {
        createChannel(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        Intent open = new Intent(ctx, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra(EXTRA_OPEN_TIMER, true);
        PendingIntent content = PendingIntent.getActivity(ctx, notifId, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, CHANNEL_ID)
                : new Notification.Builder(ctx).setPriority(Notification.PRIORITY_HIGH)
                    .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
        Notification n = b.setSmallIcon(R.drawable.ic_stat_drop)
                .setContentTitle(title)
                .setContentText(message)
                .setStyle(new Notification.BigTextStyle().bigText(message))
                .setCategory(Notification.CATEGORY_ALARM)
                .setContentIntent(content)
                .setAutoCancel(true)
                .build();
        nm.notify(notifId, n);
    }
}
