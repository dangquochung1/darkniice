# Dạ Ảnh

Nhân vật hành động 3D chơi trên trình duyệt. Cô bé tóc bạc mặc kimono không đánh; con quái nhiều mắt đứng sau lưng cô bé mới đánh.

## Chạy

Trang là HTML/CSS/JS thuần, không cần build. Chỉ cần một máy chủ tĩnh (mở thẳng `index.html` từ ổ đĩa sẽ bị trình duyệt chặn):

```bash
python3 -m http.server 8080
```

Rồi mở `http://localhost:8080`. Cần trình duyệt có WebGL2 (Chrome, Edge, Firefox, Safari bản mới).

## Phím

| Phím | Tác dụng |
|---|---|
| W A S D | Di chuyển |
| J | **Dạ Thủ**: chuỗi 4 đòn, bàn tay ập tới từ hướng khác nhau mỗi lần. Bấm trên không để ép xuống đất |
| K | Nhảy; bấm lần nữa để đạp lên bàn tay bóng |
| L | **Ảnh Độn**: lướt và để lại Thế Thân. Thả phím hướng rồi bấm L để đổi chỗ với nó |
| U | **Phược Ảnh**: tay trồi lên từ bóng của mục tiêu, giữ chặt cả nhóm |
| I | **Bách Nhãn**: gần tường thì quái chui ra từ tường, xa tường thì ra từ con quái sau lưng |
| O | **Dạ Thực**: con quái hiện nguyên hình và nuốt trọn |
| H | Đeo mặt nạ cáo khi thanh bóng tối đầy: quái nhập xác 12 giây |
| B / N | Thêm / bớt bù nhìn. Bấm chuột xuống sân để đặt đúng chỗ |
| Q E, kéo chuột, lăn chuột | Xoay và phóng camera |
| T, M, Tab | Ảnh chờ, tắt tiếng, hướng dẫn |

## Cơ chế

- **Dấu Nhãn**: mỗi đòn gieo một mắt lên mục tiêu, đủ 5 mắt thì bàn tay khổng lồ bóp nát.
- **Thế Thân**: bản sao bóng lặp lại đòn của bạn với độ trễ nhỏ, 7 giây.
- **Quỷ Ý**: tâm trạng quái (Đói, Tò mò, Cuồng) đổi sau mỗi chiêu và làm U, I ra đòn khác. Góc trên bên trái báo trước lượt tới.
- **Mặt nạ cáo**: J thành vuốt khổng lồ, hồi chiêu nhanh gấp đôi.

## Mã nguồn

| Thư mục | Nội dung |
|---|---|
| `src/core` | Dựng hình, hậu kỳ, camera, phím, âm thanh |
| `src/world` | Sân đền, tường, cỏ, trời |
| `src/hero` | Xương, IK, dáng, xương lò xo, chiêu thức |
| `src/shadow` | Bàn tay, thân quái, mắt, khói, hiệu ứng |
| `src/dummy` | Bù nhìn bất tử |
| `src/title.js` | Bố cục ảnh chờ, đo từ ảnh gốc |
| `models` | Mô hình GLB gốc, mở được bằng Blender |
| `assets` | Những gì trang web tải: mô hình đã nén, texture, phông chữ |
| `tools` | Script tạo mô hình (Python, Blender) |

Sửa file trong `models` xong thì chạy lệnh này để trang web nhận bản mới:

```bash
python3 tools/pack_models.py
```

Muốn chỉnh sát thương, hồi chiêu: `src/hero/skills.js`. Muốn chỉnh dáng: `src/hero/poses.js`.

## Mô hình được tạo thế nào

Cô bé dựng hoàn toàn bằng code trong `tools/hero`, theo tranh thiết kế dáng chữ A vẽ lại từ ảnh gốc:

| File | Nội dung |
|---|---|
| `joints.py` | Bộ xương và cách chia trọng số dùng chung cho mọi lớp áo |
| `outfit.py` | Haori, tay áo rộng, kimono, obi, váy xếp ly, tất, dép: mặt tham số theo góc và độ cao |
| `head.py` | Mặt, mắt và biểu cảm, kéo về tỉ lệ trẻ con |
| `hair.py` | Từng lọn tóc, bím ba lọn |
| `hand.py` | Bàn tay tạc bằng khối ngầm (SDF) |
| `paint.py`, `motifs.json` | Texture vẽ bằng nét vector: hoa anh đào, chữ vàng, lá sen |
| `build.py` | Ghép lại, nướng bóng kẽ, xuất `models/hero.glb` và `assets/tex` |

```bash
python tools/hero/build.py AvatarSample_A.vrm
```

```bash
python tools/pack_models.py
```

Cần Python có `bpy numpy scipy pillow skia-python scikit-image fast-simplification`. File `AvatarSample_A.vrm` là `model.vrm` trong gói npm `@v-idol/vidol-agent-sample-a@1.0.0`.

Bàn tay quái, thân quái, mặt nạ và bù nhìn cũng tạc bằng code, trong `tools` và `src`.

## Nguồn sử dụng

| Thành phần | Nguồn | Giấy phép |
|---|---|---|
| Lưới mặt, mắt và biểu cảm gốc | AvatarSample_A của VRoid Project (pixiv) | Cho sửa, phân phối lại, dùng thương mại, không bắt ghi nguồn |
| Thư viện dựng hình `core.py`, `canvas.py`, `ao.py` | Dự án Nữ kiếm sĩ 3D của cùng chủ kho | Của chủ kho |
| Tranh thiết kế dáng chữ A | Vẽ lại từ ảnh gốc bằng FLUX.2 klein 4B | Apache 2.0 |
| three.js | https://threejs.org | MIT |
| Be Vietnam Pro, Charm | Google Fonts | SIL Open Font License 1.1 |

Ảnh gốc do người dùng cung cấp, bản quyền ý tưởng thuộc về họa sĩ của nó.
