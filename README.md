# DigitalVault_Frontend

Frontend AeternaVault sử dụng React, JavaScript, Vite, Bootstrap, Axios và React Router.

## Chạy local

Yêu cầu Node.js 22.12+ và npm. CI sử dụng Node 22.

```powershell
git clone https://github.com/toilathinhh/DigitalVault_Frontend.git
cd DigitalVault_Frontend
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Trên macOS/Linux, dùng `cp .env.example .env.local`. Vite mặc định chạy tại `http://localhost:50808`.

## Cấu hình môi trường

| Biến | Ý nghĩa |
|---|---|
| `VITE_API_BASE_URL` | Gốc API tương đối, giữ `/api/v1` |
| `VITE_PROXY_TARGET` | Backend cho Vite dev proxy, mặc định deployment Render trong `.env.example` |
| `VITE_USE_MOCK` | `true`: MSW demo; `false`: Backend thật |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID công khai, phải khớp cấu hình Backend |

`.env.example` bật Mock Mode để chạy độc lập. Sau khi sửa env, khởi động lại Vite. Không commit `.env.local`, credentials hoặc token. Biến `VITE_*` xuất hiện trong bundle trình duyệt, không dùng để chứa secret.

Mock Mode có dữ liệu synthetic, không có mã hóa tài sản thật. Các tài khoản demo gồm `owner@example.com`, `executor@example.com`, `verifier@example.com`, `beneficiary@example.com`, `admin@example.com`, `multi@example.com`. Mật khẩu/mã demo lấy từ `DEMO_PASSWORD`, `DEMO_OTP` và `DEMO_RECOVERY_CODE` trong `src/mocks/db.js`; chỉ dùng dữ liệu giả. Owner demo có bước 2FA. Tài khoản nhiều role dùng thứ tự ưu tiên trong `src/utils/roleRoutes.js` và có Portal Switcher.

Real Mode cần `VITE_USE_MOCK=false` cùng tài khoản Backend hợp lệ; không dùng token mock. Request lỗi không tự fallback sang mock. Production phải cấu hình mode và Google OAuth rõ ràng; build thành công không tự xác nhận cấu hình deployment an toàn. Vercel rewrite nằm trong `vercel.json`.

## Kiểm tra

```powershell
npm run lint
npm run test
npm run build
```

Vitest dùng jsdom và MSW/node, không cần tài khoản hoặc kết nối Backend thật. Fixture hợp đồng tối thiểu nằm trong `src/test/fixtures`; tests không phụ thuộc tài liệu hoặc file cá nhân ngoài repository. GitHub Actions chạy lint, test và build cho PR vào `main`.

## Cấu trúc chính

- `src/pages/owner`, `src/components/owner`: vault, asset, allocation, executor, Proof of Life, tài liệu, handover/halt và account settings.
- `src/callapi`: Axios client, shared Auth/notifications và Owner adapters.
- `src/contexts`, `src/hooks`: session, vault context và request lifecycle.
- `src/mocks`: synthetic fixtures/handlers cho development và tests.
- `src/components/common`, `src/components/layout`: shared UI cho năm role.
- `public/mockServiceWorker.js`: MSW browser worker, cần giữ trong repository.

## Tình trạng tích hợp

Đây là development integration, chưa phải production sign-off. Protected Real API operations chưa được xác minh bằng tài khoản synthetic được cấp phép (`REAL_API_VERIFIED=0`).

Owner đã có adapters/UI cho CRUD metadata, allocation, executor, instructions, Proof of Life, file, timeline, Emergency Halt và account/security settings. Shared Auth có guard chống response refresh cũ ghi đè phiên mới hoặc khôi phục phiên đã logout.

Các giới hạn hiện tại:

- Notifications dùng shared UI và mock; Backend deployed chưa có notification operations.
- Secret Reveal bị chặn khi thiếu step-up đúng mục đích; OTP halt không dùng để reveal.
- Deployed chưa có readiness/activation endpoints; legacy mock activation không phải policy production.
- UI chỉ hiển thị case/life/audit fields và filters mà Backend cung cấp; không tự chạy scheduler hoặc chọn Executor.
- TOTP/OTP, file encryption, quyền sở hữu và workflow concurrency thật cần kiểm tra trên dữ liệu test được phép.

Không cần IntelliJ configuration, tài liệu học cá nhân, backend snapshots hoặc browser artifacts để clone, test, build và phát triển dự án.

## Admin: hồ sơ bàn giao, cấu hình và hiệu ứng Giáng sinh

Phát triển kế thừa `feat/admin-portal` của Lead (nền `2c8dcbc`). Các trang mới là `/admin/handovers`, `/admin/handovers/:caseId` và `/admin/settings`; gọi đủ 13 operations Admin qua `adminApi.js`, dùng chung Axios/auth/layout/UI. Các thao tác nhạy cảm cần lý do hoặc confirmation, không optimistic update hay tự lặp sau lỗi nghiệp vụ/timeout. Response rỗng, timeout/gateway hoặc conflict yêu cầu kiểm tra trạng thái mới trước khi gửi lại.

Trang cấu hình có bốn nhóm; scalar lưu riêng từng khóa và giữ draft của khóa khác. JSON policy được sửa trong editor chuyên biệt. Rời route sẽ bỏ draft chưa lưu; đổi tab/hủy/reload có cảnh báo phù hợp. Việc lưu policy không xác nhận đã xoay khóa, chạy backup hoặc thay đổi thời gian chờ runtime. Danh tính Legal Verifier hiện tại chưa có trong Admin DTO.

Christmas Mode mặc định tắt. Bộ chọn bông tuyết ở header public/auth, khu tiện ích sidebar desktop và topbar mobile có bốn mức Tắt, Tuyết nhẹ, Lễ hội và Rực rỡ. Preference lưu ở `aeterna.christmas.enabled`; lựa chọn Bật cũ được chuyển thành Lễ hội. Storage bị chặn vẫn dùng được trong tab. Chế độ reduced motion hoặc tắt sẽ gỡ particles, không có timer/rAF nền. Không cài dependency hoặc thêm API/database.

Mock Admin dùng fixture độc lập trong bộ nhớ; hard reload khởi tạo lại dữ liệu mẫu. Đây không phải dữ liệu backend thật. Real Admin business/API/runtime testing vẫn BLOCKED khi chưa có tài khoản và môi trường test được phép. Không dùng demo credentials lên deployment thật.

Máy có checkout lịch sử trong `.idea` cần chạy test với exclusion để không quét nhầm bản sao:

```powershell
npm run test -- --exclude '**/.idea/**' --exclude '**/docs/**'
```

Không loại trừ test trong `src`. Clone sạch chạy trực tiếp `npm run test`.
