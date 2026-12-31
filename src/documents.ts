import type { Quote, Note } from "./domain";
import {
  Document,
  Table,
  TableCell,
  TableRow,
  Paragraph,
  TextRun,
  ImageRun,
  Packer,
  WidthType,
  Footer,
  AlignmentType,
} from "docx";

import { content } from "./template";
type Sale = Quote | Note;
export async function word(s: Sale, logo: Uint8Array) {
  const d = content(s);
  const para = (text: string, bold = false, size = 21, right = false) =>
    new Paragraph({
      alignment: right ? AlignmentType.RIGHT : AlignmentType.LEFT,
      spacing: { after: 90 },
      children: [
        new TextRun({
          text,
          bold,
          size,
          color: bold ? "116558" : "213A35",
          font: "Calibri",
        }),
      ],
    });
  const table = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    margins: { top: 75, left: 65, right: 65, bottom: 25 },
    rows: [d.headers, ...d.rows].map(
      (row, i) =>
        new TableRow({
          tableHeader: i === 0,
          cantSplit: true,
          children: row.map(
            (v, j) =>
              new TableCell({
                width: { size: [47, 9, 22, 22][j], type: WidthType.PERCENTAGE },
                shading: { fill: i ? "FFFFFF" : "E4EEE9" },
                children: [para(v, !i, 19, j > 0)],
              }),
          ),
        }),
    ),
  });
  const doc = new Document({
    sections: [
      {
        properties: {
          page: { margin: { top: 850, bottom: 1000, left: 900, right: 900 } },
        },
        footers: { default: new Footer({ children: [para(d.foot)] }) },
        children: [
          new Paragraph({
            children: [
              new ImageRun({
                type: "png",
                data: logo,
                transformation: { width: 44, height: 44 },
              }),
            ],
          }),
          para(d.title, true, 34),
          ...d.info.map((v, i) => para(v, i === 0 || i === 2)),
          table,
          ...d.end.map(
            (v, i) =>
              new Paragraph({
                keepNext: i < d.end.length - 1,
                spacing: { before: 110 },
                children: [
                  new TextRun({
                    text: v,
                    size: i ? 21 : 28,
                    bold: !i,
                    color: "116558",
                  }),
                ],
              }),
          ),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
export async function pdf(s: Sale, logo: Uint8Array) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const d = content(s),
    doc = await PDFDocument.create(),
    normal = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    icon = await doc.embedPng(logo);
  const green = rgb(0.067, 0.396, 0.345),
    ink = rgb(0.1, 0.21, 0.19);
  let page = doc.addPage([595, 842]),
    y = 0;
  const clean = (v: string) => v.replaceAll("″", '"').replace(/\s/g, " ");
  function draw(
    v: string,
    x: number,
    size = 10,
    strong = false,
    right = false,
  ) {
    const font = strong ? bold : normal;
    page.drawText(clean(v), {
      font,
      size,
      x: right ? x - font.widthOfTextAtSize(clean(v), size) : x,
      y,
      color: strong ? green : ink,
    });
  }
  function wrap(v: string, width: number) {
    const parts: string[] = [];
    let line = "";
    for (const ch of clean(v)) {
      if (bold.widthOfTextAtSize(line + ch, 10) > width) {
        const i = line.lastIndexOf(" ");
        parts.push(i > 0 ? line.slice(0, i) : line);
        line = i > 0 ? line.slice(i + 1) : "";
      }
      line += ch;
    }
    return [...parts, line];
  }
  function start() {
    y = 38;
    draw(d.foot, 40, 8);
    draw(String(doc.getPageCount()), 552, 9, true, true);
    y = 780;
    page.drawImage(icon, { x: 40, y: y - 10, width: 40, height: 40 });
    draw(d.title, 91, 19, true);
    draw("MetalFlow", 550, 10, true, true);
    y -= 40;
  }
  const xs = [44, 345, 448, 550];
  function header() {
    page.drawRectangle({
      x: 40,
      y: y - 7,
      width: 515,
      height: 23,
      color: rgb(0.89, 0.94, 0.92),
    });
    d.headers.forEach((v, i) => draw(v, xs[i], 10, true, i > 0));
    y -= 25;
  }
  function next() {
    page = doc.addPage([595, 842]);
    start();
  }
  start();
  for (const [i, v] of d.info.entries()) {
    for (const line of wrap(v, 505)) {
      if (y < 90) next();
      draw(line, 44, 10, i === 0 || i === 2);
      y -= 15;
    }
  }
  y -= 12;
  if (y < 120) next();
  header();
  for (const row of d.rows) {
    const desc = wrap(row[0], 255);
    if (y - desc.length * 13 < 65) {
      next();
      header();
    }
    row.slice(1).forEach((v, i) => draw(v, xs[i + 1], 9, false, true));
    for (const line of desc) {
      draw(line, 44, 10);
      y -= 12;
    }
    y -= 1;
    page.drawLine({
      start: { x: 40, y },
      end: { x: 555, y },
      color: rgb(0.83, 0.87, 0.85),
      thickness: 0.6,
    });
    y -= 12;
  }
  const end = d.end.flatMap((v) => wrap(v, 505));
  if (y - end.length * 19 < 80) next();
  y -= 8;
  end.forEach((v, i) => {
    draw(v, 44, i ? 10 : 15, i === 0);
    y -= i ? 19 : 26;
  });
  return doc.save();
}
export async function download(s: Sale, format: "pdf" | "docx") {
  const logo = new Uint8Array(
    await (await fetch("./metalflow.png")).arrayBuffer(),
  );
  const data = await (format === "pdf" ? pdf : word)(s, logo);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([new Uint8Array(data)], {
      type:
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }),
  );
  a.download =
    ("expiry" in s ? "Cotizacion-" : "Remision-") + s.id + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
