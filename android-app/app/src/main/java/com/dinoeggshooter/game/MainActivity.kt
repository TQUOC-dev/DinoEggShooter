package com.dinoeggshooter.game

import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

class MainActivity : Activity() {
    lateinit var webView: WebView
    lateinit var ota: OtaManager
    private var bootConfirmed = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        window.setBackgroundDrawable(android.graphics.drawable.ColorDrawable(BG))
        ota = OtaManager(this)
        ota.prepareOnStartup()

        webView = WebView(this)
        webView.setBackgroundColor(BG)
        setContentView(webView)
        enterImmersive()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            cacheMode = WebSettings.LOAD_NO_CACHE
            setSupportZoom(false)
        }
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.isVerticalScrollBarEnabled = false
        webView.addJavascriptInterface(NativeBridge(this, ota), "DinoNative")
        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val u = request.url
                if (u.host == OtaManager.HOST) return ota.open(u.path ?: "/")
                return null
            }
        }
        loadGame()
    }

    fun loadGame() {
        bootConfirmed = false
        webView.loadUrl("https://${OtaManager.HOST}/index.html")
        // Watchdog: nếu đang chạy bản OTA mà game không báo "khởi động OK" trong 6s -> quay về bản gốc.
        if (ota.usingOta) {
            webView.postDelayed({
                if (!bootConfirmed && ota.usingOta) {
                    ota.rollback()
                    loadGame()
                }
            }, 6000)
        }
    }

    fun onBootConfirmed() {
        bootConfirmed = true
        ota.markBootSuccess()
    }

    fun emit(json: String) {
        webView.post { webView.evaluateJavascript("window.__dinoNativeEvent && window.__dinoNativeEvent($json)", null) }
    }

    private fun enterImmersive() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            or View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            or View.SYSTEM_UI_FLAG_LAYOUT_STABLE or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) enterImmersive()
    }

    override fun onPause() { super.onPause(); webView.onPause() }
    override fun onResume() { super.onResume(); webView.onResume() }

    @Deprecated("Dùng onBackPressed cổ điển (đã tắt predictive back trong manifest)")
    override fun onBackPressed() {
        webView.evaluateJavascript("(window.__onAndroidBack ? window.__onAndroidBack() : false)") { r ->
            if (r != "true") finish()
        }
    }

    override fun onDestroy() {
        webView.removeJavascriptInterface("DinoNative")
        webView.destroy()
        super.onDestroy()
    }

    companion object { const val BG = 0xFF0F172A.toInt() }
}
