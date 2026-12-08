// Tipos e regras de validação do gerador de contrato. Puro: vale no
// formulário (navegador), na página da aluna e no servidor.

import {
  UFS,
  cepValido,
  cnpjValido,
  cpfValido,
  emailValido,
  normalizarCnpj,
  normalizarWhatsapp,
  soDigitos,
  whatsappValido,
} from "./documentos";

// Contratante: sempre pessoa física + nome da loja (decisão de 08/12/2026).
export interface Contratante {
  nome: string;
  loja: string;
  cpf: string; // só dígitos
  cnpj: string; // opcional; normalizado (maiúsculas, sem pontuação) ou ""
  cep: string; // só dígitos
  rua: string;
  numero: string;
  complemento: string; // opcional
  bairro: string;
  cidade: string;
  uf: string;
  email: string;
  whatsapp: string; // só dígitos, DDD + número
}

export interface Contratada {
  razaoSocial: string;
  cnpj: string;
  endereco: string; // endereço completo da sede (rua, número, bairro, cidade/UF)
  cep: string;
  email: string;
  representante: string;
}

// Parâmetros do texto que viraram configuração (padrão = valor do modelo de 08/12/2026).
export interface Parametros {
  encontrosSemanais: number;
  plataformaMentorias: string;
  hotmartAnos: number;
  diasTrafego: number;
  reunioesIndividuais: number;
  diasDiagnostico: number;
  suporteDias: string;
  suporteHoraInicio: number;
  suporteHoraFim: number;
  vigenciaMeses: number;
  permanenciaMeses: number;
  compensacaoPercentual: number;
  diasSuspensao: number;
  diasArrependimento: number;
  diasAvisoPrevio: number;
  diasSanarDescumprimento: number;
  foro: string;
  cidadeAssinatura: string;
}

export const PARAMETROS_PADRAO: Parametros = {
  encontrosSemanais: 3,
  plataformaMentorias: "Google Meet",
  hotmartAnos: 1,
  diasTrafego: 30,
  reunioesIndividuais: 1,
  diasDiagnostico: 10,
  suporteDias: "segunda a sexta-feira",
  suporteHoraInicio: 9,
  suporteHoraFim: 18,
  vigenciaMeses: 12,
  permanenciaMeses: 6,
  compensacaoPercentual: 50,
  diasSuspensao: 10,
  diasArrependimento: 7,
  diasAvisoPrevio: 30,
  diasSanarDescumprimento: 10,
  foro: "Caruaru/PE",
  cidadeAssinatura: "Caruaru/PE",
};

export const CONTRATADA_VAZIA: Contratada = { razaoSocial: "", cnpj: "", endereco: "", cep: "", email: "", representante: "" };

export const CONTRATANTE_VAZIA: Contratante = {
  nome: "", loja: "", cpf: "", cnpj: "", cep: "", rua: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "", email: "", whatsapp: "",
};

export type Modalidade = "A" | "B";

export type Pagamento =
  | { modalidade: "A"; valorTotal: number } // centavos
  | { modalidade: "B"; primeiraParcela: number; mensalidade: number }; // centavos

// Tudo que o texto precisa. Congelado no contrato no momento da geração.
export interface DadosContrato {
  contratante: Contratante;
  contratada: Contratada;
  parametros: Parametros;
  pagamento: Pagamento;
  dataAssinatura: string | null; // YYYY-MM-DD; null = linha em branco (pré-visualização de rascunho)
}

export type Erros<T> = Partial<Record<keyof T, string>>;

// ---------- Normalização ----------

const texto = (v: unknown, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function normalizarContratante(v: Partial<Record<keyof Contratante, unknown>>): Contratante {
  return {
    nome: texto(v.nome, 150),
    loja: texto(v.loja, 150),
    cpf: soDigitos(texto(v.cpf, 20)),
    cnpj: normalizarCnpj(texto(v.cnpj, 30)),
    cep: soDigitos(texto(v.cep, 12)),
    rua: texto(v.rua, 150),
    numero: texto(v.numero, 20),
    complemento: texto(v.complemento, 80),
    bairro: texto(v.bairro, 100),
    cidade: texto(v.cidade, 100),
    uf: texto(v.uf, 2).toUpperCase(),
    email: texto(v.email, 150).toLowerCase(),
    whatsapp: normalizarWhatsapp(texto(v.whatsapp, 25)),
  };
}

export function normalizarContratada(v: Partial<Record<keyof Contratada, unknown>>): Contratada {
  return {
    razaoSocial: texto(v.razaoSocial, 200),
    cnpj: normalizarCnpj(texto(v.cnpj, 30)),
    endereco: texto(v.endereco, 300),
    cep: soDigitos(texto(v.cep, 12)),
    email: texto(v.email, 150).toLowerCase(),
    representante: texto(v.representante, 150),
  };
}

// ---------- Validação ----------

export function validarContratante(c: Contratante): Erros<Contratante> {
  const e: Erros<Contratante> = {};
  if (c.nome.length < 3) e.nome = "Informe o nome completo.";
  if (!c.loja) e.loja = "Informe o nome da loja.";
  if (!cpfValido(c.cpf)) e.cpf = "CPF inválido.";
  if (c.cnpj && !cnpjValido(c.cnpj)) e.cnpj = "CNPJ inválido. Deixe em branco se não tiver.";
  if (!cepValido(c.cep)) e.cep = "CEP precisa ter 8 dígitos.";
  if (!c.rua) e.rua = "Informe a rua.";
  if (!c.numero) e.numero = "Informe o número (ou s/n).";
  if (!c.bairro) e.bairro = "Informe o bairro.";
  if (!c.cidade) e.cidade = "Informe a cidade.";
  if (!(UFS as readonly string[]).includes(c.uf)) e.uf = "Escolha o estado.";
  if (!emailValido(c.email)) e.email = "E-mail inválido.";
  if (!whatsappValido(c.whatsapp)) e.whatsapp = "WhatsApp inválido. Use DDD + número.";
  return e;
}

export function validarContratada(c: Contratada): Erros<Contratada> {
  const e: Erros<Contratada> = {};
  if (!c.razaoSocial) e.razaoSocial = "Falta a razão social.";
  if (!cnpjValido(c.cnpj)) e.cnpj = c.cnpj ? "CNPJ inválido." : "Falta o CNPJ.";
  if (!c.endereco) e.endereco = "Falta o endereço da sede.";
  if (!cepValido(c.cep)) e.cep = c.cep ? "CEP precisa ter 8 dígitos." : "Falta o CEP.";
  if (!emailValido(c.email)) e.email = c.email ? "E-mail inválido." : "Falta o e-mail.";
  if (!c.representante) e.representante = "Falta o representante legal.";
  return e;
}

// Rótulos usados nos avisos ("Falta preencher na configuração: …").
export const ROTULOS_CONTRATADA: Record<keyof Contratada, string> = {
  razaoSocial: "razão social",
  cnpj: "CNPJ",
  endereco: "endereço da sede",
  cep: "CEP",
  email: "e-mail",
  representante: "representante legal",
};

const LIMITES: Record<keyof Parametros, [number, number] | "texto"> = {
  encontrosSemanais: [1, 14],
  plataformaMentorias: "texto",
  hotmartAnos: [1, 10],
  diasTrafego: [1, 365],
  reunioesIndividuais: [1, 20],
  diasDiagnostico: [1, 90],
  suporteDias: "texto",
  suporteHoraInicio: [0, 23],
  suporteHoraFim: [1, 24],
  vigenciaMeses: [2, 60],
  permanenciaMeses: [1, 60],
  compensacaoPercentual: [0, 100],
  diasSuspensao: [1, 90],
  diasArrependimento: [7, 90],
  diasAvisoPrevio: [1, 120],
  diasSanarDescumprimento: [1, 90],
  foro: "texto",
  cidadeAssinatura: "texto",
};

export function normalizarParametros(v: Partial<Record<keyof Parametros, unknown>>): Parametros {
  const p = { ...PARAMETROS_PADRAO };
  for (const chave of Object.keys(LIMITES) as (keyof Parametros)[]) {
    const bruto = v[chave];
    if (bruto === undefined || bruto === null || bruto === "") continue;
    if (LIMITES[chave] === "texto") (p as Record<string, unknown>)[chave] = texto(bruto, 120);
    else (p as Record<string, unknown>)[chave] = Number(bruto);
  }
  return p;
}

export function validarParametros(p: Parametros): Erros<Parametros> {
  const e: Erros<Parametros> = {};
  for (const chave of Object.keys(LIMITES) as (keyof Parametros)[]) {
    const lim = LIMITES[chave];
    const v = p[chave];
    if (lim === "texto") {
      if (!String(v).trim()) e[chave] = "Não pode ficar vazio.";
    } else if (!Number.isInteger(v) || (v as number) < lim[0] || (v as number) > lim[1]) {
      e[chave] = `Use um número inteiro entre ${lim[0]} e ${lim[1]}.`;
    }
  }
  if (!e.permanenciaMeses && !e.vigenciaMeses && p.permanenciaMeses > p.vigenciaMeses)
    e.permanenciaMeses = "A permanência mínima não pode passar da vigência.";
  if (!e.suporteHoraFim && !e.suporteHoraInicio && p.suporteHoraFim <= p.suporteHoraInicio)
    e.suporteHoraFim = "O fim do suporte precisa ser depois do início.";
  return e;
}

export const VALOR_MAXIMO = 100_000_000; // R$ 1 milhão, em centavos: trava contra erro de digitação

export function validarPagamento(p: Pagamento): string | null {
  const ok = (v: number) => Number.isInteger(v) && v > 0 && v <= VALOR_MAXIMO;
  if (p.modalidade === "A") return ok(p.valorTotal) ? null : "Informe o valor total.";
  if (!ok(p.primeiraParcela)) return "Informe o valor da primeira parcela.";
  if (!ok(p.mensalidade)) return "Informe o valor da mensalidade.";
  return null;
}

// Total da modalidade B: 1ª parcela + (vigência − 1) mensalidades.
export function totalModalidadeB(primeiraParcela: number, mensalidade: number, vigenciaMeses: number): number {
  return primeiraParcela + (vigenciaMeses - 1) * mensalidade;
}

export function vazio(e: object): boolean {
  return Object.keys(e).length === 0;
}
