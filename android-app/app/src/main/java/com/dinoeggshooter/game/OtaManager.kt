package com.dinoeggshooter.game

import android.content.Context
import android.webkit.WebResourceResponse
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import java.util.zip.ZipInputStream

/**
 * Động cơ cập nhật nóng (OTA): phục vụ game từ filesDir/ota_current nếu có bản mới hơn bản đóng gói trong APK.
 * Dữ liệu người chơi (player_save.json) nằm ngoài các thư mục này nên không bao giờ bị đụng tới.
 */
class OtaManager(private val ctx: Context) {
    private val root: File = ctx.filesDir
    private val current = File(root, "ota_current")
    private val staging = File(root, "ota_staging")
    private val metaFile = File(root, "ota_meta.json")

    @Volatile var usingOta = false
        private set

    // ---------- trạng thái ----------
    private fun readMeta(): JSONObject = try { JSONObject(metaFile.readText()) } catch (e: Exception) { JSONObject() }
    private fun writeMeta(m: JSONObject) { metaFile.writeText(m.toString()) }

    fun bundledOta(): Int = try {
        ctx.assets.open("game/data/version.json").use { JSONObject(it.readBytes().toString(Charsets.UTF_8)).getInt("otaVersion") }
    } catch (e: Exception) { 0 }

    fun activeOta(): Int = if (usingOta) readMeta().optInt("activeOta", bundledOta()) else bundledOta()

    /** Gọi khi app khởi động. */
    fun prepareOnStartup() {
        val meta = readMeta()
        val active = meta.optInt("activeOta", 0)
        if (current.exists()) {
            val stale = active <= bundledOta()          // APK mới đã chứa nội dung mới hơn/bằng -> bỏ OTA cũ
            val crashed = meta.optBoolean("pendingBoot", false) // lần chạy trước không xác nhận khởi động OK
            if (stale || crashed || !File(current, "index.html").exists()) {
                clearOta()
            } else {
                meta.put("pendingBoot", true); writeMeta(meta)
                usingOta = true
            }
        } else usingOta = false
    }

    fun markBootSuccess() {
        if (!usingOta) return
        val m = readMeta(); m.put("pendingBoot", false); writeMeta(m)
    }

    fun rollback() { clearOta() }

    private fun clearOta() {
        current.deleteRecursively(); staging.deleteRecursively(); metaFile.delete(); usingOta = false
    }

    // ---------- phục vụ file cho WebView ----------
    fun open(rawPath: String): WebResourceResponse? {
        var p = rawPath.trimStart('/')
        if (p.isEmpty()) p = "index.html"
        if (p.contains("..")) return null
        val mime = mimeOf(p)
        val enc = if (mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg")) "UTF-8" else null
        val headers = mapOf("Cache-Control" to "no-store")
        try {
            if (usingOta) {
                val f = File(current, p)
                if (f.isFile && f.canonicalPath.startsWith(current.canonicalPath + File.separator)) {
                    return WebResourceResponse(mime, enc, 200, "OK", headers, FileInputStream(f))
                }
            }
            return WebResourceResponse(mime, enc, 200, "OK", headers, ctx.assets.open("game/$p"))
        } catch (e: Exception) {
            return WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", headers, ByteArrayInputStream(ByteArray(0)))
        }
    }

    private fun mimeOf(p: String): String = when (p.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html"
        "css" -> "text/css"
        "js", "mjs" -> "application/javascript"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "wav" -> "audio/wav"
        "mp3" -> "audio/mpeg"
        "ogg" -> "audio/ogg"
        else -> "application/octet-stream"
    }

    // ---------- mạng ----------
    /** Dò máy tính chạy Dino Egg Studio trong mạng LAN bằng UDP broadcast. */
    fun discover(): String? {
        try {
            DatagramSocket().use { s ->
                s.broadcast = true; s.soTimeout = 600
                val data = "DINO_DISCOVER".toByteArray()
                val targets = linkedSetOf("255.255.255.255")
                for (ni in NetworkInterface.getNetworkInterfaces()) {
                    if (!ni.isUp || ni.isLoopback) continue
                    for (ia in ni.interfaceAddresses) ia.broadcast?.hostAddress?.let { targets.add(it) }
                }
                val deadline = System.currentTimeMillis() + 3000
                var tries = 0
                while (System.currentTimeMillis() < deadline) {
                    if (tries++ % 3 == 0) {
                        for (t in targets) try { s.send(DatagramPacket(data, data.size, InetAddress.getByName(t), 8766)) } catch (_: Exception) {}
                    }
                    try {
                        val buf = ByteArray(256); val pkt = DatagramPacket(buf, buf.size)
                        s.receive(pkt)
                        val txt = String(pkt.data, 0, pkt.length)
                        val parts = txt.split("|")
                        if (parts.size >= 2 && parts[0] == "DINO_OTA_SERVER") return "http://${pkt.address.hostAddress}:${parts[1]}"
                    } catch (_: SocketTimeoutException) {}
                }
            }
        } catch (_: Exception) {}
        return null
    }

    fun fetchManifest(base: String): JSONObject {
        val c = open(URL("$base/manifest.json"))
        try {
            if (c.responseCode != 200) throw IllegalStateException("Máy chủ trả về mã ${c.responseCode}")
            return JSONObject(c.inputStream.readBytes().toString(Charsets.UTF_8))
        } finally { c.disconnect() }
    }

    private fun open(url: URL): HttpURLConnection {
        val c = url.openConnection() as HttpURLConnection
        c.connectTimeout = 5000; c.readTimeout = 15000
        c.instanceFollowRedirects = true
        c.setRequestProperty("Cache-Control", "no-cache")
        return c
    }

    fun download(url: String, out: File, onPct: (Int) -> Unit): String {
        val md = MessageDigest.getInstance("SHA-256")
        val c = open(URL(url))
        try {
            if (c.responseCode != 200) throw IllegalStateException("Tải thất bại (mã ${c.responseCode})")
            val total = c.contentLengthLong
            var done = 0L
            c.inputStream.use { ins ->
                out.outputStream().use { os ->
                    val buf = ByteArray(32 * 1024)
                    while (true) {
                        val n = ins.read(buf); if (n < 0) break
                        os.write(buf, 0, n); md.update(buf, 0, n); done += n
                        if (total > 0) onPct((done * 100 / total).toInt())
                    }
                }
            }
        } finally { c.disconnect() }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    /** Tải gói OTA, kiểm tra SHA-256, giải nén an toàn rồi hoán đổi nguyên tử. */
    fun downloadAndApply(m: JSONObject, base: String, onProgress: (Int, String) -> Unit) {
        val rel = m.getString("otaZip")
        val url = if (rel.startsWith("http")) rel else "$base/${rel.trimStart('/')}"
        val zip = File(ctx.cacheDir, "ota.zip")
        onProgress(0, "Đang tải bản cập nhật…")
        val sha = download(url, zip) { onProgress(it * 8 / 10, "Đang tải bản cập nhật…") }
        val expect = m.optString("otaSha256", "").lowercase()
        if (expect.isNotEmpty() && sha != expect) { zip.delete(); throw IllegalStateException("Sai mã SHA-256, gói cập nhật bị hỏng.") }
        onProgress(85, "Đang kiểm tra & giải nén…")
        staging.deleteRecursively(); staging.mkdirs()
        val canon = staging.canonicalPath + File.separator
        ZipInputStream(zip.inputStream().buffered()).use { zis ->
            while (true) {
                val e = zis.nextEntry ?: break
                val f = File(staging, e.name)
                if (!f.canonicalPath.startsWith(canon)) throw IllegalStateException("Gói cập nhật không an toàn (zip-slip).")
                if (e.isDirectory) f.mkdirs() else { f.parentFile?.mkdirs(); f.outputStream().use { zis.copyTo(it) } }
                zis.closeEntry()
            }
        }
        zip.delete()
        if (!File(staging, "index.html").exists()) throw IllegalStateException("Gói cập nhật thiếu index.html.")
        onProgress(95, "Đang áp dụng…")
        current.deleteRecursively()
        if (!staging.renameTo(current)) throw IllegalStateException("Không thể áp dụng bản cập nhật.")
        val meta = JSONObject().put("activeOta", m.getInt("otaVersion")).put("pendingBoot", false)
        writeMeta(meta)
        usingOta = true
        onProgress(100, "Hoàn tất")
    }

    companion object {
        const val HOST = "game.dinoegg.local"
        fun normalizeBase(raw: String): String {
            var s = raw.trim()
            s = s.replace(Regex("/(ota/)?manifest\\.json$", RegexOption.IGNORE_CASE), "").trimEnd('/')
            if (!s.startsWith("http://") && !s.startsWith("https://")) s = "http://$s"
            return s
        }
    }
}
