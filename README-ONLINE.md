# Chơi online

Cần Node 18+, không cần cài thư viện.

```
npm start        # mở http://localhost:3000
npm test
```

## Cách chơi
1. Một người nhập tên, bấm "Tạo phòng", gửi mã 5 ký tự cho bạn bè.
2. Bạn bè mở cùng địa chỉ web, nhập tên và mã, bấm "Vào phòng".
3. Chủ phòng bấm "Bắt đầu" (2-6 người).

## Chơi khác mạng (miễn phí, không cần tài khoản)

Máy của bạn làm server, Cloudflare cấp một đường link công khai tạm thời.

1. Cài `cloudflared` (một lần):
   - Windows: `winget install --id Cloudflare.cloudflared`
   - Mac: `brew install cloudflared`
2. Cửa sổ terminal 1, trong thư mục `co-ty-phu`: `npm start`
3. Cửa sổ terminal 2: `cloudflared tunnel --url http://localhost:3000`
4. Chờ hiện link dạng `https://xxxx.trycloudflare.com`. **Bạn cũng mở link này** (không dùng localhost) rồi tạo phòng,
   để nút "Chép link mời" ra đúng link.
5. Gửi link mời cho bạn bè.

Lưu ý: giữ cả hai cửa sổ mở và máy không ngủ. Mỗi lần chạy lại `cloudflared` là link mới.
Cloudflare ghi rõ link tạm này không cam kết ổn định, chỉ hợp để chơi với bạn bè.

## Cùng wifi
Bạn bè mở `http://<IP máy chạy server>:3000`. Xem IP bằng `ipconfig` (Windows) hoặc `ipconfig getifaddr en0` (Mac).

## Link cố định, không cần bật máy mình
Đưa thư mục lên GitHub, tạo Web Service trên Render. Build: `npm install`. Start: `npm start`.

## Giới hạn
- Phòng lưu trong bộ nhớ: server khởi động lại là mất ván.
- Chỉ chạy một server (không chia nhiều instance).
