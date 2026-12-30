import { UserRound } from "lucide-react";
import { SafeImage } from "./SafeImage";

export function UserAvatar({ name, src, className = "size-9" }: {
  name: string; src?: string; className?: string;
}) {
  const initials = name.trim().split(/\s+/).slice(-2).map(part => part.charAt(0)).join("").toUpperCase();
  return <SafeImage src={src} alt={name} className={`shrink-0 rounded-full font-bold ${className}`}
    fallback={initials || <UserRound size={18}/>}/>;
}
