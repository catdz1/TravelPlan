export function normalizeSearch(value: string) {
  return value.toLowerCase().replaceAll("đ", "d").normalize("NFD")
    .replace(/\p{M}/gu, "").trim().replace(/\s+/g, " ");
}
