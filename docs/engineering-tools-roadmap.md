# Kế hoạch công cụ tính toán H871

Lập ngày 2026-12-26, dựa trên file Excel tổng hợp tính toán thiết bị (file gốc không đưa vào repo).

## Đã làm: Ball Screw Calculator (bản đầu)
`frontend/motor-calculator.html` (mục Ball screw), công thức ở `frontend/tools/ball-screw-core.js`. Trang đã đổi tên thành Motor Calculator; phần motor cho belt, pulley và băng tải đã gộp vào cùng trang dưới dạng các mục (2026-12-27).

Đã thêm ngày 2026-12-26: tính chọn linear guide (2 ray × 2 block) trong cùng trang.

Đã thêm ngày 2026-12-26: Pneumatic Calculator (xylanh, giác hút, tay kẹp, đồ gá kẹp, xylanh xoay, lưu lượng cấp khí và phụ kiện), thuộc giai đoạn 3 dưới đây.

## Giai đoạn 1b – hoàn thiện Ball Screw
- Thư viện vít me (THK / HIWIN / TBI) và servo (Mitsubishi / Yaskawa / Panasonic) lấy từ catalog thật.
- Xuất báo cáo tính toán PDF; lưu phương án vào Project trong Supabase.
- So sánh 2–3 phương án; thêm cấu hình ray treo tường, 1 ray; độ cứng và sai số định vị.

## Giai đoạn 2 – phần dùng chung + cơ cấu truyền động
Tách biên dạng chuyển động, chọn servo/hộp số, khung nhập liệu và mô hình 3D thành module chung.
| Thứ tự | Công cụ | Sheet nguồn |
|---|---|---|
| 1 | Timing belt: chu vi, khoảng cách tâm, lực kéo, motor | Bảng tính belt |
| 2 | Băng tải belt / con lăn: công suất, moment, tỉ số truyền | Tính DC btai belt, Tính DC btai roller |
| 3 | Xích và nhông: số mắt, khoảng cách trục, tray | Bảng tính xích, Tính chọn xích theo bước |
| 4 | Bàn xoay index: quán tính, moment | Tổng hợp (moment bàn xoay) |

Sheet băng tải đang tham chiếu file ngoài (`[1]Data`): cần bổ sung bảng dữ liệu đó trước khi chuyển.

## Giai đoạn 3 – khí nén và gắp kẹp
| Công cụ | Sheet nguồn |
|---|---|
| Xylanh khí: lực đẩy/kéo, tiêu thụ khí, động năng cuối hành trình | Tổng hợp |
| Pad hút chân không | Tổng hợp |
| Lực kẹp gripper | Tổng hợp |
| Đẩy vật trên roller | Tổng hợp |

## Giai đoạn 4 – lựa chọn và tra cứu
- Xích nhựa (cable chain): tỉ lệ lấp đầy, bán kính cong, số mắt.
- Robot đơn trục: form yêu cầu và chọn model.
- Tra cứu lỗ bậc bulong (TIEU CHUAN LO BAC).

## Gợi ý mới (chưa có trong Excel)
- Tuổi thọ ổ bi, tính trục và then.
- Lực siết bulong / tải ghép ren.
- Độ võng dầm, khung nhôm định hình.
- Chuỗi kích thước dung sai (tolerance stack-up).
- Nối kết quả thời gian chu kỳ sang Time Chart.

## Lỗi cần rà trong file Excel
1. Sheet tổng hợp, chọn motor (C37): moment tính theo 1200 rpm (5.97 N·m) trong khi motor 750 W/3000 rpm có moment định mức khoảng 2.39 N·m.
2. Tỉ số truyền 5 (C38) với vít lead 10 và 200 mm/s cần motor 6000 rpm, vượt 3000 rpm.
3. Tải trục (C21–C24): cộng toàn bộ trọng lượng cùng với ma sát tính như trục ngang; cần tách theo góc nghiêng.
4. Gia tốc (C22) đang chia cho tỉ số truyền i, không đúng với vận tốc tịnh tiến.
5. Bàn xoay (C71): công thức α = 2θ/t² đúng với cơ cấu xoay khí nén (theo SMC); ghi chú trước đó cho là sai đã được đính chính. Hệ số an toàn 2 (C75) thấp hơn khuyến nghị SMC cho tải quán tính (×10).

## Nguồn tham khảo
- THK, Permissible Rotational Speed: https://www.thk.com/eu/en/products/ball_screw/selection/0007/
- THK, Permissible Axial Load: https://www.thk.com/jp/en/products/ball_screw/selection/0006/
- Oriental Motor, ví dụ chọn motor cho vít me: https://www.orientalmotor.eu/de/tech/calculation/sizing-motor06
- MISUMI, ball screw technical data: https://mx.misumi-ec.com/en/pdf/tech/mech/US2010_fa_p3483_3490.pdf

Đối chiếu: hệ số tốc độ tới hạn (3.4 / 9.7 / 15.1 / 21.9, đã gồm 0.8), buckling (1.2 / 5 / 10 / 19.9, đã gồm 0.5) và DN ≤ 70,000 trong tài liệu MISUMI khớp với công thức trong code. Hai trang THK không hiển thị công thức.
