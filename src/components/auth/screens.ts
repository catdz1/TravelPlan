import { loginSchema, registerSchema, forgotSchema, resetSchema, completeProfileSchema, verifySchema } from "@/lib/validation/auth";

export const screens = {
  login: ["Đăng nhập", "Tiếp tục lên kế hoạch cho chuyến đi của bạn.", loginSchema],
  register: ["Tạo tài khoản", "Cùng bạn bè lên lịch trình và chia sẻ chi phí.", registerSchema],
  "forgot-password": ["Quên mật khẩu?", "Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.", forgotSchema],
  "reset-password": ["Đặt lại mật khẩu", "Chọn mật khẩu mới cho tài khoản TravelPlan.", resetSchema],
  "complete-profile": ["Bổ sung email", "Tài khoản bạn dùng để đăng nhập chưa cung cấp email. TravelPlan cần email để xác minh và khôi phục tài khoản.", completeProfileSchema],
  "verify-email": ["Xác minh email", "", verifySchema],
} as const;
export type Mode = keyof typeof screens;
export const oauthErrors = new Map([
  ["oauth_not_configured", "Chưa cấu hình đăng nhập bằng nhà cung cấp này. Vui lòng dùng email."],
  ["oauth_state", "Phiên xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại."],
  ["oauth_cancelled", "Bạn đã hủy đăng nhập. Hãy thử lại khi sẵn sàng."],
  ["oauth_failed", "Không thể đăng nhập qua tài khoản liên kết. Vui lòng thử lại."],
  ["email_exists", "Email này đã được đăng ký bằng phương thức khác. Vui lòng đăng nhập bằng mật khẩu hoặc phương thức đã dùng trước đó."],
]);
export const invalidLink = "Liên kết không hợp lệ hoặc đã hết hạn.";
