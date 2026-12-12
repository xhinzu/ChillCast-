package com.myujiku.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.annotation.Nullable;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MediaPlaybackService extends Service {
    public static final String CHANNEL_ID = "myujiku_playback_channel";
    public static final int NOTIFICATION_ID = 1001;

    public static final String ACTION_UPDATE = "com.myujiku.app.ACTION_UPDATE";
    public static final String ACTION_PLAY = "com.myujiku.app.ACTION_PLAY";
    public static final String ACTION_PAUSE = "com.myujiku.app.ACTION_PAUSE";
    public static final String ACTION_NEXT = "com.myujiku.app.ACTION_NEXT";
    public static final String ACTION_PREV = "com.myujiku.app.ACTION_PREV";
    public static final String ACTION_STOP = "com.myujiku.app.ACTION_STOP";

    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;
    private final ExecutorService artworkExecutor = Executors.newSingleThreadExecutor();

    private String currentTitle = "MyuJiku";
    private String currentArtist = "Playing in background";
    private String currentArtworkUrl = "";
    private Bitmap currentArtworkBitmap = null;
    private boolean currentIsPlaying = false;
    private long currentPositionMs = 0L;
    private long currentDurationMs = 0L;

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        mediaSession = new MediaSession(this, "MyuJikuMediaSession");
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                BackgroundAudioPlugin.dispatchMediaAction("play");
            }

            @Override
            public void onPause() {
                BackgroundAudioPlugin.dispatchMediaAction("pause");
            }

            @Override
            public void onSkipToNext() {
                BackgroundAudioPlugin.dispatchMediaAction("next");
            }

            @Override
            public void onSkipToPrevious() {
                BackgroundAudioPlugin.dispatchMediaAction("previous");
            }

            @Override
            public void onSeekTo(long pos) {
                currentPositionMs = Math.max(0L, pos);
                BackgroundAudioPlugin.dispatchMediaSeek(pos);
                updateNotificationAndSession();
            }
        });
        mediaSession.setActive(true);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MyuJiku::MediaPlaybackWakeLock");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.getAction() != null) {
            String action = intent.getAction();
            switch (action) {
                case ACTION_PLAY:
                    currentIsPlaying = true;
                    BackgroundAudioPlugin.dispatchMediaAction("play");
                    updateNotificationAndSession();
                    break;
                case ACTION_PAUSE:
                    currentIsPlaying = false;
                    BackgroundAudioPlugin.dispatchMediaAction("pause");
                    updateNotificationAndSession();
                    break;
                case ACTION_NEXT:
                    BackgroundAudioPlugin.dispatchMediaAction("next");
                    break;
                case ACTION_PREV:
                    BackgroundAudioPlugin.dispatchMediaAction("previous");
                    break;
                case ACTION_STOP:
                    releaseWakeLock();
                    stopForeground(STOP_FOREGROUND_REMOVE);
                    stopSelf();
                    return START_NOT_STICKY;
                case ACTION_UPDATE:
                default:
                    String title = intent.getStringExtra("title");
                    String artist = intent.getStringExtra("artist");
                    String artworkUrl = intent.getStringExtra("artworkUrl");
                    currentIsPlaying = intent.getBooleanExtra("isPlaying", false);
                    if (intent.hasExtra("positionMs")) {
                        currentPositionMs = Math.max(0L, intent.getLongExtra("positionMs", 0L));
                    }
                    if (intent.hasExtra("durationMs")) {
                        currentDurationMs = Math.max(0L, intent.getLongExtra("durationMs", 0L));
                    }
                    if (title != null && !title.isEmpty()) currentTitle = title;
                    if (artist != null && !artist.isEmpty()) currentArtist = artist;

                    if (artworkUrl != null && !artworkUrl.equals(currentArtworkUrl)) {
                        currentArtworkUrl = artworkUrl;
                        loadArtworkAsync(artworkUrl);
                    }
                    updateNotificationAndSession();
                    break;
            }
        } else {
            updateNotificationAndSession();
        }

        if (currentIsPlaying) {
            acquireWakeLock();
        } else {
            releaseWakeLock();
        }

        return START_STICKY;
    }

    private void loadArtworkAsync(final String urlStr) {
        if (urlStr == null || urlStr.isEmpty()) {
            currentArtworkBitmap = null;
            return;
        }
        artworkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(4000);
                conn.setReadTimeout(4000);
                conn.setDoInput(true);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    Bitmap bmp = BitmapFactory.decodeStream(is);
                    if (bmp != null && urlStr.equals(currentArtworkUrl)) {
                        currentArtworkBitmap = bmp;
                        updateNotificationAndSession();
                    }
                }
            } catch (Exception ignored) {
                // Keep fallback icon
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void updateNotificationAndSession() {
        long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_SEEK_TO;

        PlaybackState state = new PlaybackState.Builder()
                .setActions(actions)
                .setState(
                        currentIsPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        currentPositionMs,
                        currentIsPlaying ? 1.0f : 0.0f
                )
                .build();
        mediaSession.setPlaybackState(state);

        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist);
        if (currentDurationMs > 0L) {
            metaBuilder.putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs);
        }
        if (currentArtworkBitmap != null) {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, currentArtworkBitmap);
        }
        mediaSession.setMetadata(metaBuilder.build());

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevPending = buildServicePendingIntent(ACTION_PREV, 1);
        PendingIntent playPausePending = buildServicePendingIntent(
                currentIsPlaying ? ACTION_PAUSE : ACTION_PLAY,
                2
        );
        PendingIntent nextPending = buildServicePendingIntent(ACTION_NEXT, 3);

        Notification.Action prevAction = new Notification.Action.Builder(
                android.R.drawable.ic_media_previous,
                "Previous",
                prevPending
        ).build();

        Notification.Action playPauseAction = new Notification.Action.Builder(
                currentIsPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                currentIsPlaying ? "Pause" : "Play",
                playPausePending
        ).build();

        Notification.Action nextAction = new Notification.Action.Builder(
                android.R.drawable.ic_media_next,
                "Next",
                nextPending
        ).build();

        Bitmap largeIcon = currentArtworkBitmap != null
                ? currentArtworkBitmap
                : BitmapFactory.decodeResource(getResources(), R.mipmap.ic_launcher);

        Notification.Builder builder = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setLargeIcon(largeIcon)
                .setContentTitle(currentTitle)
                .setContentText(currentArtist)
                .setContentIntent(contentIntent)
                .setOngoing(currentIsPlaying)
                .setShowWhen(false)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(prevAction)
                .addAction(playPauseAction)
                .addAction(nextAction)
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));

        Notification notification = builder.build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private PendingIntent buildServicePendingIntent(String action, int requestCode) {
        Intent i = new Intent(this, MediaPlaybackService.class);
        i.setAction(action);
        return PendingIntent.getService(
                this,
                requestCode,
                i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "MyuJiku Playback",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Background audio playback and notification controls");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        artworkExecutor.shutdownNow();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}

