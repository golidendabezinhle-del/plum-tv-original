package tv.plum.cloudapp

import android.content.pm.ActivityInfo
import android.os.Bundle
import android.view.WindowManager
import android.webkit.CookieManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.Player
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView

class PlumPlayerActivity : ComponentActivity() {
    private var player: ExoPlayer? = null
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val streamUrl = intent.getStringExtra("stream_url") ?: run { finish(); return }
        val startAtMs = (intent.getDoubleExtra("start_at_seconds", 0.0).coerceAtLeast(0.0) * 1000).toLong()
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val headers = mutableMapOf(
            "Referer" to "https://plum.cloud-plus.aclclouds.online/",
            "Origin" to "https://plum.cloud-plus.aclclouds.online"
        )
        CookieManager.getInstance().getCookie(streamUrl)?.takeIf { it.isNotBlank() }?.let { headers["Cookie"] = it }
        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(android.webkit.WebSettings.getDefaultUserAgent(this))
            .setAllowCrossProtocolRedirects(true)
            .setDefaultRequestProperties(headers)
        val itemBuilder = MediaItem.Builder().setUri(streamUrl)
        if (streamUrl.substringBefore("?").substringBefore("#").endsWith(".m3u8", true)) {
            itemBuilder.setMimeType(MimeTypes.APPLICATION_M3U8)
        }
        val mediaFactory = DefaultDataSource.Factory(this, httpFactory)
        val loadControl = DefaultLoadControl.Builder().setBufferDurationsMs(10_000, 30_000, 2_000, 5_000).build()
        player = ExoPlayer.Builder(this).setLoadControl(loadControl)
            .setMediaSourceFactory(DefaultMediaSourceFactory(mediaFactory)).build().also { exo ->
                exo.addListener(object : Player.Listener {
                    override fun onIsPlayingChanged(isPlaying: Boolean) {
                        if (isPlaying) MainActivity.notifyNativePlaybackStarted()
                    }
                })
                if (startAtMs > 0) exo.setMediaItem(itemBuilder.build(), startAtMs) else exo.setMediaItem(itemBuilder.build())
                exo.prepare()
                exo.playWhenReady = true
            }
        setContent {
            MaterialTheme {
                Surface(Modifier.fillMaxSize(), color = androidx.compose.ui.graphics.Color.Black) {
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
                        update = { view -> view.player = player }
                    )
                }
            }
        }
    }
    override fun onStop() { super.onStop(); player?.release(); player = null }
    override fun onDestroy() { player?.release(); player = null; super.onDestroy() }
}