package com.dinoeggshooter.game

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import kotlin.concurrent.thread

/** Cầu nối JS <-> Android: lưu tiến độ bền vững + điều khiển OTA. */
class NativeBridge(private val act: MainActivity, private val ota: OtaManager) {
    private val saveFile = File(act.filesDir, "player_save.json")
    private val bakFile = File(act.filesDir, "player_save.bak")
    private val tmpFile = File(act.filesDir, "player_save.tmp")
    private val lock = Any()

    private fun readValid(f: File): String? = try {
        if (f.exists()) f.readText(Charsets.UTF_8).takeIf { it.isNotBlank() }?.also { JSONObject(it) } else null
    } catch (e: Exception) { null }

    @JavascriptInterface
    fun loadSave(): String = synchronized(lock) { readValid(saveFile) ?: readValid(bakFile) ?: "" }

    @JavascriptInterface
    fun writeSave(json: String): Boolean = synchronized(lock) {
        try {
            JSONObject(json) // phải là JSON object hợp lệ
            tmpFile.writeText(json, Charsets.UTF_8)
            if (saveFile.exists() && readValid(saveFile) != null) saveFile.copyTo(bakFile, overwrite = true)
            if (!tmpFile.renameTo(saveFile)) { saveFile.delete(); tmpFile.renameTo(saveFile) }
            true
        } catch (e: Exception) { false }
    }

    @JavascriptInterface
    fun getVersionInfo(): String {
        val pi = act.packageManager.getPackageInfo(act.packageName, 0)
        @Suppress("DEPRECATION")
        val code = if (android.os.Build.VERSION.SDK_INT >= 28) pi.longVersionCode else pi.versionCode.toLong()
        return JSONObject()
            .put("apkVersionCode", code).put("apkVersionName", pi.versionName)
            .put("bundledOta", ota.bundledOta()).put("activeOta", ota.activeOta())
            .put("native", true).toString()
    }

    @JavascriptInterface
    fun markBootSuccess() { act.runOnUiThread { act.onBootConfirmed() } }

    @JavascriptInterface
    fun discoverLanServer() {
        thread(name = "dino-discover") {
            val url = ota.discover()
            act.emit(JSONObject().put("type", "discover").put("ok", url != null).put("url", url ?: "").toString())
        }
    }

    @JavascriptInterface
    fun checkUpdate(serverUrl: String) {
        thread(name = "dino-check") {
            try {
                val base = OtaManager.normalizeBase(serverUrl)
                val manifest = ota.fetchManifest(base)
                act.emit(JSONObject().put("type", "check").put("ok", true).put("base", base).put("manifest", manifest).toString())
            } catch (e: Exception) {
                act.emit(JSONObject().put("type", "check").put("ok", false).put("error", e.message ?: e.javaClass.simpleName).toString())
            }
        }
    }

    @JavascriptInterface
    fun applyOtaUpdate(manifestJson: String, base: String) {
        thread(name = "dino-apply") {
            try {
                val m = JSONObject(manifestJson)
                ota.downloadAndApply(m, base) { pct, stage ->
                    act.emit(JSONObject().put("type", "progress").put("pct", pct).put("stage", stage).toString())
                }
                act.emit(JSONObject().put("type", "applied").put("ota", m.getInt("otaVersion")).toString())
                act.runOnUiThread { act.loadGame() }
            } catch (e: Exception) {
                act.emit(JSONObject().put("type", "error").put("error", e.message ?: e.javaClass.simpleName).toString())
            }
        }
    }

    @JavascriptInterface
    fun resetOtaToBuiltin() { ota.rollback(); act.runOnUiThread { act.loadGame() } }

    @JavascriptInterface
    fun downloadAndInstallApk(apkUrl: String) {
        thread(name = "dino-apk") {
            try {
                val dir = File(act.cacheDir, "updates").apply { mkdirs() }
                val out = File(dir, "update.apk")
                ota.download(apkUrl, out) { pct -> act.emit(JSONObject().put("type", "progress").put("pct", pct).put("stage", "Đang tải APK…").toString()) }
                act.runOnUiThread {
                    if (android.os.Build.VERSION.SDK_INT >= 26 && !act.packageManager.canRequestPackageInstalls()) {
                        act.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${act.packageName}")))
                        act.emit(JSONObject().put("type", "error").put("error", "Hãy cho phép cài ứng dụng từ nguồn này rồi thử lại.").toString())
                    } else {
                        val uri = FileProvider.getUriForFile(act, "${act.packageName}.fileprovider", out)
                        act.startActivity(Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                        })
                    }
                }
            } catch (e: Exception) {
                act.emit(JSONObject().put("type", "error").put("error", e.message ?: e.javaClass.simpleName).toString())
            }
        }
    }
}
