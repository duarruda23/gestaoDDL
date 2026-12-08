import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { AlignmentType, Document, LineRuleType, Packer, Paragraph, TextRun } from "docx";
import { textoDoBloco, type BlocoFinal } from "./motor";

// PDF e DOCX do contrato, com a formatação do modelo original (export do Google Docs):
// A4, margens de 2,54 cm, corpo em Arial 11 com entrelinha 1,15 e uma linha em branco
// entre parágrafos, tudo alinhado à esquerda e sem negrito. O separador "⸻" do original
// vai como caractere no DOCX (fonte Cardo, como no original) e como traço desenhado no PDF,
// porque nenhuma das fontes que podemos embutir tem esse caractere.
// No PDF, a Arial é substituída pela Liberation Sans (mesmas medidas, licença SIL OFL),
// porque a Arial não pode ir junto com o app. No DOCX, a fonte continua "Arial".

const PASTA_FONTES = path.join(/*turbopackIgnore: true*/ process.cwd(), "public", "fontes");
let fonteCorpo: Buffer | null = null;
function carregarFonte(): Buffer {
  fonteCorpo ??= readFileSync(path.join(PASTA_FONTES, "LiberationSans-Regular.ttf"));
  return fonteCorpo;
}

const TAMANHO = 11;
const MARGEM = 72; // 2,54 cm em pontos

export interface Metadados {
  titulo: string; // ex.: "Contrato DDL-2026-0001"
  criadoEm: Date; // fixo (data da geração), para o mesmo contrato sair sempre igual
}

export async function gerarPdf(blocos: BlocoFinal[], meta: Metadados): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: MARGEM, bottom: MARGEM, left: MARGEM, right: MARGEM },
    info: { Title: meta.titulo, Author: "Donas de Loja", Creator: "Gestão Donas de Loja", CreationDate: meta.criadoEm, ModDate: meta.criadoEm },
    lang: "pt-BR",
    autoFirstPage: true,
  });
  doc.registerFont("corpo", carregarFonte());

  const partes: Buffer[] = [];
  doc.on("data", (p: Buffer) => partes.push(p));
  const fim = new Promise<Buffer>((ok, erro) => {
    doc.on("end", () => ok(Buffer.concat(partes)));
    doc.on("error", erro);
  });

  doc.font("corpo").fontSize(TAMANHO);
  const alturaLinha = doc.currentLineHeight(true); // altura natural da fonte
  const entrelinha = alturaLinha * 0.15; // 1,15
  const espacoParagrafo = alturaLinha * 1.15; // a linha em branco do original
  const largura = doc.page.width - MARGEM * 2;

  blocos.forEach((b, i) => {
    if (i > 0) {
      // A linha em branco entre parágrafos não passa para o topo da página seguinte.
      const limite = doc.page.height - MARGEM;
      if (doc.y + espacoParagrafo + alturaLinha > limite) doc.addPage();
      else doc.y += espacoParagrafo;
    }
    if (b.tipo === "separador") {
      // Traço de três travessões (3 em), na altura do meio da linha.
      const meio = doc.y + alturaLinha * 0.55;
      doc.save().lineWidth(0.6).moveTo(MARGEM, meio).lineTo(MARGEM + TAMANHO * 3, meio).stroke().restore();
      doc.y += alturaLinha + entrelinha;
      return;
    }
    doc.text(textoDoBloco(b), MARGEM, doc.y, { width: largura, align: "left", lineGap: entrelinha });
  });

  doc.end();
  return fim;
}

export async function gerarDocx(blocos: BlocoFinal[], meta: Metadados): Promise<Buffer> {
  const paragrafo = (b: BlocoFinal) =>
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { line: 276, lineRule: LineRuleType.AUTO }, // 1,15
      children: [
        b.tipo === "separador"
          ? new TextRun({ text: "⸻", font: "Cardo" })
          : new TextRun({ text: textoDoBloco(b) }),
      ],
    });
  const vazio = () => new Paragraph({ spacing: { line: 276, lineRule: LineRuleType.AUTO }, children: [] });

  const filhos: Paragraph[] = [];
  blocos.forEach((b, i) => {
    if (i > 0) filhos.push(vazio());
    filhos.push(paragrafo(b));
  });

  const doc = new Document({
    title: meta.titulo,
    creator: "Gestão Donas de Loja",
    styles: { default: { document: { run: { font: "Arial", size: TAMANHO * 2 } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: 11909, height: 16834 }, // A4, igual ao original
            margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 },
          },
        },
        children: filhos,
      },
    ],
  });
  return Packer.toBuffer(doc);
}
