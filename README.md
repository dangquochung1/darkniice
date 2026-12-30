# Dạ Ảnh

Nhân vật hành động 3D chơi trên trình duyệt: cô bé tóc bạc mặc kimono và con quái bóng tối nhiều mắt sau lưng.

## Chạy

Trang là HTML/CSS/JS thuần, không cần build. Chỉ cần một máy chủ tĩnh (mở thẳng `index.html` từ ổ đĩa sẽ bị trình duyệt chặn):

```bash
python3 -m http.server 8080
```

Rồi mở `http://localhost:8080`. Cần trình duyệt có WebGL2 (Chrome, Edge, Firefox, Safari bản mới).

## Phím

| Phím | Dạng thường | Dạ Thân (sau khi bấm H) |
|---|---|---|
| J | **Dạ Thủ**: chuỗi 4 đòn, bàn tay ập tới từ hướng khác nhau mỗi lần | **Ảnh Trảo**: tay áo hóa vuốt, năm mũi xúc tu, xoay người quét tròn |
| K | Nhảy; lần hai đạp lên bàn tay bóng | Nhảy; lần hai bằng cánh quạ, giữ để lượn |
| L | **Ảnh Độn**: giữ để chìm xuống bóng và lướt, nhả để trồi lên | **Hắc Nha**: tan thành bầy quạ, nhả ra thì tụ lại |
| U | **Thiên Quyền**: hai bàn tay từ hai vòng xoáy gom địch ở chỗ đông nhất, nắm đấm trời giáng xuống | **Độc Nhãn**: cái đầu một mắt hiện sau lưng đám đông rồi ngoạm |
| I | **Ảnh Xà**: rắn bóng trồi từ chân, quấn chặt, thè lưỡi rồi cắn | **Vạn Nhãn**: mắt và tay vuốt mọc quanh người, mười con ma trơi cùng bắn tia vào giữa |
| O | **Bách Nhãn Vực**: trăm con mắt chớp ba lần, lần thứ ba thì bóp nát | **Dạ Yến**: sói bóng tối, thú mực, vực mắt và miệng, quỷ sừng nai nổi điên |

W A S D di chuyển. B / N thêm, bớt bù nhìn, hoặc bấm chuột xuống sân để đặt đúng chỗ. Q E, kéo chuột, lăn chuột để xoay và phóng camera. T ảnh chờ, M tắt tiếng, Tab hướng dẫn.

## Cơ chế

- **Dạ Thân**: đánh trúng thì thanh bóng tối đầy dần, đầy thì bấm H. Dùng được 20 giây, bấm H lần nữa để trở lại sớm. Cả thế giới thành tranh mực đen trắng, chỉ chiếc mặt nạ còn màu.
- **Dấu Nhãn**: mỗi đòn gieo một mắt lên mục tiêu, đủ 5 mắt thì bàn tay khổng lồ bóp nát.
- **Thế Thân**: khi lặn, một cái bóng ở lại chỗ cũ 7 giây và đánh theo bạn. Thả phím hướng rồi chạm nhanh L để đổi chỗ với nó.
- **Bỏ hồi chiêu**: ô trong bảng bên phải, để thử chiêu thoải mái và bật Dạ Thân bất cứ lúc nào.

## Mã nguồn

| Thư mục | Nội dung |
|---|---|
| `src/core` | Dựng hình, hậu kỳ, camera, phím, âm thanh |
| `src/world` | Sân đền, tường, cỏ, trời |
| `src/hero` | Xương, IK, dáng, xương lò xo, vật liệu của cô bé |
| `src/skills` | Chiêu thức: `base.js` khung chung, `normal.js` dạng thường, `night.js` dạng H |
| `src/shadow` | Mọi thực thể bóng tối: tay, thân quái, rắn, vòng xoáy, vực mắt, xúc tu, quạ, độc nhãn, sói, thú mực, quỷ sừng nai, đá nhọn và cây khô, khói |
| `src/dummy` | Bù nhìn bất tử |
| `src/title.js` | Bố cục ảnh chờ, đo từ ảnh gốc |
| `models` | Mô hình GLB gốc, mở được bằng Blender |
| `assets` | Những gì trang web tải: mô hình đã nén, texture, phông chữ |
| `tools` | Script tạo mô hình (Python, Blender) |

Sửa file trong `models` xong thì chạy lệnh này để trang web nhận bản mới:

```bash
python3 tools/pack_models.py
```

Muốn chỉnh sát thương, hồi chiêu: `src/skills`. Muốn chỉnh dáng: `src/hero/poses.js`.

## Mô hình được tạo thế nào

Cô bé dựng hoàn toàn bằng code trong `tools/hero`, theo tranh thiết kế dáng chữ A vẽ lại từ ảnh gốc:

| File | Nội dung |
|---|---|
| `joints.py` | Bộ xương và cách chia trọng số dùng chung cho mọi lớp áo |
| `outfit.py` | Haori, tay áo rộng, kimono, obi, váy xếp ly, tất, dép: mặt tham số theo góc và độ cao |
| `head.py` | Mặt, mắt và biểu cảm, kéo về tỉ lệ trẻ con |
| `hair.py` | Từng lọn tóc, bím ba lọn |
| `hand.py` | Bàn tay tạc bằng khối ngầm (SDF) |
| `mask.py` | Mặt nạ cáo: khối SDF, hoa văn vector, hoa, dây, tua rua |
| `paint.py`, `motifs.json` | Texture vẽ bằng nét vector: hoa anh đào, chữ vàng, lá sen |
| `build.py` | Ghép lại, nướng bóng kẽ, xuất `models/hero.glb` và `assets/tex` |

```bash
python tools/hero/build.py AvatarSample_A.vrm
```

```bash
python tools/hero/mask.py models/mask.glb assets/tex/mask.webp
```

```bash
python tools/pack_models.py
```

Cần Python có `bpy numpy scipy pillow skia-python scikit-image fast-simplification trimesh`. File `AvatarSample_A.vrm` là `model.vrm` trong gói npm `@v-idol/vidol-agent-sample-a@1.0.0`.

Sói, đầu thú mực, đầu độc nhãn và thân quỷ sừng nai tạc bằng SDF trong `tools/make_beasts.py`:

```bash
python tools/make_beasts.py models
```

Bàn tay quái, thân quái, rắn, quạ, xúc tu và bù nhìn cũng tạc bằng code, trong `tools` và `src`.

## Nguồn sử dụng

| Thành phần | Nguồn | Giấy phép |
|---|---|---|
| Lưới mặt, mắt và biểu cảm gốc | AvatarSample_A của VRoid Project (pixiv) | Cho sửa, phân phối lại, dùng thương mại, không bắt ghi nguồn |
| Thư viện dựng hình `core.py`, `canvas.py`, `ao.py` | Dự án Nữ kiếm sĩ 3D của cùng chủ kho | Của chủ kho |
| Tranh thiết kế dáng chữ A | Vẽ lại từ ảnh gốc bằng FLUX.2 klein 4B | Apache 2.0 |
| three.js | https://threejs.org | MIT |
| Be Vietnam Pro, Charm | Google Fonts | SIL Open Font License 1.1 |

Ảnh gốc do người dùng cung cấp, bản quyền ý tưởng thuộc về họa sĩ của nó.
