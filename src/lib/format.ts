const money = new Intl.NumberFormat("vi-VN");
const decimal = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export const formatCurrency = (n: number) => money.format(n) + " đ";
export const formatPercent = (n: number) => decimal.format(n) + "%";
export const formatDistance = (km: number) => km < 1 ? money.format(Math.round(km * 1000)) + " m" : decimal.format(km) + " km";

export function formatDayTitle(number: number, title: string) {
  const label = "Ngày " + number;
  const name = title.trim();
  return !name || name === label ? label : label + " — " + name;
}

export function formatDate(iso: string, short = false) {
  const [year, month, day] = iso.split("-");
  return [day, month, ...(short ? [] : [year])].join("/");
}

export function formatTime(time: string) {
  return time.split(":").slice(0, 2).map(part => part.padStart(2, "0")).join(":");
}

export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && hours + " giờ", (rest || !hours) && rest + " phút"].filter(Boolean).join(" ");
}
