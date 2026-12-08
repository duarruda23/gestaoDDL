// Números por extenso em português do Brasil, para o contrato da Mentoria.
// Puro (sem dependências): roda no servidor e no navegador (pré-visualização).
//
// Regras usadas:
// - "e" entre centenas, dezenas e unidades: "cento e vinte e três".
// - Entre grupos (mil, milhão), "e" só quando o grupo seguinte é menor que 100
//   ou é centena redonda: "mil e cem", "mil e cinquenta", "mil novecentos e noventa e sete".
// - "um milhão de reais" (milhão/milhões redondos levam "de" antes da moeda).
// - Gênero: "uma reunião", "duas mensalidades", "duzentas" etc.

export type Genero = "m" | "f";

const UNIDADES_M = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
const DEZ_A_DEZENOVE = ["dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS_M = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

function unidade(n: number, g: Genero): string {
  if (g === "f" && n === 1) return "uma";
  if (g === "f" && n === 2) return "duas";
  return UNIDADES_M[n];
}

function centena(n: number, g: Genero): string {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  const partes: string[] = [];
  if (c) {
    let palavra = CENTENAS_M[c];
    if (g === "f" && c >= 2) palavra = palavra.replace(/os$/, "as");
    partes.push(palavra);
  }
  if (resto) {
    if (resto < 10) partes.push(unidade(resto, g));
    else if (resto < 20) partes.push(DEZ_A_DEZENOVE[resto - 10]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u ? `${DEZENAS[d]} e ${unidade(u, g)}` : DEZENAS[d]);
    }
  }
  return partes.join(" e ");
}

const ESCALAS = [
  { singular: "", plural: "" },
  { singular: "mil", plural: "mil" },
  { singular: "milhão", plural: "milhões" },
  { singular: "bilhão", plural: "bilhões" },
];

// Inteiro não negativo (até 999 bilhões) por extenso.
export function inteiroPorExtenso(n: number, g: Genero = "m"): string {
  if (!Number.isInteger(n) || n < 0 || n >= 1e12) throw new Error(`Número fora do intervalo: ${n}`);
  if (n === 0) return "zero";
  const grupos: number[] = [];
  for (let x = n; x > 0; x = Math.floor(x / 1000)) grupos.push(x % 1000);

  const partes: { texto: string; valor: number }[] = [];
  for (let i = grupos.length - 1; i >= 0; i--) {
    const v = grupos[i];
    if (!v) continue;
    let texto: string;
    if (i === 0) texto = centena(v, g);
    else if (i === 1) texto = v === 1 ? "mil" : `${centena(v, g)} mil`; // "mil", não "um mil"
    else texto = `${centena(v, "m")} ${v === 1 ? ESCALAS[i].singular : ESCALAS[i].plural}`; // milhão é masculino
    partes.push({ texto, valor: v });
  }

  let saida = partes[0].texto;
  for (let k = 1; k < partes.length; k++) {
    const { texto, valor } = partes[k];
    const comE = k === partes.length - 1 && (valor < 100 || valor % 100 === 0);
    saida += comE ? ` e ${texto}` : ` ${texto}`;
  }
  return saida;
}

// Valor em centavos por extenso, em reais: 499790 → "quatro mil novecentos e noventa e sete reais e noventa centavos".
export function reaisPorExtenso(centavos: number): string {
  if (!Number.isInteger(centavos) || centavos < 0) throw new Error(`Valor inválido: ${centavos}`);
  const reais = Math.floor(centavos / 100);
  const cent = centavos % 100;
  const partes: string[] = [];
  if (reais) {
    const texto = inteiroPorExtenso(reais);
    const redondoMilhao = reais >= 1_000_000 && reais % 1_000_000 === 0;
    partes.push(`${texto}${redondoMilhao ? " de" : ""} ${reais === 1 ? "real" : "reais"}`);
  }
  if (cent) partes.push(`${inteiroPorExtenso(cent)} ${cent === 1 ? "centavo" : "centavos"}`);
  if (!partes.length) return "zero real";
  return partes.join(" e ");
}

// "R$ 4.997,90"
export function formatarReais(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const cent = String(centavos % 100).padStart(2, "0");
  return `R$ ${reais.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${cent}`;
}

// "1.234,56", "1234,5", "R$ 1.234", "1234.56" → centavos. Devolve null se não der para ler.
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$|\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); // "1.234" = mil duzentos e trinta e quatro
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [inteiro, dec = ""] = t.split(".");
  return Number(inteiro) * 100 + Number(dec.padEnd(2, "0"));
}

// "30 (trinta)"; com sufixo: quantidade(1, "f", "reunião", "reuniões") → "1 (uma) reunião".
export function numeroComExtenso(n: number, g: Genero = "m"): string {
  return `${n} (${inteiroPorExtenso(n, g)})`;
}

export function quantidade(n: number, g: Genero, singular: string, plural: string): string {
  return `${numeroComExtenso(n, g)} ${n === 1 ? singular : plural}`;
}
