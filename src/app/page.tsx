import Link from "next/link";
import { ArrowRight, Map, Wallet, Users, Share2, ShieldCheck } from "lucide-react";
import { Logo, AccountLinks } from "@/components/layout/LandingHeader";
import { SafeImage } from "@/components/ui/SafeImage";

const features = [
  [Map, "Lịch trình theo ngày", "Xếp các điểm đến theo thứ tự bạn muốn và xem đường đi trên bản đồ."],
  [Wallet, "Ngân sách và chia tiền", "Ghi khoản chi, theo dõi ngân sách và tự động tính số tiền mỗi người cần trả."],
  [Users, "Cùng lên kế hoạch", "Chủ chuyến mời bạn bè qua email và cấp quyền Biên tập hoặc Chỉ xem."],
  [Share2, "Chia sẻ và xuất tệp", "Gửi liên kết công khai chỉ đọc, lưu lịch dưới dạng .ics, tải CSV hoặc in PDF."],
] as const;

const steps = ["Tạo tài khoản và chuyến đi mới", "Chọn địa điểm và sắp xếp lịch trình", "Mời bạn bè và theo dõi chi tiêu"];

export default function Home() {
  return <>
    <div className="mx-auto max-w-7xl space-y-14 px-6 py-12">
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <p className="mb-5 font-semibold text-primary">Du lịch cùng bạn bè</p>
          <h1 className="text-4xl leading-tight font-bold tracking-tight text-balance lg:text-5xl">
            Chung một lịch trình,<br/><span className="text-primary">rõ từng khoản chi</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-muted">Cùng chọn nơi muốn đến, sắp xếp từng ngày và chia tiền ngay trên TravelPlan. Cả nhóm luôn biết đi đâu và ai đã trả gì.</p>
          <div className="mt-7 flex items-center gap-6">
            <Link className="primary-link h-12 px-6" href="/register">Bắt đầu ngay <ArrowRight size={18}/></Link>
            <Link className="font-semibold text-primary hover:underline" href="/login">Đăng nhập</Link>
          </div>
        </div>
        <SafeImage src="/images/trips/hoi-an.jpg" alt="Phong cảnh Hội An" className="aspect-[3/2] w-full rounded-2xl"/>
      </section>
      <section>
        <h2 className="mb-6 text-2xl font-bold">Mọi thứ cho chuyến đi chung</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(([Icon, title, description]) => <article key={title} className="rounded-2xl border border-border bg-card p-5">
            <span className="mb-4 grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Icon size={20}/></span>
            <h3 className="text-base font-semibold">{title}</h3>
            <p className="mt-2 leading-6 text-muted">{description}</p>
          </article>)}
        </div>
      </section>
      <section>
        <h2 className="mb-6 text-2xl font-bold">Lên kế hoạch trong 3 bước</h2>
        <ol className="grid gap-6 lg:grid-cols-3">
          {steps.map((step, index) => <li key={step} className="flex items-center gap-4 font-semibold">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-soft text-primary">{index + 1}</span>{step}
          </li>)}
        </ol>
      </section>
      <section className="flex items-start gap-4 rounded-2xl bg-primary-soft p-7">
        <ShieldCheck size={20} className="mt-1 shrink-0 text-primary"/>
        <div><h2 className="text-lg font-semibold">Bạn quyết định ai được xem và chỉnh sửa</h2>
          <p className="mt-2 max-w-3xl leading-6">Dữ liệu được lưu an toàn trong tài khoản cá nhân. Khi bạn chia sẻ lịch trình công khai, TravelPlan tự động ẩn chi phí, ghi chú và email thành viên.</p>
        </div>
      </section>
      <section className="flex flex-wrap items-center justify-between gap-5">
        <h2 className="text-2xl font-bold">Sẵn sàng cho chuyến đi tiếp theo?</h2>
        <Link className="primary-link" href="/register">Tạo tài khoản <ArrowRight size={17}/></Link>
      </section>
    </div>
    <footer className="border-t border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-6 px-6 py-8">
        <Logo/><p className="mr-auto text-muted">Lập lịch trình và chia chi phí cho cả nhóm.</p><AccountLinks/>
      </div>
    </footer>
  </>;
}
