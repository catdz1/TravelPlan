import { Suspense } from "react";
import { AuthModal } from "@/components/auth/AuthModal";
import { ArrowDown, ArrowRight } from "lucide-react";
import { AuthLink } from "@/components/auth/AuthLink";
import { Flight } from "@/components/landing/Artwork";
import { Preview } from "@/components/landing/Preview";
import { Features, Steps } from "@/components/landing/Features";
import { Showcases } from "@/components/landing/Showcases";
import { FAQ, Footer } from "@/components/landing/Support";
import "@/components/landing/landing.css";

export default function Home() {
  return <div className="landing bg-white text-base text-navy">
    <section aria-labelledby="hero" className="coast relative isolate pt-14 pb-4 text-center">
      <div className="relative mx-auto max-w-[1200px] px-4">
        <h1 id="hero" className="text-[clamp(50px,4.8vw,74px)] leading-[1.12] font-extrabold tracking-tight max-md:text-4xl">
          Mọi hành trình tuyệt vời<br/>
          <span className="text-primary">đều bắt đầu từ một kế hoạch.</span>
        </h1>
        <Flight/>
        <p className="mx-auto mt-5 max-w-[800px] text-[clamp(20px,1.6vw,25px)] leading-[1.5] font-medium text-ink">
          Cùng bạn bè lên lịch trình, khám phá điểm đến và chia tiền<br className="hidden md:block"/> cho cả chuyến đi ngay trên TravelPlan.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-6">
          <AuthLink href="/register" className="landing-cta w-[300px] bg-primary text-white hover:bg-primary-hover">Bắt đầu miễn phí <ArrowRight/></AuthLink>
          <a href="#features" className="landing-cta w-[260px] border-2 border-primary bg-white hover:bg-primary-soft">Xem tính năng <ArrowDown className="text-primary"/></a>
        </div>
      </div>
      <Preview/>
    </section>
    <Features/>
    <Showcases/>
    <Steps/>
    <FAQ/>
    <section className="bay relative isolate flex min-h-[350px] flex-col items-center justify-center px-6 text-center text-white">
      <h2>Sẵn sàng cho chuyến đi tiếp theo?</h2>
      <p className="mt-5 text-xl">Biến những ý tưởng du lịch thành một hành trình đáng nhớ cùng TravelPlan.</p>
      <AuthLink href="/register" className="landing-cta mt-8 bg-white px-8 text-primary hover:bg-primary-soft">Tạo tài khoản miễn phí <ArrowRight/></AuthLink>
      <Flight/>
    </section>
    <Footer/>
    <Suspense><AuthModal/></Suspense>
  </div>;
}
