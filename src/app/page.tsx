import { Suspense } from "react";
import { cookies } from "next/headers";
import { refreshHint } from "@/server/auth/session";
import { AuthModal } from "@/components/auth/AuthModal";
import { ArrowDown, ArrowRight } from "lucide-react";
import { AuthLink } from "@/components/auth/AuthLink";
import { Flight } from "@/components/landing/Artwork";
import { Preview } from "@/components/landing/Preview";
import { Features, Steps } from "@/components/landing/Features";
import { Showcases } from "@/components/landing/Showcases";
import { FAQ, Footer } from "@/components/landing/Support";
import "@/components/landing/landing.css";

async function HomeAuth() {
  const jar = await cookies();
  return <AuthModal restoreSession={jar.get(refreshHint)?.value === "1"}/>;
}

export default function Home() {
  return <div className="landing bg-white text-base text-navy">
    <section aria-labelledby="hero" className="coast relative isolate pt-8 pb-2 text-center sm:pt-9">
      <div className="relative mx-auto max-w-[864px] px-4">
        <h1 id="hero" className="text-[clamp(44px,3.1vw,46px)] leading-[1.15] font-extrabold tracking-tight max-md:text-[clamp(30px,6vw,38px)]">
          Mọi hành trình tuyệt vời<br/>
          <span className="inline-block text-primary">đều bắt đầu từ một kế hoạch.</span>
        </h1>
        <Flight/>
        <p className="mx-auto mt-3 max-w-[540px] text-[15px] sm:text-[14.5px] leading-[1.5] font-medium text-balance text-ink">
          Cùng bạn bè lên lịch trình, khám phá điểm đến và chia tiền<br className="hidden md:block"/> cho cả chuyến đi ngay trên TravelPlan.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3 sm:gap-4">
          <AuthLink href="/register" className="landing-cta w-56 bg-primary sm:w-[200px] text-white hover:bg-primary-hover">Bắt đầu miễn phí <ArrowRight/></AuthLink>
          <a href="#features" className="landing-cta w-56 border-2 border-primary bg-white hover:bg-primary-soft sm:w-44">Xem tính năng <ArrowDown className="text-primary"/></a>
        </div>
      </div>
      <Preview/>
    </section>
    <Features/>
    <Showcases/>
    <Steps/>
    <FAQ/>
    <section className="bay relative isolate flex min-h-60 flex-col items-center justify-center px-6 text-center text-white">
      <h2>Sẵn sàng cho chuyến đi tiếp theo?</h2>
      <p className="mt-3 text-sm">Biến những ý tưởng du lịch thành một hành trình đáng nhớ cùng TravelPlan.</p>
      <AuthLink href="/register" className="landing-cta mt-5 bg-white px-5 text-primary hover:bg-primary-soft">Tạo tài khoản miễn phí <ArrowRight/></AuthLink>
      <Flight/>
    </section>
    <Footer/>
    <Suspense><HomeAuth/></Suspense>
  </div>;
}
