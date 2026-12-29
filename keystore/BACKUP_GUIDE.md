# Hướng dẫn sao lưu Keystore (RẤT QUAN TRỌNG)

File `dino-release-key.jks` là **chữ ký số cố định** của app `com.dinoeggshooter.game`.
Android chỉ cho phép **cài đè (update) không mất dữ liệu** khi bản mới được ký bằng **đúng cùng 1 keystore**.
Nếu mất file này, bạn sẽ không thể cập nhật app đã cài – buộc phải gỡ app (mất xu, màn chơi, đại bác).

## Thông tin keystore

| Mục | Giá trị |
| --- | --- |
| File | `keystore/dino-release-key.jks` |
| Alias | `dino_egg_key` |
| Store / Key password | xem `keystore/keystore.properties` |
| Thuật toán | RSA 2048-bit, hiệu lực 10.000 ngày (đến 2054) |
| SHA-256 | `F6:73:DF:2B:72:D8:E9:33:D9:82:08:4D:4C:09:8F:E6:92:75:F8:35:66:23:8C:9C:6F:92:32:04:63:67:EC:D7` |
| applicationId | `com.dinoeggshooter.game` (không bao giờ đổi) |

## Cần sao lưu những gì

1. `keystore/dino-release-key.jks`
2. `keystore/keystore.properties` (chứa mật khẩu)

## Cách sao lưu khuyến nghị

- Chép 2 file trên sang **ít nhất 2 nơi khác ổ D:** (USB, Google Drive/OneDrive riêng tư, ổ cứng ngoài).
- **KHÔNG** đưa 2 file này lên GitHub công khai (đã loại khỏi `.antigravityignore` cho build, hãy thêm vào `.gitignore` nếu dùng Git).
- Kiểm tra bản sao bất kỳ lúc nào:

```powershell
& "D:\dev\jdk-21\bin\keytool.exe" -list -v -keystore "<đường dẫn bản sao>\dino-release-key.jks" -storepass "<mật khẩu>"
```

Dấu vân tay SHA-256 phải trùng với bảng trên.

## Khôi phục

Chép 2 file về lại `D:\DinoEggShooter\keystore\` rồi build lại APK bằng
`python scripts\build-apk.py --bump` (hoặc nút Build trong Dino Egg Studio).
