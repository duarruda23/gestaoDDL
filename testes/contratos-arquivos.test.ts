import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { gerarDocx, gerarPdf } from "@/lib/contratos/arquivos";
import { montarContrato } from "@/lib/contratos/modelos";
import { PARAMETROS_PADRAO, type DadosContrato } from "@/lib/contratos/tipos";
import { CONTRATADA_TESTE, CONTRATANTE_TESTE } from "./contratos-dados";

const DADOS: DadosContrato = {
  contratante: CONTRATANTE_TESTE,
  contratada: CONTRATADA_TESTE,
  parametros: PARAMETROS_PADRAO,
  pagamento: { modalidade: "B", primeiraParcela: 99700, mensalidade: 39700 },
  dataAssinatura: "2026-12-08",
};
const META = { titulo: "Contrato DDL-2026-0001", criadoEm: new Date("2026-12-08T12:00:00Z") };

// Lê um arquivo de dentro do .docx (zip) sem dependência extra.
function lerDoZip(zip: Buffer, nome: string): string {
  let i = 0;
  while ((i = zip.indexOf("PK\x03\x04", i, "binary")) >= 0) {
    const metodo = zip.readUInt16LE(i + 8);
    const tamanho = zip.readUInt32LE(i + 18);
    const nLen = zip.readUInt16LE(i + 26);
    const xLen = zip.readUInt16LE(i + 28);
    const arq = zip.toString("utf8", i + 30, i + 30 + nLen);
    const ini = i + 30 + nLen + xLen;
    if (arq === nome) {
      const dados = zip.subarray(ini, ini + tamanho);
      return (metodo === 8 ? inflateRawSync(dados) : dados).toString("utf8");
    }
    i = ini;
  }
  throw new Error(`${nome} não está no zip`);
}

describe("arquivos do contrato", () => {
  it("gera PDF A4 com várias páginas, igual a cada geração", async () => {
    const blocos = montarContrato(DADOS);
    const pdf = await gerarPdf(blocos, META);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const paginas = pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? [];
    expect(paginas.length).toBeGreaterThan(5);
    expect(pdf.toString("latin1")).toContain("/MediaBox [0 0 595.28 841.89]");
    const deNovo = await gerarPdf(blocos, META);
    expect(deNovo.equals(pdf)).toBe(true);

    // Evidência para o PR: CONTRATO_EXEMPLO_DIR=... pnpm test grava os exemplos.
    const pasta = process.env.CONTRATO_EXEMPLO_DIR;
    if (pasta) {
      mkdirSync(pasta, { recursive: true });
      writeFileSync(path.join(pasta, "contrato-exemplo-modalidade-B.pdf"), pdf);
      const a = montarContrato({ ...DADOS, pagamento: { modalidade: "A", valorTotal: 499700 }, contratante: { ...CONTRATANTE_TESTE, cnpj: "" } });
      writeFileSync(path.join(pasta, "contrato-exemplo-modalidade-A.pdf"), await gerarPdf(a, META));
      writeFileSync(path.join(pasta, "contrato-exemplo-modalidade-A.docx"), await gerarDocx(a, META));
    }
  });

  it("gera DOCX com o texto do contrato, Arial 11 e A4", async () => {
    const docx = await gerarDocx(montarContrato(DADOS), META);
    const xml = lerDoZip(docx, "word/document.xml");
    expect(xml).toContain("CONTRATANTE: Maria Exemplo da Silva, nome fantasia Loja Exemplo");
    expect(xml).toContain("6.8. O cancelamento da recorrência");
    expect(xml).toContain('w:w="11909"');
    expect(xml).toContain("⸻");
    const estilos = lerDoZip(docx, "word/styles.xml");
    expect(estilos).toContain('w:ascii="Arial"');
    expect(estilos).toContain('w:val="22"');
  });
});
