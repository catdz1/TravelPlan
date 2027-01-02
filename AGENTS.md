# AGENTS.md — TravelPlan

Hướng dẫn bắt buộc cho Codex khi **phát triển cục bộ (development only)**. Triển khai production, cấu hình Facebook OAuth, gửi email thật và thiết lập HTTPS/cookie `Secure` nằm ngoài phạm vi. Xem `SECURITY.md`.

## 1. Tech Stack & Lệnh chuẩn

- **Framework:** Next.js (App Router), TypeScript (`strict: true`), React 19
- **Styling:** Tailwind CSS v4 (khai báo token trong `src/app/globals.css` bằng `@theme`)
- PostgreSQL là nguồn chuẩn. TanStack Query quản lý dữ liệu máy chủ qua `src/services/api.ts` → REST API (Route Handlers) → `src/server/services/` → Prisma. Repo có 9 migration, 64 địa điểm và 5 đánh giá mẫu.
- Zustand chỉ giữ trạng thái UI như giỏ địa điểm và ngày đang chọn. Không sao chép dữ liệu máy chủ vào store.
- Chỉ `src/lib/pending-expense-store.ts` được dùng `localStorage` cho nháp khoản chi theo `userId` + `tripId`. Giữ nguyên giới hạn trong `tests/unit/page-access.test.ts`. Không lưu token phiên tại đây.
- **Forms & Validation:** `React Hook Form` + `Zod`
- **Tiện ích UI:** `lucide-react` (outline icons `16px–20px`), `@dnd-kit/core` + `@dnd-kit/sortable` (SCR-01 kéo-thả), `recharts` (SCR-05 Donut), `maplibre-gl` (SCR-01 & SCR-03, **bắt buộc** import qua `next/dynamic(..., { ssr: false })` trong Client Component)
- **Font:** `Plus Jakarta Sans` qua `next/font/google` (`subsets: ['latin', 'vietnamese']`)

Dùng Node.js 22. Chạy `npm ci`, `npm run db:generate` rồi thiết lập DB theo `README.md` trước khi chạy `npm run dev`.

- Kiểm tra như CI bằng `npm run typecheck`, `npm run lint`, `npm test` (Vitest) và `npm run build`.
- Playwright dùng API mô phỏng. Cài Chromium bằng `npx playwright install --with-deps chromium` trên CI và chạy `npm run test:e2e` sau build.
- Kiểm thử tích hợp dùng cụm PostgreSQL tạm riêng. Kiểm tra `DATABASE_URL` trỏ đến `travelplan_test` cục bộ trước khi chạy `npx prisma generate`, `npx prisma migrate deploy` và `npm run test:integration`. Giữ `fileParallelism: false` trong `vitest.integration.config.ts` vì các file chia sẻ schema. CI chạy thêm `npm audit --omit=dev --audit-level=high`.
- Chạy `npm run build` trước `npm run test:e2e:real`. Runner tự tạo cụm `travelplan_test`. Dừng máy chủ và dọn cụm tạm sau kiểm thử.

## 2. Design Tokens (Meridian — hiệu chỉnh từ 6 ảnh Stitch)

Mọi component phải dùng token bên dưới, không hardcode mã màu tùy ý (đặc biệt **không** dùng `#0284c7` cũ).

- **Primary:** `--color-primary: #006193` · hover `#00527d` · soft `#ecf4fc`
- **Surface & Border:** canvas `#f7f9fb` · card/header `#ffffff` · surface-low `#f2f4f6` · border `#d8dce4`
- **Text:** primary `#191c1e` · muted `#6f676b`
- **Semantic:**
  - Mint (thành công / đã thêm / an toàn / đã thanh toán): nền `#86f2e4`, chữ `#006a61`
  - Blue (thông tin / tag phụ / nút tối ưu): nền `#cce4fc`, chữ `#006193`
  - Amber (cảnh báo / chờ xác nhận): nền `#fcdcc0`, chữ `#894d00`
  - Danger (nợ cần trả / xóa / lỗi): chữ nợ `#c6472f`, icon & cảnh báo `#ba1a1a`, nền `#fcd8d4`
- **Bảng màu 5 hạng mục dùng chung (`src/lib/category-theme.ts`):**
  - `Lưu trú`: badge `#cce4fc` / chữ `#006194` / chart `#006194`
  - `Ăn uống`: badge `#fcdcc0` / chữ `#894d00` / chart `#894d00`
  - `Di chuyển`: badge `#86f2e4` / chữ `#006a61` / chart `#006a61`
  - `Tham quan`: badge `#e0f2fe` / chữ `#007bb9` / chart `#007bb9`
  - `Mua sắm`: badge `#fcd8d4` / chữ `#ba1a1a` / chart `#ba1a1a`
- **Elevation & Radius:** thiết kế phẳng (`border 1px solid #d8dce4`, hạn chế shadow nặng). Bo góc: `8px` button/input, `12px–16px` card/image, `9999px` pill/badge/chip.
- **Typography scale:** Page title `24–28px` Bold · Section `16–18px` SemiBold · Body `14px` Regular · Badge/Caption `12px` Medium.

## 3. Quy ước Ngôn ngữ, Định dạng & Layout

- **Ngôn ngữ:** 100% tiếng Việt cho UI label, thông báo lỗi, toast, placeholder, aria-label.
- **Định dạng chuẩn `vi-VN` (`src/lib/format.ts`):**
  - Tiền tệ: `Intl.NumberFormat('vi-VN').format(amount) + ' đ'` (ví dụ `12.500.000 đ`).
  - Phần trăm & khoảng cách: dấu phẩy thập phân (`62,5%`, `5,2 km`).
  - Giờ giấc: **24h** (`08:00`, `14:15`) thống nhất trên cả 6 màn (không dùng AM/PM).
  - Ngày tháng: `DD/MM/YYYY` đầy đủ hoặc `DD/MM` trên pill ngắn. Ngày trong DTO dùng ISO `YYYY-MM-DD`.
- `src/components/layout/TopNavBar.tsx` dùng `LandingHeader` ở `/` và `WorkspaceNav` cho khu vực đã đăng nhập.
  - Dùng `tabs` và `workspacePath` trong `src/lib/page-access.ts` cho Lịch trình, Khám phá, Tổng quan, Ngân sách, Chia sẻ tại `/trips/[tripId]/[tab]` hoặc `/workspace/[tab]`. Tab hiện tại có gạch chân màu primary, không tô nền. Trên mobile, các tab nằm trong menu.
  - Bên phải lần lượt là Chọn chuyến đi, Tạo chuyến đi, Thông báo và Menu tài khoản.
- Ưu tiên desktop. Giữ Lịch trình `scrollHeight = 720px` ở `1280×720`, giữ đủ chiều ngang ở `1440×900` và bảo toàn các ca kiểm tra `768px`, `390×844`.

## 4. Quy tắc Bắt buộc & Lỗi Stitch cần tránh

1. **Single Source of Truth:** Không bao giờ hardcode số tổng. `Tổng điểm đến`, `Tổng chi phí`, `Chi phí/ngày`, `Donut`, `KPI ngân sách`, `Split Cost` và `Bản xem trước SCR-06` đều phải tính động từ dữ liệu gốc qua selector/helper.
2. **Không lặp icon nút:** Nút tạo mới chỉ gồm 1 icon `Plus` của `lucide-react` + nhãn `"Thêm khoản chi"` / `"Thêm vào lịch trình"` (tuyệt đối không viết `"+ + Thêm"`).
3. Giữ hai vạch trên thanh ngân sách ở `left: 50%` và `left: 80%` với `position: absolute`. Dùng màu primary dưới 80%, amber từ 80% và danger khi chi vượt ngân sách.
4. **Chia tiền** (`src/lib/split-cost.ts`, `src/server/services/finance.ts`)
   - Chỉ tính `paid` vào tổng đã chi, thống kê chi tiêu và công nợ. Giữ `pending` trong nhật ký và CSV với nhãn “Chờ xác nhận”. Trần 2.147.483.647 đ mỗi chuyến áp dụng cho cả hai trạng thái.
   - Chia đều từng khoản bằng số nguyên VND cho thành viên `accepted` trong `participant_ids`. Phân từng đồng dư theo ID thành viên tăng dần, mỗi người tối đa 1 đ. Người ứng ngoài nhóm chia chịu 0 đ cho khoản đó.
   - API yêu cầu ít nhất một người chia. Nếu dữ liệu đọc vào có danh sách rỗng, `splitCost` chia cho tất cả thành viên đã tham gia.
   - Số dư bằng tiền ứng trừ phần chịu. Thanh toán cộng vào số dư người trả và trừ ở người nhận. Cho phép trả một phần trong giới hạn nợ, hoàn tác theo ID giao dịch.
5. **Xuất file và in ấn**
   - Báo cáo chi tiêu (SCR-05): xuất `.csv` **có UTF-8 BOM (`\uFEFF`)** để mở thẳng Excel không lỗi tiếng Việt.
   - PDF / In lịch trình (SCR-06): dùng template in `@media print` + `window.print()`.
   - Google Calendar (SCR-06): xuất file `.ics` chuẩn RFC 5545 để import vào Google Calendar / Apple Calendar.
6. Máy chủ kiểm tra phiên, thành viên và phạm vi chuyến cho cả bản ghi con. `VIEWER` chỉ xem nội dung, `EDITOR` được sửa lịch trình và ngân sách. `OWNER` còn quản lý thông tin chuyến, thành viên và chia sẻ. Hiển thị riêng lời mời đang chờ và dùng `Select` có `ChevronDown` khi chọn quyền.
7. PATCH/DELETE `Activity` và `Expense` cần `expectedVersion`. Sắp xếp lại cần `expectedDayVersion`. Tạo hoạt động đơn hoặc hàng loạt không yêu cầu phiên bản ngày, chỉ tăng `TripDay.version` một lần khi thực sự thêm.
8. Để tránh ghi trùng, giữ `requestId` và nội dung gốc khi thử lại. `trip_requests` dùng khóa `(userId, requestId)`. `activity_requests` (đơn và hàng loạt), `expense_requests` và `settlement_requests` dùng `(userId, tripId, requestId)`. Đối chiếu `payloadHash` gốc trong giao dịch. Trả 409 khi dùng lại mã với nội dung khác hoặc bản ghi đã bị xóa.
9. Giữ lần render đầu khớp HTML máy chủ. Khi thiếu ảnh trong `public/images/`, hiển thị nền nhạt và biểu tượng dự phòng.
10. Không tự ý cài thư viện ngoài danh sách, không refactor module đang chạy tốt, không thêm Auth/OAuth giả.
11. Danh mục có ảnh cục bộ cho 63/64 điểm. Ảnh điểm đến bổ sung dùng Wikimedia Commons có giấy phép mở, lưu vào `public/images/places/`, khai báo trong `src/lib/place-photos.ts` và bắt buộc có `imageAttribution`. Giữ fallback Meridian cho Vườn quốc gia Phú Quốc. `ticketPrice: null` nghĩa là chưa cập nhật giá, `0` nghĩa là miễn phí.
12. Giữ `X-Place-View: summary` cho màn cần thẻ gọn và dữ liệu đầy đủ cho client thiếu header. Giữ `unoptimized`, `useNearViewport` với `IntersectionObserver`, bản đồ Chi tiết địa điểm tải gần vùng nhìn và tắt prefetch Ngân sách ở navbar/Tổng quan.

## 5. Quy trình làm việc cho mỗi task

- Kiểm tra `src/types/travel.ts` và `ARCHITECTURE.md` trước khi tạo service/component mới.
- Viết hàm logic thuần (tính tổng, split cost, format, export) trong `src/lib/` tách khỏi JSX.
- Sau mỗi thay đổi, chạy `npm run typecheck`, `npm run lint` và đảm bảo không lỗi console/hydration khi mở route liên quan.
- Next.js bật `cacheComponents: true` và dùng React `Activity` để giữ DOM ẩn của tối đa 3 route. Trong Playwright, chờ màn đích hiển thị rồi giới hạn locator theo màn đó và lọc phần tử hiển thị.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
