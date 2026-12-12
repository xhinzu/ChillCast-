package com.myujiku.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BackgroundAudio")
public class BackgroundAudioPlugin extends Plugin {
    private static BackgroundAudioPlugin activeInstance;

    @Override
    public void load() {
        activeInstance = this;
    }

    public static void dispatchMediaAction(String action) {
        if (activeInstance != null) {
            JSObject data = new JSObject();
            data.put("action", action);
            activeInstance.notifyListeners("mediaAction", data);
        }
    }

    public static void dispatchMediaSeek(long positionMs) {
        if (activeInstance != null) {
            JSObject data = new JSObject();
            data.put("action", "seek");
            data.put("positionSec", positionMs / 1000.0);
            activeInstance.notifyListeners("mediaAction", data);
        }
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        MainActivity.backgroundPlaybackEnabled = enabled;

        if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Context ctx = getContext();
            if (ctx != null && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                if (getActivity() != null) {
                    ActivityCompat.requestPermissions(
                            getActivity(),
                            new String[]{Manifest.permission.POST_NOTIFICATIONS},
                            1011
                    );
                }
            }
        }

        if (!enabled) {
            stopServiceInternal();
        }
        call.resolve();
    }

    @PluginMethod
    public void updateNowPlaying(PluginCall call) {
        if (!MainActivity.backgroundPlaybackEnabled) {
            call.resolve();
            return;
        }

        Context ctx = getContext();
        if (ctx == null) {
            call.resolve();
            return;
        }

        String title = call.getString("title", "MyuJiku");
        String artist = call.getString("artist", "Playing in background");
        String artworkUrl = call.getString("artworkUrl", "");
        boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));
        long positionMs = call.getDouble("positionMs", 0.0).longValue();
        long durationMs = call.getDouble("durationMs", 0.0).longValue();

        Intent intent = new Intent(ctx, MediaPlaybackService.class);
        intent.setAction(MediaPlaybackService.ACTION_UPDATE);
        intent.putExtra("title", title);
        intent.putExtra("artist", artist);
        intent.putExtra("artworkUrl", artworkUrl);
        intent.putExtra("isPlaying", isPlaying);
        intent.putExtra("positionMs", positionMs);
        intent.putExtra("durationMs", durationMs);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(intent);
        } else {
            ctx.startService(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopServiceInternal();
        call.resolve();
    }

    private void stopServiceInternal() {
        Context ctx = getContext();
        if (ctx != null) {
            Intent intent = new Intent(ctx, MediaPlaybackService.class);
            intent.setAction(MediaPlaybackService.ACTION_STOP);
            ctx.startService(intent);
        }
    }
}

