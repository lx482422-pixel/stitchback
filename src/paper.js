import { threadLines } from './routing.js'
import { vectors as DIRECTIONS } from './patterns.js'
import { cutList } from './cuts.js'

// All drawing and imposition coordinates use mm, measured from the top left.
const INK = '#1a2a3e', RED = '#bd4b2d', MUTED = '#4f6276', RULE = '#bec9d2';
const number = n => +n.toFixed(5);
const length = n => String(+n.toFixed(1));
const hex = (value, fallback = INK) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
const rgb = color => hex(color).slice(1).match(/../g).map(x => number(parseInt(x, 16) / 255)).join(' ');

// Balance all pages, including the duplicate cells. Neighbours share at least
// 4 mm on either side of a common grid line, so no stitches are cut in half.
function spans(cells, available, pitch, pad) {
  const capacity = Math.floor(available / pitch);
  const count = Math.max(1, Math.ceil((cells - 2 * pad) / (capacity - 2 * pad)));
  const total = cells + 2 * pad * (count - 1);
  const cut = i => Math.round(i * total / count);
  return Array.from({ length: count }, (_, i) => [
    cut(i) - 2 * pad * i, cut(i + 1) - 2 * pad * i
  ]);
}

export function paperLayout({ cols, rows, pitch }) {
  if (![cols, rows].every(n => Number.isInteger(n) && n >= 4 && n <= 48) ||
      !Number.isFinite(pitch) || !Number.isInteger(pitch * 2) || pitch < 2 || pitch > 8) {
    throw new RangeError('请检查图样格数与格距。');
  }
  const pad = Math.ceil(4 / pitch);
  function arrange(width, height) {
    // Allow single sheets to use the space otherwise needed for registration
    // marks. A horizontal join needs marks above and below, and vice versa.
    const single = cols * pitch <= width - 22 && rows * pitch <= height - 60;
    const markSides = !single && rows * pitch > height - 66;
    const markEnds = !single && cols * pitch > width - 30;
    const xs = spans(cols, width - (markSides ? 30 : 22), pitch, pad);
    const ys = spans(rows, height - (markEnds ? 66 : 60), pitch, pad);
    const pages = ys.flatMap(([y0, y1], row) => xs.map(([x0, x1], col) => ({
      row, col, id: String.fromCharCode(65 + row) + (col + 1), x0, y0, x1, y1,
      left: (width - (x1 - x0) * pitch) / 2, top: (height - (y1 - y0) * pitch) / 2
    })));
    return {
      width, height, across: xs.length, down: ys.length, pad, pages,
      totalPages: pages.length + 1
    };
  }
  const portrait = arrange(210, 297), landscape = arrange(297, 210);
  return landscape.totalPages < portrait.totalPages ||
    (landscape.totalPages === portrait.totalPages && cols > rows) ? landscape : portrait;
}

// Small self-contained PDF writer. The only image data are local Canvas labels.
// All marks, dots, ruler ticks, stitches and previews are vector paths.
const blob = parts => new Blob(parts);
class Pdf {
  objects = [null, null]; // 1 = Catalog, 2 = Pages
  pageIds = [];

  add(object) {
    return this.objects.push(object);
  }

  async stream(keys, data) {
    let bytes = blob([data]);
    if (typeof CompressionStream !== 'undefined') {
      const zipped = bytes.stream().pipeThrough(new CompressionStream('deflate'));
      bytes = await new Response(zipped).blob();
      keys += ' /Filter /FlateDecode';
    }
    return this.add(blob([`<<${keys} /Length ${bytes.size}>>\nstream\n`, bytes, '\nendstream']));
  }

  async page({ width, height }, draw) {
    const scale = 72 / 25.4, w = number(width * scale), h = number(height * scale);
    const paths = [`q ${scale} 0 0 -${scale} 0 ${h} cm 1 J 1 j`];
    const resources = [];
    const band = async (y, size, paint) => {
      const density = 12; // 304.8 dpi
      const canvas = document.createElement('canvas');
      canvas.width = (width - 20) * density;
      canvas.height = Math.round(size * density);
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.scale(density, density);
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, size);
      ctx.translate(-10, -y);
      paint(labelTools(ctx));
      const { width: iw, height: ih } = canvas;
      const rgba = ctx.getImageData(0, 0, iw, ih).data;
      canvas.width = 0;
      const data = new Uint8Array(iw * ih * 3);
      for (let i = 0, j = 0; i < rgba.length; i += 4) {
        data[j++] = rgba[i]; data[j++] = rgba[i + 1]; data[j++] = rgba[i + 2];
      }
      const id = await this.stream(` /Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /ColorSpace /DeviceRGB /BitsPerComponent 8`, data);
      resources.push(`/L${id} ${id} 0 R`);
      paths.push(`q ${width - 20} 0 0 -${size} 10 ${y + size} cm /L${id} Do Q`);
    };
    await draw(paths, band);
    const content = await this.stream('', paths.join('\n') + '\nQ');
    this.pageIds.push(this.add(blob([`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << ${resources.join(' ')} >> >> /Contents ${content} 0 R >>`])));
  }

  finish() {
    this.objects[0] = blob(['<< /Type /Catalog /Pages 2 0 R >>']);
    this.objects[1] = blob([`<< /Type /Pages /Count ${this.pageIds.length} /Kids [${this.pageIds.map(id => id + ' 0 R').join(' ')}] >>`]);
    const parts = [blob(['%PDF-1.5\n%âãÏÓ\n'])];
    let offset = parts[0].size;
    let xref = `xref\n0 ${this.objects.length + 1}\n0000000000 65535 f \n`;
    this.objects.forEach((body, i) => {
      xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
      const object = blob([`${i + 1} 0 obj\n`, body, '\nendobj\n']);
      parts.push(object);
      offset += object.size;
    });
    parts.push(xref, `trailer\n<< /Size ${this.objects.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
}

function labelTools(ctx) {
  function text(str, x, y, size = 3.2, color = INK, bold = false, align = 'left', max = 180) {
    ctx.font = `${bold ? 700 : 400} ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(str, x, y, max);
  }
  function rect(x, y, w, h, color = RULE) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  return { text, rect };
}

function header({ text, rect }, p, layout, index, dotsOnly) {
  const { width: w, across, down, totalPages, pages } = layout;
  const tile = pages[index];
  const right = w - 12;
  const name = Array.from(String(p.name || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim()).slice(0, 24).join('');
  text('里针', 12, 13, 4.8, INK, true);
  text('S T I T C H B A C K', 24, 13, 2.9, INK, true);
  text(tile ? '↑  图样上方' : '比例示意  ·  非原寸', w / 2, 13, 3.3, RED, true, 'center');
  let x = right;
  if (tile && pages.length > 1) {
    x -= across * 3.2;
    for (const { row, col, id } of pages) {
      rect(x + col * 3.2, 13 - down * 1.3 + row * 2.6, 2.8, 2.2, tile.id === id ? RED : RULE);
    }
    x -= 3;
  }
  const type = tile ? (dotsOnly ? '针孔点阵' : '针迹转印') : '配线摘要';
  const position = tile && pages.length > 1 ? `   ${tile.id}` : '';
  text(`${type}${position}     ${index + 1} / ${totalPages}`, x, 13, 3.4, INK, true, 'right');
  text(name || '未命名图样', 12, 21.3, 4.4, INK, true, 'left', w - 111);
  text(`${p.cols} × ${p.rows} 格    /    格距 ${p.pitch} mm    /    ${p.cols * p.pitch} × ${p.rows * p.pitch} mm`,
    right, 21.3, 3.25, MUTED, false, 'right', 83);
  rect(12, 26, w - 24, .22);
}

function stroke(paths, color, weight, segments) {
  if (!segments.length) return;
  paths.push(`${rgb(color)} RG ${number(weight)} w`);
  // Independent strokes avoid unequal line weights when readers antialias
  // mixed diagonal and axis-aligned paths.
  for (const [x, y, xx, yy] of segments) {
    paths.push(`${number(x)} ${number(y)} m ${number(xx)} ${number(yy)} l S`);
  }
}

// A short round-capped stroke keeps dots visible in readers that discard
// zero-length paths.
const dot = (x, y) => [x, y - .005, x, y + .005];

// Stroke the six digits used by 1 and the multiples of 5 through 45. Tiny
// indices stay sharp at print scale, even on readers without fallback fonts.
const indexDigits = [
  '.6 0 m -.12 0 -.12 1.96 .6 1.96 c 1.32 1.96 1.32 0 .6 0 c S',
  '.18 .42 m .65 0 l .65 1.94 l .18 1.94 m 1.12 1.94 l S',
  '.04 .49 m .18 -.21 1.18 -.14 1.15 .52 c 1.15 .86 .58 1.32 .05 1.94 c 1.2 1.94 l S',
  '.06 .26 m .44 -.19 1.18 -.03 1.1 .53 c 1.06 .84 .86 .95 .42 .95 c 1.44 .87 1.35 2.01 .59 1.96 c .36 1.96 .14 1.84 .02 1.63 c S',
  '.94 1.94 m .94 0 l 0 1.31 l 1.21 1.31 l S',
  '1.08 .02 m .21 .02 l .12 .92 l 1.47 .34 1.51 1.96 .6 1.96 c .34 1.96 .13 1.8 .05 1.65 c S'
];

// The same one-based hole numbers as the stitch guide. Keep text away from
// registration marks and outside the transfer area, including on tiled jobs.
function printIndices(paths, p, tile, pad) {
  const { left, top, x0, x1, y0, y1 } = tile;
  const label = (x, y, n) => {
    const digits=String(n);
    const left=x-.6-(digits.length-1)*.88;
    for (let i=0;i<digits.length;i++) {
      paths.push(`q 1 0 0 1 ${number(left+1.76*i)} ${number(y-1.96)} cm ${indexDigits[digits[i]]} Q`);
    }
  };
  paths.push(`q ${rgb(MUTED)} RG 0.22 w`);
  for (let i=x0; i<=x1; i++) {
    if (i && (i+1)%5) continue;
    if ((x0 && Math.abs(i-x0-pad)*p.pitch<4) || (x1<p.cols && Math.abs(i-x1+pad)*p.pitch<4)) continue;
    label(left+(i-x0)*p.pitch,top-1.6,i+1);
  }
  for (let j=y0; j<=y1; j++) {
    if (j && (j+1)%5) continue;
    if ((y0 && Math.abs(j-y0-pad)*p.pitch<4) || (y1<p.rows && Math.abs(j-y1+pad)*p.pitch<4)) continue;
    label(left-3,top+(j-y0)*p.pitch+.92,j+1);
  }
  paths.push('Q');
}

function transfer(paths, p, tile, pad, dotsOnly) {
  const { left, top, x0, y0, x1, y1 } = tile;
  const X = i => left + (i - x0) * p.pitch, Y = j => top + (j - y0) * p.pitch;
  const used = new Set(), key = (x, y) => y * (p.cols + 1) + x;
  if (!dotsOnly) {
    const lines = [];
    for (const { x, y, d } of p.edges) {
      const [dx, dy] = DIRECTIONS[d], xx = x + dx, yy = y + dy;
      if (Math.min(x, xx) >= x0 && Math.max(x, xx) <= x1 && y >= y0 && yy <= y1) {
        lines.push([X(x), Y(y), X(xx), Y(yy)]);
        used.add(key(x, y)).add(key(xx, yy));
      }
    }
    stroke(paths, INK, .3, lines);
  }
  // Visible needle positions even when adjacent stitches form a straight line.
  const guides = [], holes = [];
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
    const points = used.has(key(i, j)) ? holes : guides;
    points.push(dot(X(i), Y(j)));
  }
  stroke(paths, dotsOnly ? INK : '#91a0ab', dotsOnly ? .43 : .38, guides);
  stroke(paths, INK, .59, holes);
  const marks = [];
  const cross = (x, y) => marks.push([x - 1.5, y, x + 1.5, y], [x, y - 1.5, x, y + 1.5]);
  const vertical = x => { cross(X(x), top - 3); cross(X(x), Y(y1) + 3); };
  const horizontal = y => { cross(left - 3, Y(y)); cross(X(x1) + 3, Y(y)); };
  if (x0 > 0) vertical(x0 + pad);
  if (x1 < p.cols) vertical(x1 - pad);
  if (y0 > 0) horizontal(y0 + pad);
  if (y1 < p.rows) horizontal(y1 - pad);
  stroke(paths, RED, .22, marks);
  printIndices(paths, p, tile, pad);
}

async function footer(paths, band, { width: w, height: h, across, down }, dotsOnly) {
  const x = w - 64, bottom = h - 12;
  await band(h - 27, 18, ({ text, rect }) => {
    rect(12, h - 26.2, w - 24, .22);
    text('A4    /    100% 实际尺寸打印，关闭“适合页面”', 12, h - 21, 3.55, INK, true);
    const cuts = [across > 1 && '左页右边', down > 1 && '上页下边'].filter(Boolean);
    const help = cuts.length
      ? `沿十字中心裁切${cuts.join('、')}，让裁边叠在邻页上，对齐网点。`
      : dotsOnly ? '按点转印，正背对照和配线见末页。' : '沿深蓝线描样，浅点用于定位。配线见末页。';
    text(help, 12, h - 13.5, 3.1, MUTED);
    text('校准尺    /    首尾刻线中心相距 50 mm', x + 25, h - 21, 3, MUTED, false, 'center', 54);
  });
  const ruler = [[x, bottom, x + 50, bottom]];
  for (let i = 0; i <= 50; i++) {
    const height = i % 10 === 0 ? 4.5 : i % 5 === 0 ? 3 : 1.6;
    ruler.push([x + i, bottom, x + i, bottom - height]);
  }
  stroke(paths, INK, .2, ruler);
}

function totals(plan) {
  const stats = Array.from({ length: 3 }, () => ({
    count: 0, runs: 0, frontMm: 0, backMm: 0, totalMm: 0
  }));
  for (const run of plan.runs) {
    const row = stats[run.c];
    row.count += run.stitches.length;
    row.runs++;
    row.frontMm += run.frontMm;
    row.backMm += run.backMm;
    row.totalMm += run.totalMm;
  }
  stats.push({ ...plan, runs: plan.runs.length });
  return stats;
}

function table({ text, rect }, p, plan, w, y, step) {
  const right = w - 12;
  const xs = [.37, .48, .64, .8, 1].map(f => 12 + (w - 24) * f);
  rect(12, y + .5, w - 24, .22);
  text('分色用线', 12, y + step, 4.25, INK, true);
  text(`最长背线 ${length(plan.longest)} mm   /   每根两端各预留 ${p.tail} mm`, right, y + step,
    3.25, MUTED, false, 'right');
  y += 2.15 * step;
  text('绣线', 12, y, 3.25, MUTED);
  ['针数', '根数', '正面 mm', '背线 mm', '含余量 mm'].forEach((title, i) =>
    text(title, xs[i], y, 3.25, MUTED, false, 'right'));
  totals(plan).forEach((row, i) => {
    const sum = i === 3;
    rect(12, y + step * .5, w - 24, sum ? .32 : .15, sum ? INK : RULE);
    y += step;
    if (sum) {
      text('合计', 12, y, 3.7, INK, true);
    } else {
      const color = hex(p.threads[i]);
      rect(12, y - 2.25, 6.5, 4.5, RULE);
      rect(12.2, y - 2.05, 6.1, 4.1, color);
      text(`${i + 1} 号线`, 21, y, 3.4, INK, true);
      text(color.toUpperCase(), 35, y, 3.1, MUTED);
    }
    [row.count, row.runs, row.frontMm, row.backMm, row.totalMm].forEach((n, j) =>
      text(length(n), xs[j], y, sum ? 3.7 : 3.4, INK, sum, 'right'));
  });
  text('用线量先汇总再四舍五入至 0.1 mm。布厚、松紧和额外藏线消耗另计。', 12, y + step * 1.14, 3.2, MUTED);
  text('背面按左右翻转查看，仅显示同一根线的相邻两针之间的连线。', 12, y + step * 1.88, 3.2, MUTED);
}

function sample(paths, p, plan, x, y, scale, back) {
  const w = number(p.cols * scale + 6), h = number(p.rows * scale + 6);
  const field = `${number(x - 3)} ${number(y - 3)} ${w} ${h} re`;
  const blank = !plan.count || (back && !plan.backMm);
  const cloth = blank ? '#ffffff' : hex(p.cloth, '#ffffff');
  paths.push(`${rgb(RULE)} RG 0.18 w ${rgb(cloth)} rg ${field} B`);
  const X = i => x + i * scale;
  const Y = j => y + j * scale;
  if (blank) {
    const guides = [];
    for (let i = 0; i <= p.cols; i++) for (let j = 0; j <= p.rows; j++) {
      guides.push(dot(X(i), Y(j)));
    }
    stroke(paths, '#93a4b0', .35, guides);
    return;
  }
  const weight = Math.min(1.5, scale * .27);
  let colour = null, segments = [];
  for (const { c, x, y, x2, y2 } of threadLines(p, plan, back)) {
    if (c !== colour) {
      if (segments.length) stroke(paths, p.threads[colour], weight, segments);
      segments = [];
      colour = c;
    }
    segments.push([X(x), Y(y), X(x2), Y(y2)]);
  }
  if (segments.length) stroke(paths, p.threads[colour], weight, segments);
}

async function overview(paths, band, p, plan, { width, height }) {
  const step = height > width ? 11.5 : 8.5;
  const tableTop = height - 15 - step * 8;
  await band(tableTop, height - tableTop - 9, tools => table(tools, p, plan, width, tableTop, step));
  const w = width - 24, h = tableTop - 36;
  const fit = (width, height) => Math.min((width - 6) / p.cols, (height - 16) / p.rows);
  const side = fit((w - 7) / 2, h), stack = fit(w, (h - 5) / 2);
  const vertical = stack > side;
  const scale = Math.max(side, stack);
  const panelW = vertical ? w : (w - 7) / 2;
  const panelH = vertical ? (h - 5) / 2 : h;
  const labels = [
    plan.count ? '正面' : '正面  ·  留白试画',
    plan.count && !plan.backMm ? '背面  ·  无跨针背线' : '背面  ·  左右翻转'
  ];
  for (let i = 0; i < 2; i++) {
    const cx = 12 + panelW / 2 + (vertical ? 0 : i * (panelW + 7));
    const y = 30 + (panelH - 16 - p.rows * scale) / 2 + (vertical ? i * (panelH + 5) : 0);
    if (vertical || !i) {
      await band(y, 8, ({ text }) => {
        const title = (side, center) => text(labels[side], center, y + 3.5,
          3.7, INK, true, 'center');
        title(i, cx);
        if (!vertical) title(1, cx + panelW + 7);
      });
    }
    sample(paths, p, plan, cx - p.cols * scale / 2, y + 13, scale, !!i);
  }
}

export async function makePDF(project, route, { dotsOnly = false } = {}) {
  // Keep the pages consistent even if the user edits while streams compress.
  const [p, plan] = structuredClone([project, route]);
  if (!p.edges.length) dotsOnly = true;
  const layout = paperLayout(p);
  const pdf = new Pdf();
  for (let index = 0; index < layout.totalPages; index++) {
    await pdf.page(layout, async (paths, band) => {
      await band(9, 18, tools => header(tools, p, layout, index, dotsOnly));
      const tile = layout.pages[index];
      if (tile) {
        transfer(paths, p, tile, layout.pad, dotsOnly);
        await footer(paths, band, layout, dotsOnly);
      } else {
        await overview(paths, band, p, plan, layout);
      }
    });
  }
  return pdf.finish();
}

export async function makeCutPDF(p, route) {
  const data=cutList(p,route)
  if(!data.pieces)throw new Error('请先添加针迹。')
  const pdf=new Pdf()
  for(let page=0;page<data.pages;page++){
    const rows=data.rows.slice(page*data.perPage,(page+1)*data.perPage)
    const step=Math.min(13.5,192/rows.length)
    await pdf.page({width:210,height:297},async (paths,band)=>{
      await band(9,59,({text,rect})=>{
        text('里针',12,13,4.8,INK,true)
        text('S T I T C H B A C K',24,13,2.9,INK,true)
        text(`整幅裁线单     ${page+1} / ${data.pages}`,198,13,3.4,RED,true,'right')
        rect(12,19,186,.22)
        text(p.name,12,28,5,INK,true,'left',98)
        text(`${data.rows.length} 组     ${data.pieces} 根     共 ${data.mm} mm`,198,28,4.2,INK,true,'right',83)
        text(`${p.join?'相邻折返':'逐行独立'}    /    单根上限 ${p.maxLength} mm    /    每端预留 ${p.tail} mm    /    背线跨度上限 ${p.limit} mm`,12,37,3.3,MUTED)
        data.byThread.forEach((row,i)=>{
          const x=12+63*i
          rect(x,44,5,5,RULE)
          rect(x+.2,44.2,4.6,4.6,p.threads[i])
          text(`${i+1} 号    ${row.pieces} 根    ${row.mm} mm`,x+7.5,46.5,3.6,INK,true,'left',50)
        })
        rect(12,55,186,.28,INK)
        text('线号和色值',12,61,3.25,MUTED)
        text('单根 mm',73,61,3.25,MUTED,false,'right')
        text('根数',93,61,3.25,MUTED,false,'right')
        text('小计 mm',120,61,3.25,MUTED,false,'right')
        text('首次使用',147,61,3.25,MUTED,false,'right')
        text('逐根清点',176,61,3.25,MUTED,false,'center')
        rect(12,66,186,.2)
      })
      for(let start=0;start<rows.length;start+=4){
        const group=rows.slice(start,start+4), y0=67+start*step
        await band(y0,group.length*step,({text,rect})=>{
          group.forEach(({c,len,count,first},i)=>{
            const y=y0+step*(i+.44)
            rect(12,y-2.25,5,4.5,RULE)
            rect(12.2,y-2.05,4.6,4.1,p.threads[c])
            text(`${c+1} 号`,20,y,3.6,INK,true)
            text(p.threads[c].toUpperCase(),30,y,3.1,MUTED)
            text(String(len),73,y,4.1,INK,true,'right')
            text(`×  ${count}`,93,y,3.8,INK,true,'right')
            text(String(len*count),120,y,3.5,MUTED,false,'right')
            text(`第 ${first} 根`,147,y,3.35,MUTED,false,'right')
            if(count>10){
              text(`________  /  ${count}`,176,y,3.6,INK,false,'center')
            }else for(let k=0;k<count;k++){
              const x=155+4.35*k
              rect(x,y-1.6,3.2,3.2,MUTED)
              rect(x+.2,y-1.4,2.8,2.8,'white')
            }
            rect(12,y+step*.49,186,.16)
          })
        })
      }
      const free=67+step*rows.length
      if (free<210) {
        await band(free+7,30,({text})=>{
          text('试缝记录',12,free+14,4.2,INK,true)
          text('选一根试缝，记录松紧和收尾对长度的影响，再成批裁线。',40,free+14,3.25,MUTED)
          text('线号  ______       第  ______  根       计划  __________  mm       实用  __________  mm       每根调整  __________  mm',12,free+28,3.4,INK)
        })
        for(let y=free+44;y<=255;y+=12)stroke(paths,RULE,.17,[[12,y,198,y]])
      }
      await band(263,25,({text,rect})=>{
        rect(12,263.5,186,.22)
        text('每根含两端预留，分别向上取整至毫米。图纸摘要按未取整长度合计，两者可能略有差别。',12,270,3.25,INK)
        text('这是整幅图样的用量，含已绣部分。布厚、松紧和额外藏线另计，建议先试缝一根。',12,277,3.25,MUTED)
        text('首次使用的根号对应「跟绣」顺序。10 根以内逐格打勾，超过 10 根请填写已备数量。',12,284,3.25,MUTED)
      })
    })
  }
  return pdf.finish()
}
