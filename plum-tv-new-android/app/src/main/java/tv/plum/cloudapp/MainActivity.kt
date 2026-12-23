package tv.plum.cloudapp

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.view.Gravity
import android.view.View
import androidx.activity.ComponentActivity

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private val site = "https://plum.cloud-plus.aclclouds.online/"
    private val apk = "https://plum.cloud-plus.aclclouds.online/downloads/plum-tv-new.apk"
    private val versionUrl = "https://plum.cloud-plus.aclclouds.online/downloads/plum-tv-new-version.json"

    inner class AppBridge {
        @JavascriptInterface fun getVersionCode(): Int = 1
        @JavascriptInterface fun openUpdate() {
            runOnUiThread { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(apk))) }
        }
        @JavascriptInterface fun getVersionUrl(): String = versionUrl
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = Color.BLACK
        window.navigationBarColor = Color.BLACK
        val root = FrameLayout(this)
        web = WebView(this)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.settings.allowFileAccess = false
        web.addJavascriptInterface(AppBridge(), "PlumApp")
        web.webChromeClient = WebChromeClient()
        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String) {
                view.evaluateJavascript("""
                    (function(){
                      if(document.getElementById('plum-app-update')) return;
                      var b=document.createElement('button');
                      b.id='plum-app-update';
                      b.textContent='CHECK FOR APP UPDATES';
                      b.style.cssText='position:fixed;z-index:2147483647;right:14px;bottom:18px;padding:12px 16px;border:1px solid white;border-radius:24px;background:#050505;color:white;font:600 11px Arial;letter-spacing:1px;box-shadow:0 3px 14px #0008';
                      b.onclick=function(){window.PlumApp.openUpdate();};
                      document.body.appendChild(b);
                      fetch(window.PlumApp.getVersionUrl(),{cache:'no-store'}).then(r=>r.json()).then(v=>{
                        if(Number(v.versionCode)>window.PlumApp.getVersionCode()){
                          b.textContent='UPDATE PLUM TV • '+v.versionName;
                          b.style.background='#fff';b.style.color='#000';
                        }
                      }).catch(()=>{});
                    })();
                """.trimIndent(), null)
            }
        }
        root.addView(web, FrameLayout.LayoutParams(-1, -1))
        setContentView(root)
        web.loadUrl(site)
    }

    override fun onBackPressed() {
        if (::web.isInitialized && web.canGoBack()) web.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }
}
