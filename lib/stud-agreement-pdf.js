import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { filledStudAgreement } from "../src/studAgreementContract.js";

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN_X = 54;
const MARGIN_TOP = 54;
const MARGIN_BOTTOM = 72;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const INK = rgb(0.13, 0.12, 0.11);
const MUTED = rgb(0.31, 0.29, 0.25);
const RULE = rgb(0.62, 0.16, 0.12);

function fontPath(fileName) {
  return fileURLToPath(new URL(`./fonts/${fileName}`, import.meta.url));
}

function wrapText(text, font, size, maxWidth) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function createWriter(pdf, fonts) {
  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN_TOP;

  const ensureSpace = (needed) => {
    if (y - needed >= MARGIN_BOTTOM) return;
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    y = PAGE_HEIGHT - MARGIN_TOP;
  };

  const drawLines = (lines, { font, size, color = INK, x = MARGIN_X, lineHeight = size + 4 }) => {
    for (const line of lines) {
      ensureSpace(lineHeight);
      page.drawText(line, { x, y: y - size, size, font, color });
      y -= lineHeight;
    }
  };

  return {
    get page() {
      return page;
    },
    get y() {
      return y;
    },
    set y(value) {
      y = value;
    },
    ensureSpace,
    gap(amount) {
      y -= amount;
    },
    heading(text) {
      ensureSpace(28);
      y -= 10;
      drawLines(wrapText(text, fonts.bold, 13, CONTENT_WIDTH), {
        font: fonts.bold,
        size: 13,
        lineHeight: 18
      });
      y -= 4;
    },
    paragraph(text) {
      drawLines(wrapText(text, fonts.regular, 10.5, CONTENT_WIDTH), {
        font: fonts.regular,
        size: 10.5,
        lineHeight: 15
      });
      y -= 6;
    },
    bullet(text, marker = "•") {
      const indent = 16;
      const lines = wrapText(text, fonts.regular, 10.5, CONTENT_WIDTH - indent);
      lines.forEach((line, index) => {
        ensureSpace(15);
        if (index === 0) {
          page.drawText(marker, { x: MARGIN_X, y: y - 10.5, size: 10.5, font: fonts.regular, color: INK });
        }
        page.drawText(line, { x: MARGIN_X + indent, y: y - 10.5, size: 10.5, font: fonts.regular, color: INK });
        y -= 15;
      });
      y -= 3;
    },
    title(text) {
      drawLines([text], { font: fonts.bold, size: 20, lineHeight: 26 });
      page.drawLine({
        start: { x: MARGIN_X, y: y + 6 },
        end: { x: PAGE_WIDTH - MARGIN_X, y: y + 6 },
        thickness: 1.5,
        color: RULE
      });
      y -= 10;
    }
  };
}

function drawFooter(page, fonts, audit) {
  const footer = [
    `Agreement ID: ${audit.agreementId}`,
    `Signed: ${audit.signedAtCt} / ${audit.signedAtUtc}`,
    `Signer email: ${audit.signerEmail}`,
    `IP address: ${audit.ipAddress}`,
    `User agent: ${audit.userAgent}`
  ];
  let y = 46;
  page.drawLine({
    start: { x: MARGIN_X, y: 58 },
    end: { x: PAGE_WIDTH - MARGIN_X, y: 58 },
    thickness: 0.6,
    color: rgb(0.75, 0.7, 0.64)
  });
  for (const line of footer) {
    const clipped = line.length > 118 ? `${line.slice(0, 115)}...` : line;
    page.drawText(clipped, {
      x: MARGIN_X,
      y,
      size: 7.5,
      font: fonts.regular,
      color: MUTED
    });
    y -= 9;
  }
}

export async function buildSignedStudAgreementPdf({ fields, signature, audit }) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fonts = {
    regular: await pdf.embedFont(readFileSync(fontPath("LibreFranklin-Regular.ttf")), { subset: true }),
    bold: await pdf.embedFont(readFileSync(fontPath("LibreFranklin-Bold.ttf")), { subset: true })
  };

  pdf.setTitle(`Red Ranch Dogs Stud Agreement ${audit.agreementId}`);
  pdf.setAuthor("Red Ranch Dogs");
  pdf.setSubject("Signed Red Ranch Dogs Stud Agreement");
  pdf.setCreator("Red Ranch Dogs stud agreement");

  const agreement = filledStudAgreement(fields);
  const writer = createWriter(pdf, fonts);
  writer.title(agreement.title);
  writer.paragraph(agreement.intro);
  agreement.partyLines.forEach((line) => writer.bullet(line));
  writer.gap(6);

  let numberIndex = 0;
  for (const section of agreement.sections) {
    writer.heading(section.heading);
    numberIndex = 0;
    for (const block of section.blocks) {
      if (block.type === "bullet") writer.bullet(block.text);
      else if (block.type === "number") {
        numberIndex += 1;
        writer.bullet(block.text, `${numberIndex}.`);
      } else writer.paragraph(block.text);
    }
  }

  writer.heading(agreement.signatures.heading);
  writer.paragraph(agreement.signatures.studOwner);
  writer.paragraph("Signature: Red Ranch Dogs");
  writer.paragraph(agreement.signatures.studOwnerRole);
  writer.gap(8);
  writer.paragraph(`${agreement.signatures.damOwner}: ${fields.damOwnerName}`);

  writer.ensureSpace(90);
  writer.paragraph("Signature:");
  if (!signature.pngBytes) {
    throw new Error("A signature image is required.");
  }
  const image = await pdf.embedPng(signature.pngBytes);
  const maxWidth = 260;
  const maxHeight = 78;
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height, 1);
  const width = image.width * scale;
  const height = image.height * scale;
  writer.ensureSpace(height + 12);
  writer.page.drawImage(image, {
    x: MARGIN_X,
    y: writer.y - height,
    width,
    height
  });
  writer.y -= height + 10;
  if (signature.mode === "type" && signature.typedName) {
    writer.paragraph(`Typed signature: ${signature.typedName}`);
  }

  const pages = pdf.getPages();
  pages.forEach((page) => drawFooter(page, fonts, audit));
  return Buffer.from(await pdf.save());
}
