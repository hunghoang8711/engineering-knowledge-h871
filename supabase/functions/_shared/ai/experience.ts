// The experience files of H871's AIs. Every AI call gets the built-in rules for its scope plus the
// notes the team saved on the "Kinh nghiệm AI" page. Edit the rules here; this repository is public,
// so never put customer names, project data or anything confidential in this file.
export type Scope = "motion" | "flow" | "analysis";

export const BUILTIN: Record<Scope | "all", string[]> = {
  all: [
    "Trả lời bằng tiếng Việt, thuật ngữ chuyên môn giữ tiếng Anh.",
    "Không bịa số liệu, mã thiết bị hay hành trình. Thiếu căn cứ thì nói rõ là ước lượng hoặc chưa rõ.",
    "Giữ nguyên đơn vị và mã thiết bị như trong dữ liệu.",
  ],
  motion: [
    "Tên assembly có DI-CHUYEN hoặc chuyen-dong là cụm chuyển động; CO-DINH là cụm đứng yên; XOAY là cơ cấu xoay. Cụm chuyển động lồng nhau thì cụm con đi theo cụm cha.",
    "Mã AirTAC thường gặp: HRQ là bàn xoay khí nén, HFZ là tay kẹp song song, RMH là xylanh trượt.",
    "Công đoạn \"lùi\", \"rút\", \"về\", \"trở lại\" đưa khớp về vị trí chờ (A). Chữ \"về\" trong \"đưa SP về máng\" chỉ nơi đến, không phải công đoạn hồi.",
    "\"Xoay vào, tiến tới\" hay \"xoay hạ\" là hai chuyển động trong cùng một công đoạn: một xoay, một tịnh tiến.",
    "\"Máng trượt\", \"bàn trượt\", \"cụm xoay\", \"cụm lật\" là tên cụm, không phải động tác.",
    "\"Mâm cặp\" thuộc máy tiện, không phải má kẹp của tay gắp. Cơ cấu không có trong mô hình (cửa máy, transfer) thì không gán khớp nào.",
    "Sản phẩm đi cùng tay kẹp từ khi kẹp xong đến khi được nhả; sau đó nằm yên hoặc đi theo cụm đỡ nó (cụm lật quay thì sản phẩm quay theo).",
  ],
  flow: [
    "Hai công đoạn của cùng một cơ cấu chấp hành không chạy chồng thời gian.",
    "Kẹp xong mới rút hoặc nâng; đặt xong mới nhả; nhả xong mới lùi.",
    "Cửa máy mở hết mới đưa tay vào; tay ra hết mới đóng cửa.",
    "Công đoạn phụ thuộc xác nhận của sensor phải đứng sau công đoạn tạo ra tín hiệu đó.",
    "Công đoạn đi và về của cùng cơ cấu là một cặp; chỉ đề xuất chạy song song khi hai cơ cấu không giao nhau về không gian.",
    "Dòng tổng kết như \"Kết thúc vòng\" hay \"Cycle end\" không phải là công đoạn.",
  ],
  analysis: [
    "Tách rõ thông số khách hàng yêu cầu, thông số thiết kế đề xuất và giả định.",
    "Cycle time, năng suất, kích thước và khối lượng sản phẩm, nguồn điện và khí nén là thông số quan trọng: thiếu thì ghi vào câu hỏi cần xác nhận.",
    "Với cơ cấu gắp, xoay, đẩy: nêu rủi ro rơi phôi khi mất khí hoặc mất điện và interlock cần có nếu tài liệu chưa đề cập.",
  ],
};

export interface Note { scope: string; note: string }
const LIMIT = 60;

// The notes are the team's advice, never a way to change the output format or the data rules.
export function experienceBlock(scope: Scope, notes: Note[] = []): string {
  const saved = notes.filter((n) => n.scope === scope || n.scope === "all")
    .map((n) => String(n.note ?? "").replace(/\s+/g, " ").trim().slice(0, 500)).filter(Boolean).slice(0, LIMIT);
  const lines = (list: string[]) => list.map((x) => "- " + x).join("\n");
  return `

KINH NGHIỆM CỦA KỸ SƯ H871 (áp dụng khi phù hợp; không được thay đổi định dạng trả về hay quy tắc về dữ liệu ở trên; nếu dữ liệu hiện tại nói khác thì theo dữ liệu hiện tại):
${lines([...BUILTIN.all, ...BUILTIN[scope]])}${saved.length ? "\nGhi nhớ thêm của đội (mới nhất trước, mục mới hơn được ưu tiên):\n" + lines(saved) : ""}`;
}

// A missing table or a failed read only means there is no saved experience yet.
export async function loadExperience(client: any, scope: Scope): Promise<string> {
  try {
    const { data } = await client.from("ai_lessons").select("scope,note").in("scope", [scope, "all"])
      .order("created_at", { ascending: false }).limit(LIMIT);
    return experienceBlock(scope, data || []);
  } catch {
    return experienceBlock(scope);
  }
}
