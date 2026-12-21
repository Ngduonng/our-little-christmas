# Agent gửi Email nhắc lịch tự động (Miễn phí 100% — Không cần gói Firebase Blaze)

Agent chạy tự động mỗi ngày lúc **08:00 sáng (giờ Việt Nam, GMT+7)** bằng **GitHub Actions**, đọc trực tiếp các **Shared Dreams** trạng thái `Planned` sắp diễn ra vào **ngày mai (trước chuyến đi đúng 1 ngày)** kèm **lịch trình từng ngày `activities`** từ Firestore và gửi email phong cách Giáng Sinh tới cả **Him** và **Her** qua **Gmail SMTP**.

---

## Bước 1: Bật nhận nhắc trong ứng dụng Wishbook
1. Cả **Him** và **Her** mở app → vào tab **Settings** → mục **Planned Dream Email Reminders**.
2. Tick **Enable email reminders for me**, nhập email nhận nhắc của từng người → bấm **Save Reminder Settings**.
3. Hệ thống sẽ tự động gửi thư nhắc **trước ngày khởi hành đúng 1 ngày** (lúc 08:00 sáng GMT+7) cho mọi mục `Planned` có ngày đích.
4. Nhớ publish file `firestore.rules` mới nhất lên Firebase Console nếu bạn chưa publish.

---

## Bước 2: Lấy `FIREBASE_SERVICE_ACCOUNT_JSON` (Miễn phí, không cần Blaze)
1. Mở [Firebase Console](https://console.firebase.google.com) → chọn project `our-little-christmas-f4dbf`.
2. Bấm biểu tượng bánh răng **Project Settings** → chọn tab **Service accounts**.
3. Nhấn **Generate new private key** → tải file `.json` về máy.
4. **Giữ bí mật tuyệt đối file này, KHÔNG commit lên GitHub.**

---

## Bước 3: Tạo `GMAIL_APP_PASSWORD` để gửi email miễn phí tới bất kỳ email nào
1. Vào [Google Account Security](https://myaccount.google.com/security) của tài khoản Gmail dùng để gửi thư (ví dụ `dn7898471@gmail.com`).
2. Đảm bảo đã bật **2-Step Verification (Xác minh 2 bước)**.
3. Truy cập [App Passwords](https://myaccount.google.com/apppasswords) → nhập tên ứng dụng (ví dụ `Wishbook Reminder`) → nhấn **Create**.
4. Copy chuỗi **16 ký tự** mật khẩu ứng dụng vừa tạo (ví dụ `abcd efgh ijkl mnop`).

---

## Bước 4: (Tùy chọn) Lấy `GEMINI_API_KEY` để Agent viết lời nhắn thông minh
- Nếu thêm `GEMINI_API_KEY` (tạo miễn phí tại [Google AI Studio](https://aistudio.google.com/apikey)), Agent sẽ đọc tiêu đề dream + danh sách hoạt động trong **Day-by-Day Itinerary** để tự viết một lời nhắc tiếng Việt ấm áp, gợi ý ngắn gọn những việc cần chuẩn bị trước ngày đi.
- Nếu **không** thêm `GEMINI_API_KEY`, Agent vẫn gửi email đẹp đầy đủ lịch trình bình thường.

---

## Bước 5: Thêm Secrets vào GitHub Repository
Mở repo trên GitHub (`Ngduonng/our-little-christmas`) → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**, thêm các secret sau:

| Tên Secret | Bắt buộc? | Giá trị |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Bắt buộc | Dán toàn bộ nội dung file `.json` ở Bước 2 (hoặc chuỗi base64 của file đó) |
| `GMAIL_USER` | Bắt buộc | Địa chỉ Gmail gửi đi (ví dụ `dn7898471@gmail.com`) |
| `GMAIL_APP_PASSWORD` | Bắt buộc | Mật khẩu ứng dụng 16 ký tự ở Bước 3 |
| `GEMINI_API_KEY` | Tùy chọn | API key từ Google AI Studio (viết lời nhắn cá nhân hóa) |
| `APP_URL` | Tùy chọn | Link web Wishbook của bạn để hiện nút mở nhanh trong email |

---

## Bước 6: Test gửi thử ngay trong 30 giây
1. Đẩy code mới lên GitHub (gồm `.github/workflows/dream-reminders.yml` và thư mục `scripts/reminder-agent/`).
2. Vào tab **Actions** trên GitHub → chọn workflow **Daily Planned Dream Reminder Agent**.
3. Nhấn **Run workflow**:
   - Nhập email của bạn vào ô `test_recipient_email` để kiểm tra gửi thư thử ngay lập tức.
   - Hoặc bật `dry_run = true` (để trống `test_recipient_email`) để xem log kiểm tra Firestore mà chưa gửi mail thật.
4. Từ sau đó, workflow tự động chạy mỗi ngày lúc **08:00 sáng GMT+7** và chống gửi trùng bằng collection `dreamReminderLogs`.
