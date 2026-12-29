import Image from "next/image";
import { BrandMark } from "./BrandMark";
import { Flight } from "@/components/landing/Artwork";

const mint = "#abeee7";
const gold = "#ffda86";
const route = "M139 91 Q159 78 186 94 C143 155 157 192 205 243 Q234 299 204 358 Q195 388 159 398 Q109 426 56 407";

function Label({ x, y, title, name, capital = false }: {
  x: number; y: number; title?: string; name: string; capital?: boolean;
}) {
  return <g textAnchor="middle" fontWeight={700} transform={"translate(" + x + " " + y + ")"} className="drop-shadow-[0_1px_3px_#001524]">
    {title && <text y={-17} fontSize="9.5" letterSpacing="1.2" fill={capital ? gold : mint}>{title}</text>}
    <text fill="white" fontSize={title ? 15 : 13}>{name}</text>
  </g>;
}

export function VietnamMap() {
  return <aside className="auth-map relative hidden overflow-hidden text-white md:grid">
    <div className="absolute top-5 left-6 z-10 flex items-center gap-2 text-[23px] font-extrabold tracking-tight">
      <BrandMark className="size-9"/>TravelPlan
    </div>
    <Flight/>
    <div className="map-frame" role="img" aria-label="Bản đồ Việt Nam minh họa, vị trí không dùng để định vị. Hành trình từ Hà Nội qua Hạ Long, Đà Nẵng, Đà Lạt, TP. Hồ Chí Minh đến Phú Quốc. QĐ. Hoàng Sa (VN) và QĐ. Trường Sa (VN).">
      <Image unoptimized src="/images/vietnam-map-meridian.png" alt="" width={1024} height={1536}/>
      <svg viewBox="0 0 360 540" className="absolute inset-0 size-full" aria-hidden="true">
        <g strokeLinecap="round" fill="none">
          <path d={route} stroke="#03283a" strokeWidth="3.5" opacity=".55"/>
          <path d={route} stroke="white" strokeWidth="1.7" strokeDasharray="4 5"/>
          <path d="M139 91l-25 22H92" stroke={gold}/>
          <path d="M186 94l28 17h18M205 243H120M204 358l40-20h12M159 398l-39-45H77" stroke={mint}/>
          <path d="M56 407v-13M279 215v-24M304 437v23" stroke={gold}/>
        </g>
        <g transform="translate(139 91)" fill="#07293b" stroke={gold} strokeWidth={1.3}>
          <circle r={10}/>
          <path fill={gold} stroke="none" d="M0-7 2-2.3 7-2 3 1.4 4.5 6 0 3.3-4.5 6-3 1.4-7-2-2-2.3Z"/>
        </g>
        {[[186,94],[205,243],[204,358],[159,398]].map(([x,y]) => <g key={x}>
          <circle cx={x} cy={y} r={6} fill="#032a3d" stroke={mint} strokeWidth="1.5"/>
          <circle cx={x} cy={y} r={2.8} fill={mint}/>
        </g>)}
        {[[56,407],[279,215],[304,437]].map(([x,y]) => <g key={x} fill={gold}>
          <circle cx={x} cy={y} r={8} opacity=".23"/>
          <circle cx={x} cy={y} r={3.5} stroke="#fff1c3"/>
        </g>)}
        <Label x={60} y={116} title="THỦ ĐÔ" name="Hà Nội" capital/>
        <Label x={278} y={116} title="THÀNH PHỐ" name="Hạ Long"/>
        <Label x={76} y={248} title="THÀNH PHỐ" name="Đà Nẵng"/>
        <Label x={300} y={343} title="THÀNH PHỐ" name="Đà Lạt"/>
        <Label x={83} y={346} name="TP. Hồ Chí Minh"/>
        <Label x={56} y={388} title="ĐẢO" name="Phú Quốc"/>
        <Label x={279} y={183} name="QĐ. Hoàng Sa (VN)"/>
        <Label x={284} y={478} name="QĐ. Trường Sa (VN)"/>
      </svg>
    </div>
    <p className="absolute inset-x-0 bottom-6 text-center text-[17px] font-bold">Cùng lên lịch. <span style={{ color: mint }}>Cùng khám phá.</span></p>
  </aside>;
}
