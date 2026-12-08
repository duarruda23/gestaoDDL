// Motor do contrato: blocos de texto com trechos variáveis marcados e numeração
// automática das cláusulas e subcláusulas. Puro: roda no servidor (PDF/DOCX) e no
// navegador (pré-visualização).
//
// A numeração sai da ordem dos blocos: cada `clausula` vira "N.", cada `item`
// dentro dela vira "N.k.". Assim, quando a modalidade não escolhida sai, as
// condições gerais de pagamento são renumeradas sozinhas (6.4–6.7 na A, 6.5–6.8 na B).

export interface Segmento {
  texto: string;
  campo?: boolean; // trecho preenchido pelo sistema (destacado na pré-visualização)
  vazio?: boolean; // campo ainda sem valor (só acontece na pré-visualização de rascunho)
}

export type TipoBloco = "paragrafo" | "clausula" | "item" | "alinea" | "separador";

export interface Bloco {
  tipo: TipoBloco;
  segmentos: Segmento[];
}

// Bloco já numerado, pronto para PDF, DOCX ou tela.
export interface BlocoFinal {
  tipo: TipoBloco;
  numero: string | null; // "6.", "6.4." ou null
  segmentos: Segmento[];
}

type Valor = Segmento | Segmento[] | string;

// Template tag: t`texto ${v(campo)} mais texto`. Aceita segmentos, listas de
// segmentos (t aninhado) e strings simples (texto fixo).
export function t(partes: TemplateStringsArray, ...valores: Valor[]): Segmento[] {
  const saida: Segmento[] = [];
  const empurrar = (s: Segmento) => {
    if (!s.texto) return;
    const ultimo = saida[saida.length - 1];
    if (ultimo && !ultimo.campo && !s.campo) ultimo.texto += s.texto;
    else saida.push({ ...s });
  };
  partes.forEach((parte, i) => {
    empurrar({ texto: parte });
    if (i < valores.length) {
      const valor = valores[i];
      if (typeof valor === "string") empurrar({ texto: valor });
      else if (Array.isArray(valor)) valor.forEach(empurrar);
      else empurrar(valor);
    }
  });
  return saida;
}

// Marca um valor preenchido pelo sistema. Vazio vira uma linha para preencher (só em rascunho:
// a geração exige todos os dados).
export const LACUNA = "________";
export function v(texto: string): Segmento {
  return texto.trim() ? { texto, campo: true } : { texto: LACUNA, campo: true, vazio: true };
}

export function temLacuna(blocos: BlocoFinal[]): boolean {
  return blocos.some((b) => b.segmentos.some((s) => s.vazio));
}

export const par = (segmentos: Segmento[]): Bloco => ({ tipo: "paragrafo", segmentos });
export const clausula = (segmentos: Segmento[]): Bloco => ({ tipo: "clausula", segmentos });
export const item = (segmentos: Segmento[]): Bloco => ({ tipo: "item", segmentos });
export const alinea = (segmentos: Segmento[]): Bloco => ({ tipo: "alinea", segmentos });
export const sep = (): Bloco => ({ tipo: "separador", segmentos: [{ texto: "⸻" }] });

export function numerar(blocos: Bloco[]): BlocoFinal[] {
  let c = 0;
  let k = 0;
  return blocos.map((b) => {
    if (b.tipo === "clausula") {
      c += 1;
      k = 0;
      return { ...b, numero: `${c}.` };
    }
    if (b.tipo === "item") {
      if (!c) throw new Error("Item fora de cláusula no modelo do contrato.");
      k += 1;
      return { ...b, numero: `${c}.${k}.` };
    }
    return { ...b, numero: null };
  });
}

export function textoDoBloco(b: BlocoFinal): string {
  const corpo = b.segmentos.map((s) => s.texto).join("");
  return b.numero ? `${b.numero} ${corpo}` : corpo;
}

// Contrato em texto puro, um bloco por linha (base do teste de fidelidade e do hash).
export function textoPuro(blocos: BlocoFinal[]): string {
  return blocos.map(textoDoBloco).join("\n");
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// "2026-12-08" → "8 de dezembro de 2026"
export function dataPorExtenso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Data inválida: ${iso}`);
  const dia = Number(m[3]);
  return `${dia === 1 ? "1º" : dia} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

// Placeholders que não podem sobrar no texto final ("[NOME]", "[INSTRUÇÃO ...]").
export function placeholdersRestantes(texto: string): string[] {
  return texto.match(/\[[^\]]*\]/g) ?? [];
}
