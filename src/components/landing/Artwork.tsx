import { CalendarDays, MapPin, Users, Camera, Tickets, Globe, ListChecks } from "lucide-react";

export function Flight() {
  return <svg className="flight" viewBox="0 0 190 112" aria-hidden="true">
    <path d="M3 96c62 30 119-43 82-46-30-3-3 74 62-9" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeDasharray="6 7" fill="none"/>
    <path fill="currentColor" d="M121 24 187 2l-25 61-10-26 27-28-32 24zM147 38l4 10-10 8z"/>
  </svg>;
}

export function StepArt({ step }: { step: number }) {
  return <svg aria-hidden="true" viewBox="0 0 200 130" className="mx-auto h-[88px] text-primary" stroke="currentColor"
    strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
    <ellipse cx="100" cy="67" rx="79" ry="57" className="fill-primary-soft stroke-none"/>
    <path d="M17 112h166M17 48h12m-6-6v12m131-31h12m-6-6v12"/>
    {step === 0 ? <>
      <rect x="68" y="13" width="29" height="37" rx="5" fill="white"/>
      <rect x="47" y="35" width="72" height="70" rx="12" className="fill-blue-soft"/>
      <path d="M64 49v40m19-40v40m18-40v40M61 105v6m39-6v6"/>
      <CalendarDays x="95" y="49" width="67" height="67" strokeWidth="1.1" fill="white"/>
      <MapPin x="22" y="52" width="45" height="45" strokeWidth="1.6" className="fill-apricot"/>
    </> : step === 1 ? <>
      <path d="m30 49 42-17 40 15 40-16v62l-40 17-40-15-42 17z" className="fill-seafoam"/>
      <path d="M72 32v63l40 15V47Z" fill="white"/>
      <path strokeDasharray="4 6" d="M43 90q8-29 29-19t54-5"/>
      <MapPin x="52" y="9" width="58" height="58" strokeWidth="1.3" className="fill-apricot"/>
      <rect x="115" y="58" width="52" height="54" rx="6" fill="white"/>
      <ListChecks x="120" y="61" width="42" height="47"/>
    </> : <>
      <Tickets x="109" y="25" width="72" height="72" strokeWidth="1" className="fill-amber-soft"/>
      <Users x="27" y="10" width="103" height="112" strokeWidth=".8" className="fill-blue-soft"/>
      <Camera x="86" y="55" width="70" height="65" strokeWidth="1.2" className="fill-seafoam"/>
      <circle cx="121" cy="91" r="10" fill="white"/>
    </>}
  </svg>;
}

export function HelpArt() {
  return <div aria-hidden="true" className="relative mt-6 hidden h-30 w-44 text-primary lg:block">
    <Globe size={96} strokeWidth={0.8} className="absolute bottom-0 left-3 -rotate-12 rounded-full bg-primary-soft"/>
    <span className="absolute left-20 grid size-11 place-items-center rounded-full bg-primary text-2xl font-bold text-white">?</span>
    <Flight/>
  </div>;
}
