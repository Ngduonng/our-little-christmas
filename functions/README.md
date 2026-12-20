# Hướng dẫn triển khai Email nhắc lịch tự động (Firebase Cloud Functions + Resend)

Tính năng này tự động chạy mỗi ngày lúc **08:00 (GMT+7 / Asia/Ho_Chi_Minh)** để kiểm tra các **Shared Dreams** có trạng thái `Planned` và gửi email tới cả **Him** và **Her** khi gần đến `targetDate` (theo lịch ngày cả hai chọn trong **Settings**).

## 1. Điều kiện cần có
- Dự án Firebase (`our-little-christmas-f4dbf`) đã bật gói **Blaze (Pay-as-you-go)** — có hạn mức miễn phí hàng tháng rất lớn (2 triệu lượt gọi Cloud Functions / tháng).
- Một tài khoản **Resend** miễn phí (tối đa 3.000 email/tháng) để lấy `RESEND_API_KEY`.
  - Lưu ý với gói thử nghiệm mặc định (`onboarding@resend.dev`): Resend chỉ cho gửi tới email chủ tài khoản Resend. Để gửi cho **cả hai email bất kỳ**, hãy xác thực tên miền riêng trong Resend và cấu hình `RESEND_FROM_EMAIL` (ví dụ `Wishbook <reminder@yourdomain.com>`).

## 2. Cài đặt & Deploy bằng terminal

```bash
# 1. Cài Firebase CLI (nếu chưa có)
npm install -g firebase-tools
firebase login

# 2. Cài dependencies cho Cloud Functions
cd functions
npm install
npm run build
cd ..

# 3. Chọn dự án Firebase
firebase use our-little-christmas-f4dbf

# 4. Lưu API Key bảo mật trong Firebase Secret Manager (không lưu vào code)
firebase functions:secrets:set RESEND_API_KEY

# 5. (Tùy chọn) Tạo file functions/.env nếu muốn đổi email gửi đi & link mở app
# RESEND_FROM_EMAIL="Our Wishbook <reminder@yourdomain.com>"
# APP_URL="https://your-app-domain.com"

# 6. Deploy firestore.rules + Cloud Functions
firebase deploy --only firestore:rules,functions
```

## 3. Kiểm tra hoạt động
- Cả **Him** và **Her** vào **Settings → Planned Dream Email Reminders**, nhập email nhận nhắc, bật **Enable email reminders for me**, chọn các mốc ngày (ví dụ 7 / 3 / 1 ngày trước) và nhấn **Save Reminder Settings**.
- Mỗi mốc ngày của mỗi cặp `(dreamId, targetDate, daysBefore)` chỉ gửi tối đa **1 lần** nhờ collection chống trùng `dreamReminderLogs` (chỉ Cloud Functions đọc/ghi được).
- Nếu bạn đổi `targetDate` của dream sang ngày mới, lịch nhắc sẽ tự động gửi lại theo ngày mới.
