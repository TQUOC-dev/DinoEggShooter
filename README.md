# Bắn Trứng Khủng Long (Dino Egg Shooter)

Hệ thống game **Bắn Trứng Khủng Long** 2D (60 FPS) chạy trên **Android (`.apk`)** và đi kèm phần mềm **Dino Egg Studio** trên Windows để chơi thử, thiết kế màn chơi, phát hành cập nhật **OTA không cần gỡ app** và build APK mới tự động tăng `versionCode`.

---

## 1. Khởi chạy Phần mềm Quản lý & Chơi trên Windows
- Nhấp đúp vào **`Start-DinoStudio.cmd`** tại `D:\DinoEggShooter\Start-DinoStudio.cmd`.
- Giao diện gồm 4 mục:
  1. **Chơi & Giả lập:** Chơi trực tiếp 60 FPS bằng chuột (kéo ngắm, thả bắn, chuột phải hoặc `Space` để đổi trứng), kèm nút test `+1.000 Xu`, mở khóa toàn bộ màn chơi, tải lại nóng.
  2. **Thiết kế màn & Shop:** Vẽ màn chơi lưới tổ ong bằng chuột, cảnh báo tự động trứng lơ lửng không bám trần, chỉnh giá 4 Bổ trợ & thông số 5 Đại bác.
  3. **Phát hành OTA:** Đóng gói `game-core` thành file `.zip` (~200 KB) kèm `SHA-256`, phát ngay qua Wi-Fi LAN hoặc tạo manifest chuẩn cho GitHub, kèm mã QR tải cho điện thoại.
  4. **Build APK:** Tự tăng `versionCode`, đồng bộ dữ liệu, build & ký APK release bằng Keystore cố định, hoặc bấm cài thẳng qua cáp/giả lập (`adb install -r`).

---

## 2. Cài đặt App lên Điện thoại Android
File cài đặt nằm tại `D:\DinoEggShooter\releases\apk\DinoEggShooter-latest.apk`.
- **Cách 1 (Qua Wi-Fi cùng mạng):** Mở `Start-DinoStudio.cmd` → tab **Phát hành OTA** → dùng camera điện thoại quét mã QR → bấm tải & cài `.apk`.
- **Cách 2 (Qua cáp USB / Giả lập LDPlayer):** Mở tab **Build APK** → bấm **Kiểm tra thiết bị** → bấm **Cài qua ADB (`adb install -r`)**.

---

## 3. Cập nhật Game KHÔNG mất Xu & Màn chơi
### Cách A: Cập nhật nóng OTA (Khuyên dùng)
1. Trên máy tính mở `Dino Egg Studio` → tab **Phát hành OTA** → bấm **Đóng gói & Phát OTA ngay**.
2. Nếu Windows Firewall hỏi/chặn kết nối từ điện thoại, chạy chuột phải hoặc mở `scripts\allow-lan-firewall.ps1` một lần với quyền Admin.
3. Trên điện thoại mở game → **Cập Nhật OTA** → bấm **Dò máy tính qua Wi-Fi** → bấm **Kiểm tra & Cập nhật ngay**.
   - Ngoài ra có thể đẩy thư mục `releases\` lên GitHub và nhập link dạng `https://raw.githubusercontent.com/<user>/<repo>/<branch>/releases` vào game để cập nhật từ xa qua Internet.
4. Toàn bộ dữ liệu Xu, Màn chơi, Bổ trợ & Đại bác được lưu riêng tại `filesDir/player_save.json` (có bản sao `.bak`), hoàn toàn tách biệt khỏi thư mục OTA.

### Cách B: Cài đè file `.apk` mới
- Khi nâng cấp phần Native Android, bấm **Build bản APK Release mới** (tích **Tự tăng versionCode**).
- File `.apk` mới có cùng `applicationId = com.dinoeggshooter.game` và cùng chữ ký `keystore\dino-release-key.jks`, cài đè trực tiếp không cần gỡ bản cũ và giữ nguyên 100% tiến độ.

---

## 4. Sao lưu Keystore (Bắt buộc giữ an toàn)
Xem chi tiết tại [`keystore/BACKUP_GUIDE.md`](keystore/BACKUP_GUIDE.md). Hãy sao lưu `keystore\dino-release-key.jks` và `keystore\keystore.properties` sang ít nhất 2 nơi an toàn ngoài ổ D.
