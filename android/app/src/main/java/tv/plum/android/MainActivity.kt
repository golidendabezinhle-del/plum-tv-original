package tv.plum.android

import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Typeface
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.provider.DocumentsContract
import android.os.Build
import android.os.Environment
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.Gravity
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.DownloadListener
import android.webkit.SafeBrowsingResponse
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import androidx.activity.ComponentActivity

/**
 * PLUM TV Android shell.
 *
 * The website is the source of truth for viewer and administrator screens.
 * Keeping the actual site in WebView means the Android app receives the same
 * catalogue, artwork, routes, authentication, admin tools and upload workflow
 * instead of maintaining a second, incomplete native UI.
 */
class MainActivity : ComponentActivity() {
    companion object {
        private const val WEBSITE_URL = "https://plum.aclclouds.online/"
        private val WEBSITE_HOSTS = setOf("plum.aclclouds.online")
        private const val FILE_CHOOSER_REQUEST = 4107
        private const val LOCAL_FOLDER_REQUEST = 4110
        private const val LOCAL_FILES_REQUEST = 4111
        @Volatile
        private var activeActivity: MainActivity? = null

        fun notifyNativePlaybackStarted() {
            activeActivity?.let { activity ->
                activity.runOnUiThread {
                    if (activity::webView.isInitialized) {
                        activity.webView.evaluateJavascript(
                            "window.dispatchEvent(new Event(\\u0027plum-native-playback-started\\u0027));",
                            null
                        )
                    }
                }
            }
        }
    }

    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private lateinit var loading: ProgressBar
    private var fileCallback: android.webkit.ValueCallback<Array<Uri>>? = null
    private var fullscreenView: View? = null
    private var fullscreenCallback: WebChromeClient.CustomViewCallback? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activeActivity = this

        window.statusBarColor = AndroidColor.rgb(7, 3, 10)
        window.navigationBarColor = AndroidColor.rgb(7, 3, 10)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.isNavigationBarContrastEnforced = false
            window.isStatusBarContrastEnforced = false
        }

        root = FrameLayout(this).apply {
            setBackgroundColor(AndroidColor.rgb(7, 3, 10))
        }
        webView = WebView(this)
        loading = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = false
            max = 100
            progress = 0
            visibility = View.VISIBLE
        }

        root.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        root.addView(
            loading,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(3)
            )
        )
        setContentView(root)

        configureWebView()
        // Always start from the official PLUM domain; do not restore an old hosted URL.
        webView.loadUrl(websiteDeepLink(intent) ?: WEBSITE_URL)
    }

    private fun websiteDeepLink(source: Intent?): String? {
        val uri = source?.data ?: return null
        val scheme = uri.scheme?.lowercase()
        val host = uri.host?.lowercase() ?: return null
        if (scheme != "https" || host !in WEBSITE_HOSTS) return null
        // When PLUM is already installed, resolve the shared download-page URL
        // straight to the selected title inside the app.
        if (uri.path == "/get-app") {
            val target = uri.getQueryParameter("continue")
            if (target != null && target.startsWith("/title/") && !target.startsWith("//") &&
                !target.contains("\\") && !target.contains('\n') && !target.contains('\r')) {
                return "https://$host$target"
            }
        }
        return uri.toString()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        websiteDeepLink(intent)?.let { url ->
            if (::webView.isInitialized) webView.loadUrl(url)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            loadsImagesAutomatically = true
            blockNetworkImage = false
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            allowFileAccess = true
            allowContentAccess = true
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) safeBrowsingEnabled = true
        }

        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(webView, true)
        }

        webView.addJavascriptInterface(NativeDownloadsBridge(), "PlumNative")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return handleNavigation(request.url)
            }

            @Deprecated("Deprecated in Android API")
            override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
                return handleNavigation(Uri.parse(url))
            }

            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                loading.visibility = View.VISIBLE
                loading.progress = 5
            }

            override fun onPageFinished(view: WebView, url: String) {
                // Keep the Android shell visually identical to the live website.
                // Only remove the third-party editor badge; the website owns all PLUM navigation.
                view.evaluateJavascript(
                    """
                    document.querySelectorAll('#lovable-badge, [aria-label="Edit with Lovable"]').forEach(function(element) {
                      element.remove();
                    });
                    """.trimIndent(),
                    null
                )

                // Hand direct MP4/HLS playback to the installed Android player, even
                // when the hosted website bundle has not yet been refreshed.
                view.evaluateJavascript(
                    """
                    (function() {
                      // WebView may expose the JavaScript bridge just after page load.
                      // Retry installation so one early timing miss cannot disable native playback.
                      function installNativePlayback() {
                        if (window.__plumNativePlaybackInstalled) return true;
                        if (!window.PlumNative || typeof window.PlumNative.playStream !== "function" ||
                            !window.HTMLMediaElement || !window.XMLHttpRequest) return false;
                        window.__plumNativePlaybackInstalled = true;
                        var hlsCandidate = "";
                        var originalOpen = XMLHttpRequest.prototype.open;
                        XMLHttpRequest.prototype.open = function(method, url) {
                          try {
                            if (typeof url === "string" && /\.m3u8(?:[?#]|$)/i.test(url)) {
                              hlsCandidate = new URL(url, window.location.href).href;
                            }
                          } catch (_) {}
                          return originalOpen.apply(this, arguments);
                        };
                        var originalPlay = HTMLMediaElement.prototype.play;
                        HTMLMediaElement.prototype.play = function() {
                          if (this instanceof HTMLVideoElement && window.PlumNative &&
                              typeof window.PlumNative.playStream === "function") {
                            var raw = this.currentSrc || this.src || this.getAttribute("src") || "";
                            var candidate = raw && !/^blob:/i.test(raw) ? raw : hlsCandidate;
                            if (candidate && /^https?:/i.test(candidate) &&
                                (/\.(m3u8|mp4|m4v|webm|mov|ogv|ogg|mkv)(?:[?#]|$)/i.test(candidate) ||
                                 candidate.indexOf("/media/") >= 0)) {
                              window.PlumNative.playStream(
                                new URL(candidate, window.location.href).href,
                                document.title || "PLUM TV",
                                Number(this.currentTime || 0)
                              );
                              return Promise.resolve();
                            }
                          }
                          return originalPlay.apply(this, arguments);
                        };
                        return true;
                      }
                      if (!installNativePlayback()) {
                        var attempts = 0;
                        var retry = window.setInterval(function() {
                          attempts += 1;
                          if (installNativePlayback() || attempts >= 50) window.clearInterval(retry);
                        }, 100);
                      }
                    })();
                    """.trimIndent(),
                    null
                )
                loading.progress = 100
                loading.visibility = View.GONE
            }

            override fun onReceivedError(
                view: WebView,
                request: WebResourceRequest,
                error: WebResourceError
            ) {
                if (request.isForMainFrame) {
                    loading.visibility = View.GONE
                    Toast.makeText(this@MainActivity, "PLUM TV could not load. Check your internet and try again.", Toast.LENGTH_LONG).show()
                }
            }

            override fun onRenderProcessGone(view: WebView, detail: android.webkit.RenderProcessGoneDetail): Boolean {
                view.destroy()
                webView = WebView(this@MainActivity)
                configureWebView()
                root.addView(webView, 0, FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                ))
                webView.loadUrl(WEBSITE_URL)
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                loading.progress = newProgress
                loading.visibility = if (newProgress >= 100) View.GONE else View.VISIBLE
            }

            override fun onShowFileChooser(
                webView: WebView,
                callback: android.webkit.ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback

                val acceptedTypes = chooserMimeTypes(params.acceptTypes)
                val includesFileExtensions = params.acceptTypes.any { type ->
                    type.split(",").any { it.trim().startsWith(".") }
                }
                val pickerType = if (includesFileExtensions) "*/*" else chooserMimeType(params.acceptTypes)
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = pickerType
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                    if (!includesFileExtensions) putExtra(Intent.EXTRA_MIME_TYPES, acceptedTypes)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                }
                return try {
                    startActivityForResult(Intent.createChooser(intent, "Choose videos from Gallery or Files"), FILE_CHOOSER_REQUEST)
                    true
                } catch (error: Exception) {
                    fileCallback = null
                    callback.onReceiveValue(null)
                    android.util.Log.e("PLUM TV", "Could not open Android document picker", error)
                    Toast.makeText(this@MainActivity, "PLUM could not open your files. Please try Gallery or Files again.", Toast.LENGTH_LONG).show()
                    false
                }
            }

            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                if (fullscreenView != null) {
                    callback.onCustomViewHidden()
                    return
                }
                fullscreenView = view
                fullscreenCallback = callback
                webView.visibility = View.GONE
                loading.visibility = View.GONE
                root.addView(view, FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                ))
                window.decorView.systemUiVisibility = (
                    View.SYSTEM_UI_FLAG_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                    View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                    View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                    View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
            }

            override fun onHideCustomView() {
                exitFullscreen()
            }
        }

        webView.setDownloadListener(DownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            try {
                enqueueNativeDownload(url, contentDisposition.orEmpty(), mimeType.orEmpty(), null, null, userAgent)
            } catch (error: Exception) {
                Toast.makeText(this, "Download could not start: ${error.message}", Toast.LENGTH_LONG).show()
            }
        })

        // Make the APK feel like a dedicated streaming app: prevent WebView's
        // long-press text selection and the browser-style copy/paste action menu.
        webView.isLongClickable = false
        webView.setOnLongClickListener { true }

        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.requestFocus(View.FOCUS_DOWN)
    }

    private fun enqueueNativeDownload(
        rawUrl: String,
        contentDisposition: String,
        mimeType: String,
        title: String?,
        subtitle: String?,
        userAgent: String? = null
    ): Long {
        val uri = Uri.parse(rawUrl)
        require(uri.scheme == "https" || uri.scheme == "http") { "Invalid download link." }
        val fallbackName = uri.lastPathSegment?.substringAfterLast('/')?.takeIf { it.isNotBlank() } ?: "video.mp4"
        val dispositionName = Regex("""filename\*?=(?:UTF-8''|")?([^";]+)""", RegexOption.IGNORE_CASE)
            .find(contentDisposition)?.groupValues?.getOrNull(1)
        val rawName = (dispositionName ?: fallbackName).substringAfterLast('/').substringAfterLast('\\')
        val fileName = rawName.replace(Regex("[^A-Za-z0-9._-]"), "_").take(100).ifBlank { "plum_video.mp4" }
        val request = DownloadManager.Request(uri)
            .setTitle(title?.takeIf { it.isNotBlank() } ?: fileName)
            .setDescription(subtitle?.takeIf { it.isNotBlank() } ?: "PLUM TV offline download")
            .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            .setAllowedOverMetered(true)
            .setAllowedOverRoaming(false)
            .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_MOVIES, fileName)
        if (mimeType.isNotBlank()) request.setMimeType(mimeType)
        val cookies = CookieManager.getInstance().getCookie(rawUrl)
        if (!cookies.isNullOrBlank()) request.addRequestHeader("Cookie", cookies)
        (userAgent ?: WebSettings.getDefaultUserAgent(this))?.let { request.addRequestHeader("User-Agent", it) }
        val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
        val id = manager.enqueue(request)
        val metadata = JSONObject()
            .put("title", title?.takeIf { it.isNotBlank() } ?: fileName)
            .put("subtitle", subtitle.orEmpty())
            .put("fileName", fileName)
            .put("url", rawUrl)
        getSharedPreferences("plum_downloads", MODE_PRIVATE).edit().putString(id.toString(), metadata.toString()).apply()
        runOnUiThread {
            Toast.makeText(this, "PLUM TV download started", Toast.LENGTH_SHORT).show()
        }
        return id
    }

    private inner class NativeDownloadsBridge {
        @JavascriptInterface
        fun saveLocalVideos() {
            runOnUiThread {
                val pageHost = Uri.parse(webView.url ?: "").host?.lowercase()
                if (pageHost !in WEBSITE_HOSTS) {
                    notifyLocalSaveResult(JSONArray(), "Open PLUM TV before saving local videos.")
                    return@runOnUiThread
                }
                val folder = getSharedPreferences("plum_local_media", MODE_PRIVATE).getString("folder_uri", null)
                if (folder == null) {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
                    }
                    startActivityForResult(intent, LOCAL_FOLDER_REQUEST)
                } else openLocalVideoPicker()
            }
        }
    }

    private fun openLocalVideoPicker() {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "video/*"
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
        }
        startActivityForResult(Intent.createChooser(intent, "Choose videos to save on this device"), LOCAL_FILES_REQUEST)
    }

    private fun notifyLocalSaveResult(items: JSONArray, error: String? = null) {
        val payload = JSONObject().put("items", items).put("error", error ?: "")
        runOnUiThread {
            if (::webView.isInitialized) webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('plum-local-media-saved',{detail:" + JSONObject.quote(payload.toString()) + "}));", null
            )
        }
    }

    private fun copySelectedVideosToDevice(uris: List<Uri>) {
        val folder = getSharedPreferences("plum_local_media", MODE_PRIVATE).getString("folder_uri", null)?.let(Uri::parse)
        if (folder == null) { notifyLocalSaveResult(JSONArray(), "Choose a storage folder first."); return }
        val resolver = contentResolver
        val folderDocument = DocumentsContract.buildDocumentUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder))
        val saved = JSONArray()
        var failures = 0
        uris.forEach { source ->
            try {
                val displayName = resolver.query(source, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) cursor.getString(0) else null
                } ?: "plum-video-${System.currentTimeMillis()}.mp4"
                val safeName = displayName.replace('/', '_').replace('\\', '_').replace(':', '_').take(180)
                val mime = resolver.getType(source) ?: "video/mp4"
                val target = DocumentsContract.createDocument(resolver, folderDocument, mime, safeName)
                    ?: throw IllegalStateException("Storage provider could not create $safeName")
                resolver.openInputStream(source).use { input ->
                    resolver.openOutputStream(target, "w").use { output ->
                        if (input == null || output == null) throw IllegalStateException("Could not open the selected file.")
                        input.copyTo(output, 1024 * 1024)
                    }
                }
                saved.put(JSONObject().put("name", safeName).put("uri", target.toString()))
            } catch (error: Exception) {
                failures++
                android.util.Log.e("PLUM TV", "Could not save selected video locally", error)
            }
        }
        notifyLocalSaveResult(saved, if (failures > 0) "$failures file(s) could not be saved." else null)
    }

    private inner class NativeDownloadsBridge {
        @JavascriptInterface
        fun downloadVideo(url: String, title: String, subtitle: String): String {
            return try {
                enqueueNativeDownload(url, "", "video/mp4", title, subtitle).toString()
            } catch (error: Exception) {
                android.util.Log.e("PLUM TV", "Download failed to start", error)
                ""
            }
        }

        @JavascriptInterface
        fun playStream(url: String, title: String, startAtSeconds: Double) {
            runOnUiThread {
                try {
                    val uri = Uri.parse(url)
                    require(uri.scheme == "https" || uri.scheme == "http") { "Invalid stream URL." }
                    startActivity(Intent(this@MainActivity, PlumPlayerActivity::class.java)
                        .putExtra("stream_url", uri.toString())
                        .putExtra("title", title)
                        .putExtra("start_at_seconds", startAtSeconds))
                } catch (error: Exception) {
                    Toast.makeText(this@MainActivity, "Could not open native player: ${error.message}", Toast.LENGTH_LONG).show()
                }
            }
        }

        @JavascriptInterface
        fun getDownloads(): String {
            val result = JSONArray()
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            val prefs = getSharedPreferences("plum_downloads", MODE_PRIVATE)
            prefs.all.forEach { (key, value) ->
                val id = key.toLongOrNull() ?: return@forEach
                val metadata = try { JSONObject(value as? String ?: return@forEach) } catch (_: Exception) { return@forEach }
                val query = DownloadManager.Query().setFilterById(id)
                val cursor = manager.query(query)
                cursor.use {
                    if (!it.moveToFirst()) return@use
                    val status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                    val total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                    val downloaded = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                    result.put(JSONObject()
                        .put("id", id)
                        .put("title", metadata.optString("title"))
                        .put("subtitle", metadata.optString("subtitle"))
                        .put("status", status)
                        .put("totalBytes", total)
                        .put("downloadedBytes", downloaded)
                        .put("uri", if (status == DownloadManager.STATUS_SUCCESSFUL) manager.getUriForDownloadedFile(id)?.toString().orEmpty() else ""))
                }
            }
            return result.toString()
        }

        @JavascriptInterface
        fun playDownload(id: Long) {
            runOnUiThread {
                val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                val uri = manager.getUriForDownloadedFile(id)
                if (uri == null) {
                    Toast.makeText(this@MainActivity, "This download is not ready yet.", Toast.LENGTH_SHORT).show()
                    return@runOnUiThread
                }
                val metadata = getSharedPreferences("plum_downloads", MODE_PRIVATE).getString(id.toString(), null)
                val title = try { JSONObject(metadata ?: "{}").optString("title", "PLUM TV") } catch (_: Exception) { "PLUM TV" }
                startActivity(Intent(this@MainActivity, PlumPlayerActivity::class.java)
                    .putExtra("stream_url", uri.toString())
                    .putExtra("title", title))
            }
        }

        @JavascriptInterface
        fun removeDownload(id: Long) {
            val manager = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
            manager.remove(id)
            getSharedPreferences("plum_downloads", MODE_PRIVATE).edit().remove(id.toString()).apply()
        }
    }

    private fun handleNavigation(uri: Uri): Boolean {
        val scheme = uri.scheme?.lowercase().orEmpty()
        if (scheme == "http" || scheme == "https") {
            val host = uri.host?.lowercase().orEmpty()
            if (host in WEBSITE_HOSTS) return false
        }
        return try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            true
        } catch (_: ActivityNotFoundException) {
            true
        }
    }

    private fun chooserMimeType(acceptTypes: Array<String>): String {
        val types = chooserMimeTypes(acceptTypes)
        return if (types.size == 1) types[0] else "*/*"
    }

    private fun chooserMimeTypes(acceptTypes: Array<String>): Array<String> {
        val types = acceptTypes.flatMap { it.split(",") }
            .map { it.trim().lowercase() }
            .filter { it.contains("/") && !it.contains(";") }
            .distinct()
        return types.toTypedArray().ifEmpty { arrayOf("image/*", "video/*", "application/*") }
    }

    @Deprecated("Deprecated in Android API")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == LOCAL_FOLDER_REQUEST) {
            if (resultCode == Activity.RESULT_OK && data?.data != null) {
                val folder = data.data!!
                val flags = data.flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                try {
                    contentResolver.takePersistableUriPermission(folder, flags)
                    getSharedPreferences("plum_local_media", MODE_PRIVATE).edit().putString("folder_uri", folder.toString()).apply()
                    openLocalVideoPicker()
                } catch (error: Exception) { notifyLocalSaveResult(JSONArray(), "Could not access that storage folder: ${error.message}") }
            } else notifyLocalSaveResult(JSONArray(), "Storage folder selection was cancelled.")
            return
        }
        if (requestCode == LOCAL_FILES_REQUEST) {
            if (resultCode == Activity.RESULT_OK && data != null) {
                val selected = data.clipData?.let { clip -> (0 until clip.itemCount).map { clip.getItemAt(it).uri } } ?: listOfNotNull(data.data)
                Thread { copySelectedVideosToDevice(selected) }.start()
            } else notifyLocalSaveResult(JSONArray(), "Video selection was cancelled.")
            return
        }
        if (requestCode != FILE_CHOOSER_REQUEST) return

        val result = if (resultCode == Activity.RESULT_OK) {
            val clip = data?.clipData
            when {
                clip != null -> Array(clip.itemCount) { index -> clip.getItemAt(index).uri }
                data?.data != null -> arrayOf(data.data!!)
                else -> null
            }
        } else null

        try {
            fileCallback?.onReceiveValue(result)
        } catch (error: Exception) {
            android.util.Log.e("PLUM TV", "Could not return selected files to the upload form", error)
            Toast.makeText(this, "The selected file could not be attached. Please choose it again.", Toast.LENGTH_LONG).show()
        } finally {
            fileCallback = null
        }
    }

    private fun exitFullscreen() {
        fullscreenView?.let { root.removeView(it) }
        fullscreenView = null
        fullscreenCallback?.onCustomViewHidden()
        fullscreenCallback = null
        webView.visibility = View.VISIBLE
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_VISIBLE
    }

    override fun onBackPressed() {
        if (fullscreenView != null) {
            exitFullscreen()
        } else if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            super.onBackPressed()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        if (::webView.isInitialized) webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    override fun onDestroy() {
        if (activeActivity === this) activeActivity = null
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.webChromeClient = null
            webView.webViewClient = WebViewClient()
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()
}