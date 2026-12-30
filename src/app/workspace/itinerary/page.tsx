"use client";

import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { Flight, StepArt } from "@/components/landing/Artwork";
import { useAuth } from "@/components/providers/AuthProvider";
import { SafeImage } from "@/components/ui/SafeImage";
import { Inspiration } from "@/features/workspace/Inspiration";
import { VerificationNotice } from "@/features/workspace/VerificationNotice";

const steps = [
  { art: 1, title: "Chọn điểm đến", text: "Tìm và lưu những nơi bạn muốn đi." },
  { art: 0, title: "Lên lịch trình", text: "Sắp xếp các điểm đến theo ngày." },
  { art: 2, title: "Mời bạn bè", text: "Chia sẻ chuyến đi và đồng hành cùng nhau." },
];

export default function Welcome() {
  const { user } = useAuth();
  return <div className="workspace-shell space-y-4 py-5 text-navy">
    <section className="relative isolate overflow-hidden rounded-2xl bg-primary-soft px-5 py-6 sm:px-9 lg:px-12 lg:py-[clamp(20px,10vh-52px,40px)]">
      <SafeImage src="/images/workspace/welcome-hero.webp" alt="" className="absolute! inset-y-0 right-0 -z-20 w-full sm:w-[78%]"/>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-r from-primary-soft via-primary-soft/80 to-transparent sm:from-25% sm:via-primary-soft/85 sm:via-37% sm:to-64%"/>
      <div className="absolute top-[16%] left-[41%] hidden w-[12%] text-primary/80 lg:block [&>svg]:static [&>svg]:w-full [&>svg]:text-current">
        <Flight/>
      </div>
      <p className="max-w-sm truncate text-base font-semibold text-primary">Xin chào, {user?.name}!</p>
      <h1 className="mt-2 text-[32px] leading-[1.14] font-extrabold tracking-tight sm:text-[clamp(36px,3.1vw,44px)]">
        Bạn muốn đi đâu <br/><span className="text-primary">tiếp theo?</span>
      </h1>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link className="primary-link h-11 sm:h-10" href="/trips/new"><Plus size={18}/>Tạo chuyến đi đầu tiên</Link>
        <Link className="secondary-link h-11 sm:h-10" href="/workspace/explore">Khám phá địa điểm<ArrowRight size={16}/></Link>
      </div>
    </section>
    <VerificationNotice/>
    <ol aria-label="Ba bước lên kế hoạch" className="grid divide-y divide-border/70 rounded-2xl border border-border/80 bg-card px-4 md:grid-cols-3 md:divide-x md:divide-y-0 md:px-0 md:py-4">
      {steps.map(({ art, title, text }, index) => <li key={title}
        className="flex items-center gap-3 py-3 md:px-3 md:py-0 xl:gap-3 xl:px-5 2xl:gap-4 2xl:px-6">
        <div className="shrink-0 [&>svg]:h-14 md:max-lg:[&>svg]:h-10 xl:[&>svg]:h-16"><StepArt step={art}/></div>
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold">
            <span className="text-sm font-extrabold text-primary">0{index + 1}</span>{title}
          </h2>
          <p className="mt-1 text-[13px] leading-5 text-ink">{text}</p>
        </div>
      </li>)}
    </ol>
    <Inspiration/>
  </div>;
}
