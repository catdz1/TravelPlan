import { ArrowRight, CalendarDays, CheckCircle2, Users, Wallet } from "lucide-react";
import { AuthLink } from "@/components/auth/AuthLink";
import { Planner, Finance, Team } from "./Windows";

const showcases = [
  {
    Icon: CalendarDays, label: "LẬP KẾ HOẠCH", tone: "bg-primary-soft text-primary", Illustration: Planner,
    heading: <>Lên lịch trình<br/><span className="text-primary">theo cách của bạn</span></>,
    body: "Chủ động xây dựng hành trình từ những địa điểm yêu thích. Sắp xếp từng hoạt động, điều chỉnh thời gian và theo dõi lộ trình di chuyển một cách trực quan.",
    checks: ["Khám phá và lưu địa điểm yêu thích.", "Kéo thả để sắp xếp lịch trình.", "Tùy chỉnh thời gian và chi phí dự kiến.", "Theo dõi tuyến đường trên bản đồ."],
    link: "Bắt đầu lên kế hoạch",
  },
  {
    Icon: Wallet, label: "QUẢN LÝ CHI PHÍ", tone: "bg-seafoam text-pine", Illustration: Finance,
    heading: <>Chi tiêu rõ ràng,<br/> <span className="text-primary">chia tiền dễ dàng</span></>,
    body: "Không còn những bảng tính phức tạp hay những lần phải nhớ xem ai đã trả tiền. TravelPlan giúp cả nhóm theo dõi chi phí và quản lý công nợ trong suốt hành trình.",
    checks: ["Thiết lập ngân sách cho từng chuyến đi.", "Theo dõi chi tiêu theo từng hạng mục.", "Tính toán công nợ giữa các thành viên.", "Xuất báo cáo chi tiêu dễ dàng."],
    link: "Quản lý ngân sách của bạn",
  },
  {
    Icon: Users, label: "CỘNG TÁC NHÓM", tone: "bg-violet-100 text-violet-700", Illustration: Team,
    heading: <>Cùng nhau tạo nên những chuyến đi <span className="text-primary">đáng nhớ</span></>,
    body: "Một chuyến đi tuyệt vời bắt đầu từ những kế hoạch chung. Mời bạn bè tham gia, chia sẻ ý tưởng và cùng nhau hoàn thiện từng chi tiết của hành trình.",
    checks: ["Mời bạn bè tham gia chuyến đi.", "Phân quyền chỉnh sửa hoặc chỉ xem.", "Cùng xây dựng và cập nhật lịch trình.", "Xuất lịch trình thành PDF hoặc tệp lịch."],
    link: "Tạo chuyến đi cùng bạn bè",
  },
];

export function Showcases() {
  return showcases.map(({ Icon, label, tone, heading, body, checks, link, Illustration }, i) =>
    <section key={label} className={i === 1 ? "bg-white" : "bg-canvas"}>
      <div className={"landing-wrap flex flex-col items-center justify-between gap-x-12 gap-y-8 " + (i === 1 ? "lg:flex-row-reverse" : "lg:flex-row")}>
        <div className="lg:w-[40%] lg:max-w-[480px]">
          <div className={"inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-bold tracking-wide " + tone}><Icon size={16}/>{label}</div>
          <h2 className="my-2.5">{heading}</h2>
          <p className="leading-normal text-pretty text-ink">{body}</p>
          <ul className="my-3 space-y-1.5">
            {checks.map(text => <li key={text} className="flex items-center gap-2 font-medium">
              <CheckCircle2 size={16} className="shrink-0 text-teal-600"/>{text}
            </li>)}
          </ul>
          <AuthLink className="inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline" href="/register">{link}<ArrowRight size={16}/></AuthLink>
        </div>
        <figure aria-label={"Minh họa " + label.toLowerCase()} className="pointer-events-none relative w-full max-w-[616px] text-xs select-none lg:w-[54%]">
          <Illustration/>
        </figure>
      </div>
    </section>);
}
