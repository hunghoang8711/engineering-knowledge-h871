# AI gateway – triển khai và vận hành

Luồng: trình duyệt → `ai-gateway` (kiểm tra quyền, xếp hàng) → `ai-worker` (gọi Gemini) → bảng `project_ai_analyses`.

## Triển khai (theo đúng thứ tự)
1. Merge nhánh `claude/ai-gateway-backend` vào `main`.
2. Supabase SQL Editor: chạy `supabase/migrations/0015_ai_gateway.sql`.
3. GitHub → Actions → "H871 deploy Supabase Edge Functions" → chọn `ai-gateway`.
4. SQL Editor: tạo 2 Vault secret và chạy `supabase/operations/schedule-ai-worker.sql`. Bắt buộc: nếu thiếu, job cần thử lại sẽ nằm chờ.
5. Merge nhánh `claude/ai-gateway-frontend` vào `main`.
6. Thử với 3–5 PDF không mật.

## Secrets (Edge Functions)
Dùng lại: `GEMINI_API_KEY`, `H871_QUEUE_WORKER_SECRET`, `H871_GEMINI_DATA_PROCESSING_APPROVED`.
Tuỳ chọn: `H871_AI_MODE=background` (mặc định theo từng tác vụ trong `tasks.ts`; phân tích tài liệu chạy background), `H871_AI_MODELS_STANDARD`, `H871_AI_MODELS_DEEP` (danh sách cách nhau bằng dấu phẩy), `H871_AI_PLAN=paid`.
`GEMINI_MODEL` cũ không còn được luồng mới sử dụng.

## Gói trả phí
Bật billing trong Google AI Studio rồi đặt `H871_AI_PLAN=paid`. Hệ thống không tự bật billing. Danh sách model trả phí hiện giống gói free; sửa trong `_shared/ai/tasks.ts`.

## Đo tốc độ và lỗi
    select model, mode, outcome, count(*), round(avg(latency_ms)/1000.0,1) as sec
    from ai_usage_events group by 1,2,3 order by 1,2,3;

## Thêm tính năng AI mới
Khai báo trong `supabase/functions/_shared/ai/tasks.ts`. Hiện gateway và worker mới nhận đầu vào là một PDF của dự án; tác vụ chỉ có chữ cần bổ sung phần nạp dữ liệu.

## Quay lại bản cũ
Revert commit frontend. Hàm và bảng của hàng đợi cũ (0007–0009) không bị thay đổi.
