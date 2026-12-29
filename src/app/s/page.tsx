import { notFound } from "next/navigation";

// Không có mã chia sẻ. Dùng cùng giao diện 404 cho liên kết sai hoặc hết hạn.
export default function Page() {
  notFound();
}
