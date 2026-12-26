# Stitchback · 里针

Stitchback is a small offline editor for grid-based hitomezashi sashiko. Lay out the face stitches, turn the cloth over and see where the thread travels between holes. Compare how often you would have to start a new thread and how much thread you would use.

[**Download the portable ZIP**](https://github.com/lx482422-pixel/stitchback/releases/download/v1.1.1/Stitchback-1.1.1.zip) · [MIT License](LICENSE) · [中文说明](README.md)

Extract the ZIP, then open **打开里针.html** in Edge or Chrome. The interface is in Simplified Chinese. The app runs from one local file and works offline. No sign-in or file upload is required.

![Blue and ivory stitch pattern with rust and turquoise highlights](docs/evidence/studio.jpg)

## A 12-stitch experiment

Select **十二针练习** at the top. On smaller screens, select the question mark, then **试做十二针**. The exercise has its own temporary workspace, so you can explore without changing the original draft.

1. The three highlighted floats on the back are 15 mm long. Select **改为 10 mm** to limit each float to 10 mm. The breaks increase the number of thread lengths from three to six.
2. Select **试用折返** to return along adjacent rows. The same twelve front stitches now use two thread lengths, with no float longer than 5 mm.
3. Select **试着跟绣** to step through the stitches. Select **退出练习** to return to your project. Save a separate file before leaving if you want to keep the exercise.

## Controls

| Label | What it does |
| --- | --- |
| 图样 / 新建空白 | Pick a pattern or start with blank cloth. |
| 下针 / 拆线 | Choose a thread dot and select two neighbouring holes. Drag horizontally, vertically or diagonally for running stitches. Use the eraser to remove stitches. |
| 正面 / 背面 | Flip between the front and the horizontally mirrored back. Pinch to zoom, or use the scroll wheel. |
| 走线 / 跨度上限 | Compare routes and set the maximum float length in millimetres. |
| 逐行独立 / 相邻折返 | Use separate rows or allow turns between neighbouring rows of the same colour. |
| 在此分线 / 恢复连接 | Select a back float and split it into two thread runs, or restore it. |
| 跟绣 / 完成这一针 | On the front, come up at the orange point and down at the dark point. Mark one stitch complete. Rows and columns start at 1 in the top left of the front view. |
| 保存 / 打开 | Download or open a `.stitchback.json` project, including progress. The browser only keeps a single recent draft. Save before moving the HTML file or changing devices. |
| 导出图纸 | Export A4 templates, a grouped cutting list, a PNG, an SVG or a stitch-by-stitch CSV. |

## Try a coaster

The ZIP includes an [editable coaster](示例/晴窗杯垫.stitchback.json), [transfer pattern](示例/晴窗杯垫-原寸纸样.pdf) and [cutting list](示例/晴窗杯垫-裁线单.pdf). The pattern spans 85 × 85 mm, excluding seam allowance. Print the first page on A4 at **100% actual size**. Check that the calibration line measures 50 mm. The second page is a colour reference.

Thread estimates use straight-line distances plus the allowance at both ends of each run. Fabric thickness, tension and finishing technique may change actual consumption. Try one length before cutting a batch. This release was tested in desktop browsers with simulated touch and digital print checks. It has not been tested on a physical phone, printer or sewn sample.

## License

Stitchback's code, documentation and original examples are available under the [MIT License](LICENSE). You may use, modify and redistribute them, including commercially. Keep the copyright and permission notices in copies or substantial portions of the software. You can keep your changes private.

The license places no publishing requirement on your own patterns. Third-party development and testing tools retain their own licenses. The ZIP includes `LICENSE`, and the standalone HTML carries the full notice under **? → 开源许可**.
