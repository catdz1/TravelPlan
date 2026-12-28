# AGENTS.md — TravelPlan Frontend

Hướng dẫn bắt buộc cho Codex/AI coding agents khi xây dựng ứng dụng **TravelPlan** (6 màn hình Desktop, 100% tiếng Việt).

## 1. Tech Stack & Lệnh chuẩn

- **Framework:** Next.js (App Router), TypeScript (`strict: true`), React 19
- **Styling:** Tailwind CSS v4 (khai báo token trong `src/app/globals.css` bằng `@theme`)
- **Server-state & Data layer:** `TanStack Query` bọc quanh `src/services/*` (Giai đoạn 1 dùng adapter `localStorage` trả `Promise`, sẵn sàng thay bằng REST API / Route Handlers + PostgreSQL + Prisma ở Giai đoạn 2)
- **Client UI state:** `Zustand` (chỉ giữ state thuần UI: giỏ địa điểm tạm ở SCR-02, ngày đang chọn, bộ lọc, modal mở/đóng; **không** nhân bản entity dữ liệu vào Zustand)
- **Forms & Validation:** `React Hook Form` + `Zod`
- **Tiện ích UI:** `lucide-react` (outline icons `16px–20px`), `@dnd-kit/core` + `@dnd-kit/sortable` (SCR-01 kéo-thả), `recharts` (SCR-05 Donut), `maplibre-gl` (SCR-01 & SCR-03, **bắt buộc** import qua `next/dynamic(..., { ssr: false })` trong Client Component)
- **Font:** `Plus Jakarta Sans` qua `next/font/google` (`subsets: ['latin', 'vietnamese']`)

```bash
npm run dev      # Dev server
npm run lint     # ESLint
npm run build    # Production build + kiểm tra SSR/hydration
npx tsc --noEmit # Kiểm tra kiểu dữ liệu
```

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
  - Ngày tháng: `DD/MM/YYYY` đầy đủ hoặc `DD/MM` trên pill ngắn. Dữ liệu nội bộ luôn lưu ISO `YYYY-MM-DD`.
- **`TopNavBar` duy nhất (`src/components/layout/TopNavBar.tsx`):**
  - Nền `#ffffff`, viền dưới mảnh `#d8dce4`, cố định toàn chiều rộng.
  - Thứ tự bắt buộc bên phải: `[Search] [Chia sẻ] [Chuông] [?] [Avatar]`.
  - 5 tab bên trái: `Lịch trình` (`/itinerary`), `Khám phá` (`/explore`), `Tổng quan` (`/overview`), `Ngân sách` (`/budget`), `Chia sẻ` (`/share`).
  - Tab active **chỉ** dùng gạch chân `#006193` (không đổ nền tint xám).
  - Ở `/share`, nút `Chia sẻ` trên Header focus vào ô URL / copy liên kết thay vì điều hướng rỗng.
  - Ở `/explore`, có thể ẩn ô Search nhỏ trên Header nếu muốn tránh trùng với thanh Search lớn trong trang.

## 4. Quy tắc Bắt buộc & Lỗi Stitch cần tránh

1. **Single Source of Truth:** Không bao giờ hardcode số tổng. `Tổng điểm đến`, `Tổng chi phí`, `Chi phí/ngày`, `Donut`, `KPI ngân sách`, `Split Cost` và `Bản xem trước SCR-06` đều phải tính động từ dữ liệu gốc qua selector/helper.
2. **Không lặp icon nút:** Nút tạo mới chỉ gồm 1 icon `Plus` của `lucide-react` + nhãn `"Thêm khoản chi"` / `"Thêm vào lịch trình"` (tuyệt đối không viết `"+ + Thêm"`).
3. **Thanh tiến trình ngân sách (SCR-05):** Đặt mốc `50%` và `80%` bằng `position: absolute` ở đúng `left: 50%` và `left: 80%` kèm vạch chia mảnh; thanh tô màu `#006193` (<80%), cam (`80%–100%`), đỏ (`>100%`).
4. **Quy tắc `Split Cost` & `Chờ xác nhận` (SCR-05 / SCR-06):**
   - Chỉ chia đều cho thành viên có `invite_status === 'accepted'`.
   - Mọi khoản chi đã ghi nhận đều vào tổng chi & chia tiền; `status: 'pending'` chỉ đánh dấu chứng từ chờ nhóm xác nhận (hiển thị rõ chú thích ngay trên UI).
   - SCR-06 tách rõ số thành viên đã tham gia và số lời mời đang chờ; mọi dropdown quyền (trừ `owner`) phải có icon `ChevronDown`.
5. **Xuất file & In ấn Giai đoạn 1 (không cần backend):**
   - Báo cáo chi tiêu (SCR-05): xuất `.csv` **có UTF-8 BOM (`\uFEFF`)** để mở thẳng Excel không lỗi tiếng Việt.
   - PDF / In lịch trình (SCR-06): dùng template in `@media print` + `window.print()`.
   - Google Calendar (SCR-06): xuất file `.ics` chuẩn RFC 5545 để import vào Google Calendar / Apple Calendar.
6. **Badge đồng bộ (SCR-06):** Khi chạy localStorage, tooltip/chú thích phải ghi rõ *"Đã lưu tự động trên trình duyệt này"*.
7. **Hydration & Ảnh:**
   - Đọc `localStorage` qua guard `typeof window !== 'undefined'` và `useEffect` / `isMounted` (hoặc `QueryClient` client-only) để tránh React hydration mismatch.
   - Component ảnh phải hỗ trợ fallback nền nhạt + icon khi file trong `public/images/` chưa tồn tại.
8. **Không đụng ngoài phạm vi:** Không tự ý cài thư viện ngoài danh sách, không refactor module đang chạy tốt, không thêm Auth/OAuth giả.

## 5. Quy trình làm việc cho mỗi task

- Kiểm tra `src/types/travel.ts` và `ARCHITECTURE.md` trước khi tạo service/component mới.
- Viết hàm logic thuần (tính tổng, split cost, format, export) trong `src/lib/` tách khỏi JSX.
- Sau mỗi thay đổi: chạy `npx tsc --noEmit`, `npm run lint` và đảm bảo không lỗi console/hydration khi mở route liên quan.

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
