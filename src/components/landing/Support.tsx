"use client";

import { AuthLink } from "@/components/auth/AuthLink";
import { useEffect, useState } from "react";
import { ChevronDown, Globe } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Logo } from "@/components/layout/LandingHeader";
import { HelpArt } from "./Artwork";

const questions = [
  ["TravelPlan là gì?", "TravelPlan là nền tảng hỗ trợ lập kế hoạch du lịch cá nhân và nhóm. Bạn có thể khám phá địa điểm, xây dựng lịch trình, quản lý ngân sách, chia tiền và cộng tác cùng bạn bè trong một không gian duy nhất."],
  ["TravelPlan có miễn phí không?", "Bạn có thể đăng ký tài khoản và sử dụng các tính năng lập kế hoạch trên web miễn phí."],
  ["Tôi có cần tạo tài khoản để sử dụng TravelPlan không?", "Bạn cần tài khoản để lập và quản lý chuyến đi. Nếu nhận được liên kết chia sẻ công khai, bạn có thể xem lịch trình mà không cần đăng nhập."],
  ["Tôi có thể tạo nhiều chuyến đi cùng lúc không?", "Có. Chọn “Tạo chuyến đi” để thêm chuyến mới. Bạn có thể chuyển giữa các chuyến trong danh sách trên thanh điều hướng."],
  ["Làm thế nào để mời bạn bè tham gia chuyến đi?", "Nếu là chủ chuyến đi, bạn mở tab Chia sẻ, nhập email của bạn bè và chọn quyền chỉnh sửa hoặc chỉ xem trước khi gửi lời mời."],
  ["TravelPlan hỗ trợ chia tiền nhóm như thế nào?", "TravelPlan chia đều các khoản chi đã ghi nhận cho thành viên đã tham gia, tổng hợp số tiền mỗi người đã trả và tự động tính ai cần trả cho ai."],
  ["Tôi có thể xuất lịch trình thành PDF không?", "Có. Trong tab Chia sẻ, chọn in lịch trình rồi chọn lưu thành PDF trong trình duyệt. Bạn cũng có thể tải lịch dạng .ics và xuất báo cáo chi tiêu dạng CSV từ tab Ngân sách."],
  ["Ai có thể xem thông tin chuyến đi của tôi?", "Chuyến đi riêng tư chỉ dành cho thành viên. Khi bạn bật chia sẻ công khai, người có liên kết chỉ được xem lịch trình. Chi phí, ghi chú và email thành viên được tự động ẩn."],
];

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  return <section id="faq" className="scroll-mt-13 bg-canvas">
    <div className="landing-wrap grid gap-y-5 lg:grid-cols-[30%_70%]">
      <div className="lg:pr-8">
        <p className="eyebrow">HỖ TRỢ</p>
        <h2>Câu hỏi thường gặp</h2>
        <p className="mt-3 max-w-[240px] leading-relaxed text-ink">Tìm hiểu thêm về TravelPlan và cách chúng tôi giúp bạn lên kế hoạch cho chuyến đi tiếp theo.</p>
        <HelpArt/>
      </div>
      <div className="space-y-2">
        {questions.map(([question, answer], i) => <div key={question} className="rounded-xl border border-border bg-white">
          <h3><button type="button" aria-expanded={open === i} aria-controls={"answer-" + i}
            onClick={() => setOpen(open === i ? null : i)}
            className="group flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left text-sm font-bold hover:text-primary aria-expanded:text-primary">
            {question}<ChevronDown className="shrink-0 transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" size={16}/>
          </button></h3>
          <p id={"answer-" + i} hidden={open !== i} className="px-3.5 pb-3 leading-relaxed text-ink">{answer}</p>
        </div>)}
      </div>
    </div>
  </section>;
}

const resources = [
  ["Hỗ trợ", [
    ["Trung tâm trợ giúp", "Bắt đầu bằng cách tạo chuyến đi, chọn ngày và điểm đến. Mở Khám phá để thêm địa điểm, Ngân sách để ghi khoản chi và Chia sẻ để mời bạn bè. Phần Câu hỏi thường gặp trên trang này giải thích chi tiết hơn."],
    ["Liên hệ", "Nếu bạn cần quyền tham gia hoặc chỉnh sửa chuyến đi, hãy liên hệ với người gửi lời mời qua kênh hai bên đang sử dụng. TravelPlan hiện chưa công bố địa chỉ liên hệ hỗ trợ trên trang này."],
    ["Gửi phản hồi", "Trang này chưa hỗ trợ gửi phản hồi trực tiếp. Khi báo lỗi, hãy ghi lại các bước thực hiện, trình duyệt và thông báo lỗi. Hãy che thông tin cá nhân và liên kết riêng trước khi chia sẻ ảnh màn hình."],
  ]],
  ["Pháp lý", [
    ["Điều khoản sử dụng", "Hãy giữ an toàn cho tài khoản, chỉ chia sẻ nội dung bạn có quyền sử dụng và tôn trọng quyền riêng tư của bạn đồng hành. Kiểm tra lại lịch trình và các khoản chi trước khi cả nhóm tất toán."],
    ["Chính sách bảo mật", "TravelPlan sử dụng thông tin tài khoản và dữ liệu chuyến đi để đăng nhập, lập kế hoạch và cộng tác. Quyền truy cập phụ thuộc vào vai trò của thành viên. Liên kết công khai chỉ hiển thị lịch trình, ẩn email, ghi chú và dữ liệu chi tiêu."],
    ["Chính sách Cookie", "TravelPlan dùng cookie để xác thực và duy trì phiên đăng nhập. Trình duyệt gửi các cookie này khi cần xác minh phiên. Đăng xuất sẽ xóa cookie phiên. Nếu chặn cookie, bạn có thể không đăng nhập được."],
  ]],
] as const;

export function Footer() {
  const [info, setInfo] = useState<readonly [string, string] | null>(null);
  // Trình duyệt có thể bỏ lỡ neo nếu nội dung vẫn ẩn trong Suspense lúc tải trang.
  useEffect(() => {
    if (window.scrollY === 0 && !document.querySelector("dialog:modal")) {
      document.querySelector(".landing > section:target")?.scrollIntoView();
    }
  }, []);

  return <footer className="bg-midnight text-white">
    <div className="landing-wrap">
      <div className="grid gap-y-6 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <div><Logo inverse/>
          <p className="mt-3 max-w-[260px] pr-4 leading-relaxed text-white/80">TravelPlan giúp bạn lên kế hoạch du lịch, quản lý chi phí và cùng bạn bè tạo nên những hành trình đáng nhớ.</p>
        </div>
        <div>
          <h3>Sản phẩm</h3>
          <a href="#features">Tính năng</a><a href="#how-it-works">Cách sử dụng</a><a href="#faq">Câu hỏi thường gặp</a>
          <AuthLink href="/login">Đăng nhập</AuthLink><AuthLink href="/register">Đăng ký</AuthLink>
        </div>
        {resources.map(([group, entries]) => <div key={group}>
          <h3>{group}</h3>
          {entries.map(item => <button key={item[0]} type="button" aria-haspopup="dialog" onClick={() => setInfo(item)}>{item[0]}</button>)}
        </div>)}
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-3 border-t border-white/15 pt-4 text-xs text-white/80">
        <span>© 2026 TravelPlan. Bảo lưu mọi quyền.</span>
        <span className="flex items-center gap-2"><Globe size={15}/>Tiếng Việt</span>
      </div>
    </div>
    <Modal open={!!info} title={info?.[0] ?? ""} onClose={() => setInfo(null)}>
      <p className="leading-relaxed text-ink">{info?.[1]}</p>
    </Modal>
  </footer>;
}
