import { CalendarDays, Compass, MapPinned, Wallet, HandCoins, Users } from "lucide-react";
import { Flight, StepArt } from "./Artwork";

const features = [
  [CalendarDays, "bg-primary-soft text-primary", "Lập lịch trình dễ dàng", "Sắp xếp hoạt động theo từng ngày, tùy chỉnh thời gian và thay đổi thứ tự bằng thao tác kéo thả trực quan."],
  [Compass, "bg-orange-100 text-orange-600", "Khám phá điểm đến", "Tìm kiếm địa điểm tham quan, ẩm thực và vui chơi phù hợp với sở thích của bạn."],
  [MapPinned, "bg-teal-100 text-teal-700", "Bản đồ trực quan", "Theo dõi các điểm đến trên bản đồ, xem khoảng cách và thời gian di chuyển dự kiến."],
  [Wallet, "bg-violet-100 text-violet-600", "Quản lý ngân sách", "Kiểm soát chi phí dự kiến, theo dõi chi tiêu thực tế và phân bổ ngân sách theo từng hạng mục."],
  [HandCoins, "bg-seafoam text-pine", "Chia tiền nhóm", "Tự động tính toán công nợ giữa các thành viên và theo dõi những khoản đã thanh toán."],
  [Users, "bg-pink-100 text-pink-600", "Cộng tác cùng bạn bè", "Mời bạn đồng hành, phân quyền thành viên và cùng nhau xây dựng kế hoạch cho chuyến đi."],
] as const;

export function Features() {
  return <section id="features" className="landing-wrap scroll-mt-13 text-center">
    <p className="eyebrow">TÍNH NĂNG NỔI BẬT</p>
    <h2>Một nền tảng cho <span className="text-primary">mọi kế hoạch du lịch</span></h2>
    <p className="landing-intro">Từ những ý tưởng đầu tiên đến khi chuyến đi kết thúc, TravelPlan giúp bạn quản lý mọi thứ tại một nơi.</p>
    <div className="mt-6 grid auto-rows-fr gap-x-6 gap-y-4 text-left md:grid-cols-3">
      {features.map(([Icon, tone, title, text]) => <article key={title} className="rounded-xl border border-border p-5 shadow-xs">
        <div className={"grid size-8.5 place-items-center rounded-lg " + tone}><Icon size={20}/></div>
        <h3 className="mt-2.5 mb-1 text-base font-bold tracking-tight">{title}</h3>
        <p className="leading-normal text-ink">{text}</p>
      </article>)}
    </div>
  </section>;
}

const steps = [
  ["Tạo chuyến đi", "Đăng ký tài khoản, chọn điểm đến, thời gian và ngân sách cho chuyến đi của bạn."],
  ["Xây dựng lịch trình", "Khám phá địa điểm, thêm hoạt động yêu thích và sắp xếp lịch trình theo từng ngày."],
  ["Cùng nhau trải nghiệm", "Mời bạn đồng hành, quản lý chi phí và cùng nhau tận hưởng hành trình đã lên kế hoạch."],
];

export function Steps() {
  return <section id="how-it-works" className="landing-wrap scroll-mt-13 text-center">
    <p className="eyebrow">CÁCH SỬ DỤNG</p>
    <h2>Bắt đầu hành trình chỉ với <span className="text-primary">3 bước</span></h2>
    <p className="landing-intro">Chỉ mất vài phút để biến ý tưởng du lịch thành một kế hoạch hoàn chỉnh.</p>
    <ol className="mt-5 grid gap-6 md:grid-cols-3">
      {steps.map(([title, text], i) => <li key={title} className="relative px-3">
        <StepArt step={i}/>
        {i < 2 && <Flight/>}
        <h3 className="mt-2.5 mb-2 text-base font-bold"><span className="mr-2 rounded-full bg-primary-soft px-2 py-1 text-xs text-primary">0{i+1}</span>{title}</h3>
        <p className="leading-normal text-ink">{text}</p>
      </li>)}
    </ol>
  </section>;
}
