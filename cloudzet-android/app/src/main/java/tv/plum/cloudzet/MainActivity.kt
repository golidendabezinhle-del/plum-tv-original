package tv.plum.cloudzet

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.os.Environment
import android.graphics.Color
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * CloudZet dashboard shell with a native, encrypted SD-card data bridge.
 * The web console remains the UI; local records are stored in SQLCipher on
 * the removable card and synchronised only through the existing admin relay.
 */
class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var db: CloudzetDb
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var dbReady = false
    @Volatile private var dbError = "SD-card storage is not ready."

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK
        window.setFlags(
            android.view.WindowManager.LayoutParams.FLAG_SECURE,
            android.view.WindowManager.LayoutParams.FLAG_SECURE
        )
        initialiseSdDatabase()
        webView = WebView(this)
        webView.setBackgroundColor(Color.BLACK)
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: android.webkit.WebResourceRequest): Boolean {
                val uri = request.url
                return uri.scheme != "https" || uri.host != "plumtv-cloudzet.vercel.app"
            }
        }
        webView.webChromeClient = WebChromeClient()
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            loadsImagesAutomatically = true
            javaScriptCanOpenWindowsAutomatically = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(false)
            userAgentString = userAgentString + " PLUMCloudZetAndroid/2.1"
        }
        webView.addJavascriptInterface(NativeCloudZetBridge(), "CloudZetNative")
        val container = FrameLayout(this)
        container.addView(webView, FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT
        ))
        setContentView(container)
        if (savedInstanceState != null) webView.restoreState(savedInstanceState)
        else webView.loadUrl("https://plumtv-cloudzet.vercel.app/")
    }

    private fun initialiseSdDatabase() {
        try {
            val removable = getExternalFilesDirs(null).firstOrNull {
                it != null && Environment.isExternalStorageRemovable(it)
            } ?: throw IllegalStateException("Insert a writable removable SD card and reopen CloudZet.")
            val folder = File(removable, "PLUMTV-Cloudzet/database")
            if (!folder.exists() && !folder.mkdirs()) throw IllegalStateException("Could not create the CloudZet folder on the SD card.")
            if (!folder.canWrite()) throw IllegalStateException("The SD-card CloudZet folder is not writable.")
            // Dedicated filename prevents accidental opening or migration of an older app's database.
            val nativePath = File(folder, "cloudzet-native.sqlite").absolutePath
            db = CloudzetDb(this, nativePath)
            dbReady = true
            CloudzetSyncScheduler.schedule(this)
        } catch (e: Exception) {
            dbError = e.message ?: "Could not initialise encrypted SD-card storage."
            dbReady = false
        }
    }

    inner class NativeCloudZetBridge {
        @JavascriptInterface fun status(): String = JSONObject()
            .put("ready", dbReady)
            .put("connected", dbReady && db.syncCredentials() != null)
            .put("error", if (dbReady) "" else dbError)
            .put("storage", if (dbReady) db.pathLabel() else "")
            .put("counts", if (dbReady) JSONArray(db.counts().toList()) else JSONArray())
            .toString()

        @JavascriptInterface fun records(): String {
            ensureDb()
            val out = JSONArray()
            db.records().forEach { row ->
                out.put(JSONObject().put("collection", row.first)
                    .put("payload", JSONObject().put("title", row.second).put("details", row.third)))
            }
            return out.toString()
        }

        @JavascriptInterface fun saveRecord(kind: String, title: String, details: String): String {
            ensureDb()
            if (kind !in listOf("content", "accounts", "subscriptions", "payment-references")) {
                throw IllegalArgumentException("Unsupported CloudZet record category.")
            }
            if (title.isBlank() || title.length > 120 || details.length > 5000) {
                throw IllegalArgumentException("Check the record title and details.")
            }
            db.insert(kind, title.trim(), details)
            return JSONObject().put("ok", true).put("counts", JSONArray(db.counts().toList())).toString()
        }

        @JavascriptInterface fun connect(email: String, password: String): String {
            ensureDb()
            if (email.isBlank() || password.isBlank()) throw IllegalArgumentException("Enter your PLUM TV administrator login.")
            CloudzetSync.connect(db, email.trim(), password)
            return JSONObject().put("ok", true).toString()
        }

        @JavascriptInterface fun syncNow(): String {
            ensureDb()
            return JSONObject().put("ok", true).put("message", CloudzetSync.sync(db))
                .put("counts", JSONArray(db.counts().toList())).toString()
        }

        private fun ensureDb() {
            if (!dbReady) throw IllegalStateException(dbError)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        webView.saveState(outState)
        super.onSaveInstanceState(outState)
    }

    @Deprecated("Retained for Android 12 back navigation")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.stopLoading()
            webView.removeJavascriptInterface("CloudZetNative")
            webView.destroy()
        }
        if (dbReady && ::db.isInitialized) db.close()
        worker.shutdown()
        super.onDestroy()
    }
}
