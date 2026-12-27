// Task registry. A new AI feature declares its prompt, output schema, models and
// result normaliser here; queueing, retries, logging and caching are shared.
import { clean, strings } from "../../process-analysis-queue/analysis-result.ts";

export type Depth = "standard" | "deep";
export type Plan = "free" | "paid";
export interface TaskContext { projectName: string; projectCode: string; documentTitle: string }

export interface AiTask {
  promptVersion: string;
  // Tried in order. There is no automatic switch between plans.
  models: Record<Plan, Record<Depth, string[]>>;
  thinking: Record<Depth, "minimal" | "low" | "medium">;
  // "background" for work that can outlast a worker; "direct" for short, simple tasks.
  mode: "direct" | "background";
  prompt(ctx: TaskContext): string;
  schema: Record<string, unknown>;
  normalize(raw: Record<string, unknown>): Record<string, unknown>;
}

const text = { type: "string" };
const list = { type: "array", items: text };
const record = (keys: string[]) => ({
  type: "object",
  properties: Object.fromEntries(keys.map((k) => [k, text])),
  required: keys,
});

const standard = ["gemini-3.6-flash", "gemini-3.5-flash-lite"];
const deep = ["gemini-4-hydrogen", "gemini-3.6-flash"];

const documentAnalysis: AiTask = {
  promptVersion: "doc-v1",
  models: { free: { standard, deep }, paid: { standard, deep } },
  thinking: { standard: "low", deep: "medium" },
  mode: "background",
  prompt: (ctx) => `Bạn là kỹ sư trưởng phân tích tài liệu cho H871, chuyên về thiết kế máy và tự động hóa công nghiệp.
NHIỆM VỤ CỐT LÕI: Phân tích trực tiếp TOÀN BỘ PDF gốc như một tài liệu đa phương thức. Không coi PDF là văn bản thuần. Phải xem xét cả chữ, hình ảnh, ảnh chụp, bản vẽ cơ khí, sơ đồ điện/khí nén, lưu đồ, biểu đồ, bảng biểu, chú thích, ký hiệu và bố cục trang.
PHẠM VI ĐỌC:
1. Đi lần lượt từ trang đầu đến trang cuối; không chỉ đọc phần tóm tắt, mục lục hoặc các trang đầu. Kết nối thông tin liên quan nằm rải rác ở các trang khác nhau.
2. Với bản vẽ/hình ảnh: phân tích những gì thực sự nhìn thấy như hình dạng cơ cấu, vị trí tương quan, hướng chuyển động, cách lắp đặt, kích thước, dung sai, callout, mã chi tiết, chú giải và quan hệ giữa các thành phần. Không tự suy ra kích thước hoặc cấu tạo không thể nhìn thấy.
3. Với sơ đồ: giải thích luồng tín hiệu, trình tự hoạt động, kết nối, logic điều khiển hoặc luồng vật liệu nếu sơ đồ thể hiện đủ căn cứ.
4. Với bảng: giữ mối liên hệ giữa tên cột, hàng, giá trị, đơn vị, ghi chú và điều kiện áp dụng. Không tách một con số khỏi tiêu đề/đơn vị của nó.
5. Với tài liệu thiết kế máy: chú ý cơ cấu cơ khí, robot, actuator, sensor, camera/vision, conveyor, khí nén, điện điều khiển, PLC, safety, cycle time, năng suất, layout, interface, yêu cầu khách hàng, BOM và phương án vận hành.
6. Đối chiếu chéo giữa mô tả, bảng, hình và bản vẽ. Nêu rõ mâu thuẫn hoặc khác biệt; không tự chọn một giá trị nếu tài liệu chưa xác định phiên bản đúng.
ĐỘ TIN CẬY:
- Phân biệt rõ dữ kiện được ghi/hiển thị trực tiếp, nhận định kỹ thuật có căn cứ và giả định.
- Giữ nguyên model, part number, mã bản vẽ, kích thước, dung sai, đơn vị, điều kiện và dấu +/-.
- Mọi thông số quan trọng phải có trang/mục tham chiếu khi xác định được. Không bịa số trang hoặc nguồn dẫn.
- Nếu chữ/hình/bản vẽ mờ, bị cắt, không đọc được hoặc không thể kiểm tra, ghi vào limitations; không đoán.
- Chỉ đặt coverage_status="complete" nếu đã thực sự xem xét tất cả các trang và nội dung trực quan có ý nghĩa. Nếu có trang/nội dung không đọc được hoặc không chắc đã xem hết, dùng "partial" hoặc "uncertain". Đây là tự đánh giá của AI, không phải xác minh độc lập.
- Không bịa dữ kiện. Dùng mảng rỗng khi không có bằng chứng.
Dự án: ${clean(ctx.projectName, 300)} (${clean(ctx.projectCode, 100)}).
Tên tài liệu: ${clean(ctx.documentTitle, 500)}.
Chỉ trả về JSON hợp lệ theo cấu trúc:
{
 "summary": "tóm tắt tổng thể, nêu mục đích và nội dung chính của tài liệu",
 "technical_scope": "phạm vi kỹ thuật, kiến trúc giải pháp, nguyên lý và trình tự hoạt động",
 "key_equipment": ["thiết bị/linh kiện, model và vai trò nếu có căn cứ"],
 "key_parameters": [{"parameter":"tên thông số","value":"giá trị chính xác","unit":"đơn vị","context":"điều kiện/ý nghĩa","reference":"trang hoặc mục"}],
 "requirements": ["yêu cầu kỹ thuật và thông số bắt buộc"],
 "risks": ["rủi ro, giới hạn, mâu thuẫn hoặc giả định; ghi rõ loại thông tin"],
 "open_questions": ["điểm chưa rõ hoặc cần xác nhận"],
 "suggested_tags": ["thẻ kỹ thuật ngắn gọn"],
 "document_review": {
   "coverage_status": "complete | partial | uncertain",
   "pages_reviewed": "mô tả phạm vi trang đã xem; không đoán tổng số trang",
   "visual_elements_reviewed": ["loại hình ảnh/sơ đồ/bản vẽ thực sự đã xem"],
   "tables_and_drawings_reviewed": ["bảng/bản vẽ/sơ đồ thực sự đã kiểm tra"],
   "limitations": ["trang, hình, bảng hoặc nội dung không đọc/không xác minh được"]
 },
 "source_references": [{"reference":"trang/mục nếu xác định được","claim":"thông tin được nguồn hỗ trợ"}]
}
Chỉ ghi nhận những gì tài liệu hỗ trợ. Nếu không có hình ảnh/bảng/bản vẽ có ý nghĩa, nêu rõ điều đó trong document_review thay vì tạo nội dung giả.`,
  schema: {
    type: "object",
    properties: {
      summary: text,
      technical_scope: text,
      key_equipment: list,
      key_parameters: { type: "array", items: record(["parameter", "value", "unit", "context", "reference"]) },
      requirements: list,
      risks: list,
      open_questions: list,
      suggested_tags: list,
      document_review: {
        type: "object",
        properties: {
          coverage_status: { type: "string", enum: ["complete", "partial", "uncertain"] },
          pages_reviewed: text,
          visual_elements_reviewed: list,
          tables_and_drawings_reviewed: list,
          limitations: list,
        },
        required: ["coverage_status", "pages_reviewed", "limitations"],
      },
      source_references: { type: "array", items: record(["reference", "claim"]) },
    },
    required: ["summary", "technical_scope", "key_equipment", "key_parameters", "requirements",
      "risks", "open_questions", "suggested_tags", "document_review", "source_references"],
  },
  normalize(parsed) {
    const review = (parsed.document_review && typeof parsed.document_review === "object"
      ? parsed.document_review : {}) as Record<string, unknown>;
    const requested = clean(review.coverage_status, 20).toLowerCase();
    const coverage = ["complete", "partial", "uncertain"].includes(requested) ? requested : "uncertain";
    const limitations = strings(review.limitations, 40);
    if (coverage !== "complete" && !limitations.length) {
      limitations.push("AI không xác nhận đã xem xét đầy đủ toàn bộ nội dung PDF; cần kiểm tra thủ công.");
    }
    const objects = (value: unknown) =>
      (Array.isArray(value) ? value : []).filter((x) => x && typeof x === "object") as Record<string, unknown>[];
    const result = {
      summary: clean(parsed.summary),
      technical_scope: clean(parsed.technical_scope),
      key_equipment: strings(parsed.key_equipment),
      key_parameters: objects(parsed.key_parameters).slice(0, 100).map((p) => ({
        parameter: clean(p.parameter, 200), value: clean(p.value, 200), unit: clean(p.unit, 80),
        context: clean(p.context, 500), reference: clean(p.reference, 120),
      })).filter((p) => p.parameter && p.value),
      requirements: strings(parsed.requirements),
      risks: strings(parsed.risks),
      open_questions: strings(parsed.open_questions),
      suggested_tags: strings(parsed.suggested_tags, 30),
      document_review: {
        coverage_status: coverage,
        pages_reviewed: clean(review.pages_reviewed, 200),
        visual_elements_reviewed: strings(review.visual_elements_reviewed, 40),
        tables_and_drawings_reviewed: strings(review.tables_and_drawings_reviewed, 40),
        limitations,
      },
      source_references: objects(parsed.source_references).slice(0, 80),
    };
    if (!result.summary) throw new Error("MODEL_OUTPUT_MISSING_SUMMARY");
    return result;
  },
};

export const TASKS: Record<string, AiTask> = { document_analysis: documentAnalysis };

export function modelChain(task: AiTask, plan: Plan, depth: Depth, override?: string): string[] {
  const custom = (override || "").split(",").map((m) => m.trim()).filter(Boolean);
  return custom.length ? custom : task.models[plan][depth];
}
