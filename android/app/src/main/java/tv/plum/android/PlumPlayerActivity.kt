package tv.plum.android

import android.content.pm.ActivityInfo
import android.os.Bundle
import android.util.Log
import android.view.WindowManager
import android.webkit.CookieManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.HttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView

class PlumPlayerActivity : ComponentActivity() {
    private var player: ExoPlayer? = null
    private var isBuffering by mutableStateOf(true)
    private var playbackError by mutableStateOf<String?>(null)
    private lateinit var mediaItem: MediaItem
    private var startAtMs: Long = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val streamUrl = intent.getStringExtra("stream_url") ?: run { finish(); return }
        val title = intent.getStringExtra("title") ?: "PLUM TV"
        startAtMs = (intent.getDoubleExtra("start_at_seconds", 0.0).coerceAtLeast(0.0) * 1000).toLong()

        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        // Preserve the app's authenticated session for protected PLUM TV media.
        val requestHeaders = mutableMapOf(
            "Referer" to "https://plum.aclclouds.online/",
            "Origin" to "https://plum.aclclouds.online"
        )
        CookieManager.getInstance().getCookie(streamUrl)?.takeIf { it.isNotBlank() }?.let {
            requestHeaders["Cookie"] = it
        }
        val httpDataSourceFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(android.webkit.WebSettings.getDefaultUserAgent(this))
            .setAllowCrossProtocolRedirects(true)
            .setDefaultRequestProperties(requestHeaders)

        // Keep a modest buffer for mobile data while tolerating short network drops.
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(10_000, 30_000, 2_000, 5_000)
            .build()

        val cleanPath = streamUrl.substringBefore("#").substringBefore("?").lowercase()
        val mediaItemBuilder = MediaItem.Builder().setUri(streamUrl)
        when {
            cleanPath.endsWith(".m3u8") -> mediaItemBuilder.setMimeType(MimeTypes.APPLICATION_M3U8)
            cleanPath.endsWith(".mp4") || cleanPath.endsWith(".m4v") -> mediaItemBuilder.setMimeType(MimeTypes.VIDEO_MP4)
            cleanPath.endsWith(".webm") -> mediaItemBuilder.setMimeType(MimeTypes.VIDEO_WEBM)
        }
        mediaItem = mediaItemBuilder.build()

        val mediaDataSourceFactory = DefaultDataSource.Factory(this, httpDataSourceFactory)
        player = ExoPlayer.Builder(this)
            .setLoadControl(loadControl)
            .setMediaSourceFactory(DefaultMediaSourceFactory(mediaDataSourceFactory))
            .build()
            .also { exoPlayer ->
                exoPlayer.addListener(object : Player.Listener {
                    override fun onIsPlayingChanged(isPlaying: Boolean) {
                        if (isPlaying) {
                            isBuffering = false
                            playbackError = null
                            MainActivity.notifyNativePlaybackStarted()
                        }
                    }

                    override fun onPlaybackStateChanged(playbackState: Int) {
                        isBuffering = playbackState == Player.STATE_BUFFERING ||
                            playbackState == Player.STATE_IDLE && playbackError == null
                        if (playbackState == Player.STATE_READY) isBuffering = false
                    }

                    override fun onPlayerError(error: PlaybackException) {
                        isBuffering = false
                        playbackError = playbackErrorMessage(error)
                        Log.e("PLUM TV Player", "Playback failed: ${error.errorCodeName}", error)
                    }
                })
                prepareAndPlay(exoPlayer, startAtMs)
            }

        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = Color.Black) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        AndroidView(
                            modifier = Modifier.fillMaxSize(),
                            factory = { context ->
                                PlayerView(context).apply {
                                    player = this@PlumPlayerActivity.player
                                    useController = true
                                    controllerAutoShow = true
                                    keepScreenOn = true
                                }
                            },
                            update = { it.player = player }
                        )

                        if (isBuffering && playbackError == null) {
                            CircularProgressIndicator(color = Color.White)
                        }

                        playbackError?.let { message ->
                            Column(
                                modifier = Modifier
                                    .align(Alignment.Center)
                                    .background(Color(0xE6000000))
                                    .padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Text("Unable to play this video", color = Color.White, style = MaterialTheme.typography.titleMedium)
                                Text(message, color = Color.White)
                                Button(onClick = {
                                    playbackError = null
                                    isBuffering = true
                                    player?.let { prepareAndPlay(it, startAtMs) }
                                }) {
                                    Text("Try again")
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    private fun prepareAndPlay(exoPlayer: ExoPlayer, positionMs: Long) {
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
        if (positionMs > 0) exoPlayer.setMediaItem(mediaItem, positionMs) else exoPlayer.setMediaItem(mediaItem)
        exoPlayer.prepare()
        exoPlayer.playWhenReady = true
    }

    private fun playbackErrorMessage(error: PlaybackException): String {
        val httpError = generateSequence(error as Throwable?) { it.cause }
            .filterIsInstance<HttpDataSource.InvalidResponseCodeException>()
            .firstOrNull()
        val code = httpError?.responseCode

        return when {
            code == 401 || code == 403 -> "This video link has expired or access was denied. Please refresh the source link."
            code == 404 -> "The video file could not be found at its source."
            code == 416 -> "The video host rejected the playback range request. This source may not support streaming correctly."
            code == 429 -> "The video host is temporarily limiting requests. Please try again later."
            code != null && code in 500..599 -> "The video host is temporarily unavailable. Please try again later."
            error.errorCode == PlaybackException.ERROR_CODE_PARSING_CONTAINER_UNSUPPORTED ||
                error.errorCode == PlaybackException.ERROR_CODE_PARSING_MANIFEST_UNSUPPORTED ->
                "This video format or stream is not supported."
            error.errorCode == PlaybackException.ERROR_CODE_DECODING_FORMAT_UNSUPPORTED ||
                error.errorCode == PlaybackException.ERROR_CODE_DECODING_FORMAT_EXCEEDS_CAPABILITIES ->
                "This video uses an encoding this device cannot play."
            else -> "The stream could not be loaded. Check the link and your internet connection, then try again."
        }
    }

    override fun onStop() {
        super.onStop()
        player?.release()
        player = null
    }

    override fun onDestroy() {
        player?.release()
        player = null
        super.onDestroy()
    }
}
