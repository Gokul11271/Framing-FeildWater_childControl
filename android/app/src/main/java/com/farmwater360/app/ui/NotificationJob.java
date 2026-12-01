package com.farmwater360.app.ui;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Background check for account notifications (irrigation started / completed, motor-off
 * reminder, IVR results) while the app is closed. Runs about every 15 minutes - the shortest
 * period Android allows - whenever the phone has internet, and keeps running after a reboot.
 */
public class NotificationJob extends JobService {
    private static final int JOB_ID = 3601;
    static final String PREFS = "fw360_account";

    /** Called from the web app after login / sync. */
    static void configure(Context ctx, String apiBase, String token, String deviceId, long lastId) {
        SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit()
                .putString("base", apiBase).putString("token", token).putString("device", deviceId);
        long saved = ctx.getSharedPreferences(PREFS, MODE_PRIVATE).getLong("last_id", -1);
        if (lastId > saved) e.putLong("last_id", lastId);
        e.apply();
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js == null || js.getPendingJob(JOB_ID) != null) return;
        js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(ctx, NotificationJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPeriodic(15 * 60 * 1000L)
                .setPersisted(true)
                .build());
    }

    /** Called on logout. */
    static void clear(Context ctx) {
        ctx.getSharedPreferences(PREFS, MODE_PRIVATE).edit().clear().apply();
        JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        if (js != null) js.cancel(JOB_ID);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try { check(getApplicationContext()); } catch (Exception ignored) { }
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    static void check(Context ctx) throws Exception {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
        String base = p.getString("base", ""), token = p.getString("token", ""), device = p.getString("device", "");
        long lastId = p.getLong("last_id", -1);
        if (base.isEmpty() || token.isEmpty() || lastId < 0) return;

        HttpURLConnection c = (HttpURLConnection) new URL(base + "/notifications?after=" + lastId).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("X-Device-Id", device);
        int code = c.getResponseCode();
        if (code == 401) { clear(ctx); return; }   // logged out elsewhere
        if (code != 200) return;
        StringBuilder sb = new StringBuilder();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) {
            String line;
            while ((line = r.readLine()) != null) sb.append(line);
        }
        JSONArray arr = new JSONArray(sb.toString());   // newest first
        long max = lastId;
        for (int i = arr.length() - 1; i >= 0; i--) {
            JSONObject n = arr.getJSONObject(i);
            long id = n.getLong("id");
            ReminderReceiver.show(ctx, (int) (100000 + id % 100000), n.optString("title"), n.optString("message"));
            max = Math.max(max, id);
        }
        if (max > lastId) p.edit().putLong("last_id", max).apply();
    }
}
