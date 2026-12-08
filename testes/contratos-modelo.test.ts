import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inteiroPorExtenso, lerReais, formatarReais, reaisPorExtenso } from "@/lib/contratos/extenso";
import { cnpjValido, cpfValido, mascararCnpj, mascararCpf, mascararWhatsapp, whatsappValido } from "@/lib/contratos/documentos";
import { montarContrato } from "@/lib/contratos/modelos";
import { dataPorExtenso, placeholdersRestantes, textoPuro } from "@/lib/contratos/motor";
import { CONTRATADA_TESTE, CONTRATANTE_TESTE } from "./contratos-dados";
import {
  PARAMETROS_PADRAO,
  normalizarParametros,
  totalModalidadeB,
  validarContratada,
  validarContratante,
  validarParametros,
  type DadosContrato,
} from "@/lib/contratos/tipos";

function dados(extra: Partial<DadosContrato> = {}): DadosContrato {
  return {
    contratante: CONTRATANTE_TESTE,
    contratada: CONTRATADA_TESTE,
    parametros: PARAMETROS_PADRAO,
    pagamento: { modalidade: "B", primeiraParcela: 99700, mensalidade: 39700 },
    dataAssinatura: "2026-12-08",
    ...extra,
  };
}

const ORIGINAL = readFileSync("testes/fixtures-contrato-modelo-mentoria-2026-12-08.txt", "utf8")
  .replace(/^﻿/, "")
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter(Boolean);

// Remove a instrução e a modalidade não escolhida do original e preenche os placeholders.
function esperado(modalidade: "A" | "B", troca: Record<string, string>): string[] {
  const ini = ORIGINAL.findIndex((l) => l.startsWith("[INSTRUÇÃO PARA PREENCHIMENTO"));
  const iB = ORIGINAL.findIndex((l) => l.startsWith("MODALIDADE B"));
  const iGerais = ORIGINAL.indexOf("CONDIÇÕES GERAIS DE PAGAMENTO");
  const blocoA = ORIGINAL.slice(ini + 2, iB);
  const blocoB = ORIGINAL.slice(iB + 1, iGerais);
  let linhas = [...ORIGINAL.slice(0, ini), ...(modalidade === "A" ? blocoA : blocoB), ...ORIGINAL.slice(iGerais)];
  if (modalidade === "A") {
    // Na A, as condições gerais passam de 6.5–6.8 para 6.4–6.7.
    linhas = linhas.map((l) => l.replace(/^6\.(5|6|7|8)\. /, (_, n) => `6.${Number(n) - 1}. `));
  }
  return linhas.map((l) => {
    let s = l;
    for (const [de, para] of Object.entries(troca)) s = s.split(de).join(para);
    return s;
  });
}

const TROCA_COMUM: Record<string, string> = {
  "[NOME COMPLETO DA TITULAR]": "Maria Exemplo da Silva",
  "[NOME DA LOJA]": "Loja Exemplo",
  "[CNPJ, SE APLICÁVEL]": "11.222.333/0001-81",
  "[RUA]": "Rua das Flores",
  "[NÚMERO]": "100",
  "[BAIRRO]": "Centro",
  "[CIDADE]": "Caruaru",
  "[ESTADO]": "PE",
  "CEP [CEP], e-mail [E-MAIL] e": "CEP 55000-000, e-mail maria@exemplo.com e",
  "[WHATSAPP]": "(81) 99999-0000",
  "[NOME/RAZÃO SOCIAL DA CONTRATADA]": "Empresa Exemplo Ltda",
  "[CNPJ DA CONTRATADA]": "11.444.777/0001-61",
  "[ENDEREÇO COMPLETO]": "Av. Exemplo, 1, Centro, Caruaru/PE",
  "CEP [CEP], e-mail [E-MAIL DA CONTRATADA]": "CEP 55000-111, e-mail contato@exemplo.com",
  "[CPF]": "529.982.247-25",
  "[NOME COMPLETO]": "Maria Exemplo da Silva",
  "[RAZÃO SOCIAL]": "Empresa Exemplo Ltda",
  "CNPJ: [CNPJ]": "CNPJ: 11.444.777/0001-61",
  "Representante legal: [NOME]": "Representante legal: Pessoa Representante",
  "Caruaru/PE, ____ de __________________ de ______.": "Caruaru/PE, 8 de dezembro de 2026.",
};

describe("valor por extenso", () => {
  it.each([
    [100, "um real"],
    [1, "um centavo"],
    [2100, "vinte e um reais"],
    [10000, "cem reais"],
    [10100, "cento e um reais"],
    [100000, "mil reais"],
    [110000, "mil e cem reais"],
    [105000, "mil e cinquenta reais"],
    [115000, "mil cento e cinquenta reais"],
    [499700, "quatro mil novecentos e noventa e sete reais"],
    [57990, "quinhentos e setenta e nove reais e noventa centavos"],
    [99, "noventa e nove centavos"],
    [100000000, "um milhão de reais"],
    [120000000, "um milhão e duzentos mil reais"],
    [1200000000, "doze milhões de reais"],
    [123456789, "um milhão duzentos e trinta e quatro mil quinhentos e sessenta e sete reais e oitenta e nove centavos"],
  ])("%i centavos", (centavos, texto) => {
    expect(reaisPorExtenso(centavos)).toBe(texto);
  });

  it("inteiros com gênero", () => {
    expect(inteiroPorExtenso(1, "f")).toBe("uma");
    expect(inteiroPorExtenso(2, "f")).toBe("duas");
    expect(inteiroPorExtenso(11, "f")).toBe("onze");
    expect(inteiroPorExtenso(22, "f")).toBe("vinte e duas");
    expect(inteiroPorExtenso(200, "f")).toBe("duzentas");
    expect(inteiroPorExtenso(2002, "f")).toBe("duas mil e duas");
    expect(inteiroPorExtenso(50)).toBe("cinquenta");
    expect(inteiroPorExtenso(14)).toBe("quatorze");
  });

  it("formata e lê reais", () => {
    expect(formatarReais(499790)).toBe("R$ 4.997,90");
    expect(formatarReais(5)).toBe("R$ 0,05");
    expect(lerReais("4.997,90")).toBe(499790);
    expect(lerReais("R$ 4997")).toBe(499700);
    expect(lerReais("1.234")).toBe(123400);
    expect(lerReais("397.5")).toBe(39750);
    expect(lerReais("abc")).toBeNull();
    expect(lerReais("1,234,5")).toBeNull();
  });
});

describe("documentos", () => {
  it("CPF", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(mascararCpf("52998224725")).toBe("529.982.247-25");
  });

  it("CNPJ numérico e alfanumérico", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-82")).toBe(false);
    // Exemplo da Receita Federal para o CNPJ alfanumérico.
    expect(cnpjValido("12.ABC.345/01DE-35")).toBe(true);
    expect(cnpjValido("12ABC34501DE36")).toBe(false);
    expect(mascararCnpj("12abc34501de35")).toBe("12.ABC.345/01DE-35");
  });

  it("WhatsApp", () => {
    expect(whatsappValido("(81) 99999-0000")).toBe(true);
    expect(whatsappValido("+55 81 99999-0000")).toBe(true);
    expect(whatsappValido("99999-0000")).toBe(false);
    expect(mascararWhatsapp("5581999990000")).toBe("(81) 99999-0000");
    expect(mascararWhatsapp("8133334444")).toBe("(81) 3333-4444");
  });
});

describe("modelo mentoria-v1", () => {
  it("fidelidade: modalidade B com os padrões é igual ao original, só com os campos preenchidos", () => {
    const texto = textoPuro(montarContrato(dados())).split("\n");
    const esperadoB = esperado("B", {
      ...TROCA_COMUM,
      "R$ [VALOR DA PRIMEIRA PARCELA] ([VALOR POR EXTENSO])": "R$ 997,00 (novecentos e noventa e sete reais)",
      "R$ [VALOR MENSAL] ([VALOR POR EXTENSO])": "R$ 397,00 (trezentos e noventa e sete reais)",
      // 997 + 11 × 397 = 5.364
      "R$ [VALOR TOTAL] ([VALOR POR EXTENSO])": "R$ 5.364,00 (cinco mil trezentos e sessenta e quatro reais)",
    });
    expect(texto).toEqual(esperadoB);
  });

  it("fidelidade: modalidade A com os padrões, renumerando as condições gerais", () => {
    const texto = textoPuro(montarContrato(dados({ pagamento: { modalidade: "A", valorTotal: 499700 } }))).split("\n");
    const esperadoA = esperado("A", {
      ...TROCA_COMUM,
      "R$ [VALOR] ([VALOR POR EXTENSO])": "R$ 4.997,00 (quatro mil novecentos e noventa e sete reais)",
    });
    expect(texto).toEqual(esperadoA);
    expect(texto).toContain("6.7. O cancelamento da recorrência junto à plataforma de pagamento, isoladamente, não extingue as obrigações contratuais regularmente constituídas, devendo a intenção de encerramento ser comunicada pelos canais oficiais da CONTRATADA, sem prejuízo dos meios de cancelamento legalmente assegurados.");
    expect(texto.some((l) => l.startsWith("6.8."))).toBe(false);
  });

  it("não sobra placeholder, instrução nem subtítulo de modalidade", () => {
    for (const pagamento of [{ modalidade: "A", valorTotal: 1 }, { modalidade: "B", primeiraParcela: 1, mensalidade: 1 }] as const) {
      const texto = textoPuro(montarContrato(dados({ pagamento })));
      expect(placeholdersRestantes(texto)).toEqual([]);
      expect(texto).not.toMatch(/INSTRUÇÃO|MODALIDADE A|MODALIDADE B/);
    }
  });

  it("sem CNPJ, o trecho some da qualificação e da assinatura; complemento aparece quando preenchido", () => {
    const texto = textoPuro(montarContrato(dados({ contratante: { ...CONTRATANTE_TESTE, cnpj: "", complemento: "Loja 12" } })));
    expect(texto).toContain("inscrita no CPF sob o nº 529.982.247-25, com endereço na Rua das Flores, nº 100, Loja 12, Centro, Caruaru, PE");
    expect(texto).not.toContain("11.222.333/0001-81");
    const assinatura = texto.split("\n").slice(-25).join("\n");
    expect(assinatura.match(/^CNPJ:/gm)).toHaveLength(1); // só o da contratada
  });

  it("parâmetros mudam o texto com extenso e concordância", () => {
    const p = { ...PARAMETROS_PADRAO, encontrosSemanais: 1, diasTrafego: 60, vigenciaMeses: 6, permanenciaMeses: 2, reunioesIndividuais: 2, foro: "Recife/PE" };
    const texto = textoPuro(montarContrato(dados({ parametros: p })));
    expect(texto).toContain("1 (um) encontro semanal em grupo");
    expect(texto).toContain("4. DOS 60 DIAS GRATUITOS DE GESTÃO DE TRÁFEGO PAGO");
    expect(texto).toContain("60 (sessenta) dias gratuitos de gestão");
    expect(texto).toContain("b) 5 (cinco) mensalidades subsequentes no valor de R$ 397,00");
    expect(texto).toContain("vigência de 6 (seis) meses");
    expect(texto).toContain("permanência mínima de 2 (dois) meses, correspondentes à primeira parcela e à 1 (uma) mensalidade subsequente.");
    expect(texto).toContain("2 (duas) reuniões individuais destinadas à compreensão");
    expect(texto).toContain("foro da comarca de Recife/PE");
  });

  it("data em branco no rascunho e por extenso na geração", () => {
    expect(textoPuro(montarContrato(dados({ dataAssinatura: null })))).toContain("Caruaru/PE, ____ de __________________ de ______.");
    expect(dataPorExtenso("2027-01-01")).toBe("1º de janeiro de 2027");
  });

  it("total da modalidade B", () => {
    expect(totalModalidadeB(99700, 39700, 12)).toBe(536400);
  });
});

describe("validação", () => {
  it("contratante válida e inválida", () => {
    expect(validarContratante(CONTRATANTE_TESTE)).toEqual({});
    const e = validarContratante({ ...CONTRATANTE_TESTE, cpf: "123", uf: "XX", cnpj: "123" });
    expect(Object.keys(e).sort()).toEqual(["cnpj", "cpf", "uf"]);
  });

  it("contratada vazia bloqueia", () => {
    expect(Object.keys(validarContratada({ razaoSocial: "", cnpj: "", endereco: "", cep: "", email: "", representante: "" }))).toHaveLength(6);
    expect(validarContratada(CONTRATADA_TESTE)).toEqual({});
  });

  it("parâmetros", () => {
    expect(validarParametros(PARAMETROS_PADRAO)).toEqual({});
    const p = normalizarParametros({ vigenciaMeses: "12", permanenciaMeses: "13", suporteHoraFim: "8" });
    expect(Object.keys(validarParametros(p)).sort()).toEqual(["permanenciaMeses", "suporteHoraFim"]);
  });
});
