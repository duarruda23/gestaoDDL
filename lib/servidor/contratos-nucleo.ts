import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Banco } from "@/db";
import { configContrato, contratantes, contratos, eventosContrato, linksPreenchimento, usuarios } from "@/db/schema";
import { gerarPdf } from "@/lib/contratos/arquivos";
import { MODELO_ATUAL, montarContrato } from "@/lib/contratos/modelos";
import { placeholdersRestantes, temLacuna, textoPuro } from "@/lib/contratos/motor";
import {
  CONTRATANTE_VAZIA,
  ROTULOS_CONTRATADA,
  normalizarContratada,
  normalizarContratante,
  normalizarParametros,
  validarContratada,
  validarContratante,
  validarPagamento,
  validarParametros,
  vazio,
  type Contratada,
  type Contratante,
  type DadosContrato,
  type Erros,
  type Pagamento,
  type Parametros,
} from "@/lib/contratos/tipos";
import { cnpjValido, emailValido, soDigitos } from "@/lib/contratos/documentos";
import { pastaAnexos } from "./anexos-nucleo";
import { podeGerirContratos } from "./permissoes";
import type { Resultado } from "./tarefas-nucleo";

// Gerador de contrato da Mentoria (08/12/2026). Regras no servidor, testadas com PGlite.
// Quem pode: só o dono e quem gerencia acessos (o contrato tem CPF e endereço).
// A aluna só mexe nos próprios dados, pelo link com token, enquanto o contrato é rascunho.

type Conta = Parameters<typeof podeGerirContratos>[0];
type Status = (typeof contratos.$inferSelect)["status"];

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/;
const SEM_PERMISSAO = "Só o Ítalo e quem gerencia acessos podem mexer em contratos.";
export const VALIDADE_LINK_DIAS = 7;
export const TAMANHO_MAXIMO_ASSINADO = 8 * 1024 * 1024;

export const ROTULO_STATUS: Record<Status, string> = {
  rascunho: "Rascunho",
  gerado: "Gerado",
  enviado: "Enviado",
  assinado: "Assinado",
  cancelado: "Cancelado",
};

function recusar(conta: Conta): { ok: false; motivo: string } | null {
  return podeGerirContratos(conta) ? null : { ok: false, motivo: SEM_PERMISSAO };
}

async function evento(tx: Banco | Parameters<Parameters<Banco["transaction"]>[0]>[0], contratoId: string, tipo: string, detalhe: string, autorId: string | null, ip?: string) {
  await tx.insert(eventosContrato).values({ contratoId, tipo, detalhe, autorId, ip: ip ?? null });
}

// ---------- Configuração ----------

export interface Config {
  contratada: Contratada;
  parametros: Parametros;
  faltando: string[]; // rótulos dos dados da contratada que faltam (bloqueia a geração)
  atualizadoEm: Date | null;
}

export async function lerConfig(banco: Banco): Promise<Config> {
  const [linha] = await banco.select().from(configContrato).where(eq(configContrato.id, 1)).limit(1);
  const contratada = normalizarContratada((linha?.contratada ?? {}) as Record<string, unknown>);
  const parametros = normalizarParametros((linha?.parametros ?? {}) as Record<string, unknown>);
  const erros = validarContratada(contratada);
  return {
    contratada,
    parametros,
    faltando: (Object.keys(erros) as (keyof Contratada)[]).map((k) => ROTULOS_CONTRATADA[k]),
    atualizadoEm: linha?.atualizadoEm ?? null,
  };
}

// Os dados da contratada podem ser salvos aos poucos (o que já se sabe), mas o que for
// preenchido precisa estar certo. Parâmetros sempre completos e válidos.
export async function salvarConfig(
  banco: Banco,
  conta: Conta,
  entrada: { contratada: Record<string, unknown>; parametros: Record<string, unknown> }
): Promise<Resultado | ({ ok: false; motivo: string; erros: Erros<Contratada> & Erros<Parametros> })> {
  const r = recusar(conta);
  if (r) return r;
  const contratada = normalizarContratada(entrada.contratada);
  const parametros = normalizarParametros(entrada.parametros);
  const erros: Record<string, string> = { ...validarParametros(parametros) };
  if (contratada.cnpj && !cnpjValido(contratada.cnpj)) erros.cnpj = "CNPJ inválido.";
  if (contratada.cep && contratada.cep.length !== 8) erros.cep = "CEP precisa ter 8 dígitos.";
  if (contratada.email && !emailValido(contratada.email)) erros.email = "E-mail inválido.";
  if (!vazio(erros)) return { ok: false, motivo: "Corrija os campos marcados.", erros };
  await banco
    .insert(configContrato)
    .values({ id: 1, contratada, parametros, atualizadoPorId: conta.id, atualizadoEm: new Date() })
    .onConflictDoUpdate({ target: configContrato.id, set: { contratada, parametros, atualizadoPorId: conta.id, atualizadoEm: new Date() } });
  return { ok: true };
}

// ---------- Rascunho ----------

export interface EntradaRascunho {
  contratante: Record<string, unknown>;
  pagamento: Pagamento;
  dataPrimeiroPagamento?: string | null;
}

function colunasPagamento(p: Pagamento) {
  return p.modalidade === "A"
    ? { modalidade: "A" as const, valorTotal: p.valorTotal, primeiraParcela: null, mensalidade: null }
    : { modalidade: "B" as const, valorTotal: null, primeiraParcela: p.primeiraParcela, mensalidade: p.mensalidade };
}

function conferirEntrada(e: EntradaRascunho): string | null {
  const recusa = validarPagamento(e.pagamento);
  if (recusa) return recusa;
  if (e.dataPrimeiroPagamento && !FORMATO_DATA.test(e.dataPrimeiroPagamento)) return "Data do primeiro pagamento inválida.";
  return null;
}

export async function criarRascunho(banco: Banco, conta: Conta, entrada: EntradaRascunho, substituiId: string | null = null): Promise<Resultado<{ id: string }>> {
  const r = recusar(conta);
  if (r) return r;
  const recusa = conferirEntrada(entrada);
  if (recusa) return { ok: false, motivo: recusa };
  const contratante = normalizarContratante(entrada.contratante);
  const id = await banco.transaction(async (tx) => {
    const [c] = await tx
      .insert(contratos)
      .values({
        rascunhoContratante: contratante,
        ...colunasPagamento(entrada.pagamento),
        dataPrimeiroPagamento: entrada.dataPrimeiroPagamento || null,
        substituiId,
        criadoPorId: conta.id,
      })
      .returning({ id: contratos.id });
    await evento(tx, c.id, "criado", substituiId ? "Rascunho criado como nova versão" : "Rascunho criado", conta.id);
    return c.id;
  });
  return { ok: true, id };
}

export async function contratoPorId(banco: Banco, id: string) {
  if (!FORMATO_UUID.test(id)) return null;
  const [c] = await banco.select().from(contratos).where(eq(contratos.id, id)).limit(1);
  return c ?? null;
}

export async function atualizarRascunho(banco: Banco, conta: Conta, id: string, entrada: EntradaRascunho): Promise<Resultado> {
  const r = recusar(conta);
  if (r) return r;
  const recusa = conferirEntrada(entrada);
  if (recusa) return { ok: false, motivo: recusa };
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status !== "rascunho") return { ok: false, motivo: "Só dá para editar rascunho. Para corrigir um contrato gerado, crie uma nova versão." };
  await banco.transaction(async (tx) => {
    await tx
      .update(contratos)
      .set({
        rascunhoContratante: normalizarContratante(entrada.contratante),
        ...colunasPagamento(entrada.pagamento),
        dataPrimeiroPagamento: entrada.dataPrimeiroPagamento || null,
        atualizadoEm: new Date(),
      })
      .where(eq(contratos.id, id));
    await evento(tx, id, "editado", "Rascunho salvo", conta.id);
  });
  return { ok: true };
}

export function pagamentoDoContrato(c: typeof contratos.$inferSelect): Pagamento {
  return c.modalidade === "A"
    ? { modalidade: "A", valorTotal: c.valorTotal ?? 0 }
    : { modalidade: "B", primeiraParcela: c.primeiraParcela ?? 0, mensalidade: c.mensalidade ?? 0 };
}

// ---------- Geração ----------

export function numeroDoContrato(ano: string, seq: number): string {
  return `DDL-${ano}-${String(seq).padStart(4, "0")}`;
}

function sha256(b: Uint8Array): string {
  return createHash("sha256").update(b).digest("hex");
}

// Chave no volume: contratos/<id do contrato>/<uuid>.pdf
function caminhoArquivo(chave: string): string {
  const m = /^contratos\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.pdf$/i.exec(chave);
  if (!m || !FORMATO_UUID.test(m[1]) || !FORMATO_UUID.test(m[2])) throw new Error("Chave de arquivo de contrato inválida.");
  return path.join(/*turbopackIgnore: true*/ pastaAnexos(), "contratos", m[1], `${m[2]}.pdf`);
}

async function gravarPdf(contratoId: string, bytes: Uint8Array): Promise<string> {
  const chave = `contratos/${contratoId}/${randomUUID()}.pdf`;
  const destino = caminhoArquivo(chave);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, bytes, { flag: "wx" });
  return chave;
}

export async function lerArquivoContrato(chave: string): Promise<Buffer> {
  return readFile(caminhoArquivo(chave));
}

// O que falta para gerar (vazio = pode gerar). Usado na tela e na geração.
export function pendenciasParaGerar(c: typeof contratos.$inferSelect, config: Config): string[] {
  const p: string[] = [];
  if (config.faltando.length) p.push(`Faltam dados da contratada na configuração: ${config.faltando.join(", ")}.`);
  if (!vazio(validarParametros(config.parametros))) p.push("Os parâmetros da configuração têm erro.");
  const e = validarContratante(normalizarContratante(c.rascunhoContratante as Record<string, unknown>));
  if (!vazio(e)) p.push(`Dados da contratante incompletos ou inválidos: ${Object.values(e).join(" ")}`);
  const pg = validarPagamento(pagamentoDoContrato(c));
  if (pg) p.push(pg);
  return p;
}

export async function gerarContrato(banco: Banco, conta: Conta, id: string, hoje: string, agora = new Date()): Promise<Resultado<{ numero: string }>> {
  const r = recusar(conta);
  if (r) return r;
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status !== "rascunho") return { ok: false, motivo: "Este contrato já foi gerado." };
  const config = await lerConfig(banco);
  const pendencias = pendenciasParaGerar(c, config);
  if (pendencias.length) return { ok: false, motivo: pendencias.join(" ") };

  const contratante = normalizarContratante(c.rascunhoContratante as Record<string, unknown>);
  const dados: DadosContrato = {
    contratante,
    contratada: config.contratada,
    parametros: config.parametros,
    pagamento: pagamentoDoContrato(c),
    dataAssinatura: hoje,
  };
  const blocos = montarContrato(dados, MODELO_ATUAL);
  const sobra = placeholdersRestantes(textoPuro(blocos));
  if (sobra.length || temLacuna(blocos)) return { ok: false, motivo: `O texto ainda tem campos sem preencher. ${sobra.join(", ")}`.trim() };

  const resultado = await banco.execute<{ seq: string }>(sql`select nextval('contratos_numero_seq') as seq`);
  const seq = (resultado as unknown as { rows: { seq: string }[] }).rows[0].seq;
  const numero = numeroDoContrato(hoje.slice(0, 4), Number(seq));
  const pdf = await gerarPdf(blocos, { titulo: `Contrato ${numero}`, criadoEm: agora });
  const chave = await gravarPdf(id, pdf);

  try {
    await banco.transaction(async (tx) => {
      // Cadastro da contratante: cria ou atualiza pelo CPF.
      const [ct] = await tx
        .insert(contratantes)
        .values({ cpf: contratante.cpf, dados: contratante, nome: contratante.nome, criadoPorId: conta.id })
        .onConflictDoUpdate({ target: contratantes.cpf, set: { dados: contratante, nome: contratante.nome, atualizadoEm: agora } })
        .returning({ id: contratantes.id });
      const [atualizado] = await tx
        .update(contratos)
        .set({
          status: "gerado",
          numero,
          contratanteId: ct.id,
          modeloVersao: MODELO_ATUAL,
          dados,
          arquivoPdf: chave,
          hashPdf: sha256(pdf),
          geradoEm: agora,
          geradoPorId: conta.id,
          atualizadoEm: agora,
        })
        .where(and(eq(contratos.id, id), eq(contratos.status, "rascunho")))
        .returning({ id: contratos.id });
      if (!atualizado) throw new Error("CONCORRENCIA");
      await evento(tx, id, "gerado", `Contrato ${numero} gerado (modelo ${MODELO_ATUAL})`, conta.id);
      // Nova versão: a anterior sai de vigor, com o motivo registrado.
      if (c.substituiId) {
        const [antigo] = await tx
          .update(contratos)
          .set({ status: "cancelado", canceladoEm: agora, motivoCancelamento: `Substituído por ${numero}`, atualizadoEm: agora })
          .where(and(eq(contratos.id, c.substituiId), inArray(contratos.status, ["gerado", "enviado", "assinado"])))
          .returning({ id: contratos.id });
        if (antigo) await evento(tx, antigo.id, "cancelado", `Substituído por ${numero}`, conta.id);
      }
    });
  } catch (erro) {
    await rm(caminhoArquivo(chave), { force: true });
    if (erro instanceof Error && erro.message === "CONCORRENCIA") return { ok: false, motivo: "Este contrato já foi gerado." };
    throw erro;
  }
  return { ok: true, numero };
}

// ---------- Depois de gerado ----------

export async function marcarEnviado(banco: Banco, conta: Conta, id: string): Promise<Resultado> {
  const r = recusar(conta);
  if (r) return r;
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status !== "gerado") return { ok: false, motivo: "Só contrato gerado pode ser marcado como enviado." };
  await banco.transaction(async (tx) => {
    await tx.update(contratos).set({ status: "enviado", enviadoEm: new Date(), atualizadoEm: new Date() }).where(eq(contratos.id, id));
    await evento(tx, id, "enviado", "Marcado como enviado para a aluna", conta.id);
  });
  return { ok: true };
}

function limparNome(nome: string): string {
  const base = nome.replace(/[\\/]/g, "_").replace(/[\u0000-\u001f"]/g, "").trim();
  return (base || "contrato-assinado.pdf").slice(0, 150);
}

export async function anexarAssinado(
  banco: Banco,
  conta: Conta,
  id: string,
  arquivo: { nome: string; tipo: string; bytes: Uint8Array }
): Promise<Resultado> {
  const r = recusar(conta);
  if (r) return r;
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status !== "gerado" && c.status !== "enviado") return { ok: false, motivo: "Só dá para anexar o assinado em contrato gerado ou enviado." };
  if (!arquivo.bytes.byteLength) return { ok: false, motivo: "Arquivo vazio." };
  if (arquivo.bytes.byteLength > TAMANHO_MAXIMO_ASSINADO) return { ok: false, motivo: "Arquivo acima de 8 MB." };
  const cabecalho = Buffer.from(arquivo.bytes.subarray(0, 5)).toString("latin1");
  if (arquivo.tipo !== "application/pdf" || cabecalho !== "%PDF-") return { ok: false, motivo: "Envie o contrato assinado em PDF." };

  const chave = await gravarPdf(id, arquivo.bytes);
  const nome = limparNome(arquivo.nome);
  try {
    await banco.transaction(async (tx) => {
      await tx
        .update(contratos)
        .set({ status: "assinado", arquivoAssinado: chave, nomeArquivoAssinado: nome, hashAssinado: sha256(arquivo.bytes), assinadoEm: new Date(), atualizadoEm: new Date() })
        .where(eq(contratos.id, id));
      await evento(tx, id, "assinado", `PDF assinado anexado: ${nome}`, conta.id);
    });
  } catch (erro) {
    await rm(caminhoArquivo(chave), { force: true });
    throw erro;
  }
  return { ok: true };
}

export async function cancelarContrato(banco: Banco, conta: Conta, id: string, motivo: string): Promise<Resultado> {
  const r = recusar(conta);
  if (r) return r;
  const m = motivo.replace(/\s+/g, " ").trim().slice(0, 300);
  if (m.length < 3) return { ok: false, motivo: "Diga o motivo do cancelamento." };
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status === "cancelado") return { ok: false, motivo: "Este contrato já está cancelado." };
  await banco.transaction(async (tx) => {
    await tx.update(contratos).set({ status: "cancelado", canceladoEm: new Date(), motivoCancelamento: m, atualizadoEm: new Date() }).where(eq(contratos.id, id));
    await tx.update(linksPreenchimento).set({ revogadoEm: new Date() }).where(and(eq(linksPreenchimento.contratoId, id), isNull(linksPreenchimento.usadoEm), isNull(linksPreenchimento.revogadoEm)));
    await evento(tx, id, "cancelado", m, conta.id);
  });
  return { ok: true };
}

// Corrigir um contrato gerado: novo rascunho com os mesmos dados, que substitui o anterior ao ser gerado.
export async function novaVersao(banco: Banco, conta: Conta, id: string): Promise<Resultado<{ id: string }>> {
  const r = recusar(conta);
  if (r) return r;
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status === "rascunho" || c.status === "cancelado") return { ok: false, motivo: "Só contrato gerado, enviado ou assinado ganha nova versão." };
  const [aberta] = await banco
    .select({ id: contratos.id })
    .from(contratos)
    .where(and(eq(contratos.substituiId, id), eq(contratos.status, "rascunho")))
    .limit(1);
  if (aberta) return { ok: true, id: aberta.id }; // já existe uma nova versão em rascunho
  const dados = c.dados as DadosContrato;
  const novo = await criarRascunho(banco, conta, { contratante: { ...dados.contratante }, pagamento: dados.pagamento, dataPrimeiroPagamento: c.dataPrimeiroPagamento }, id);
  if (novo.ok) await evento(banco, id, "nova_versao", "Nova versão criada em rascunho", conta.id);
  return novo;
}

export async function registrarDownload(banco: Banco, conta: Conta, id: string, formato: "PDF" | "DOCX" | "PDF assinado"): Promise<void> {
  await evento(banco, id, "baixado", `Baixou o ${formato}`, conta.id);
}

// ---------- Link para a aluna preencher ----------

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function criarLink(banco: Banco, conta: Conta, id: string, agora = new Date()): Promise<Resultado<{ token: string; expiraEm: Date }>> {
  const r = recusar(conta);
  if (r) return r;
  const c = await contratoPorId(banco, id);
  if (!c) return { ok: false, motivo: "Contrato não encontrado." };
  if (c.status !== "rascunho") return { ok: false, motivo: "O link só pode ser criado enquanto o contrato é rascunho." };
  const token = randomBytes(32).toString("base64url");
  const expiraEm = new Date(agora.getTime() + VALIDADE_LINK_DIAS * 86_400_000);
  await banco.transaction(async (tx) => {
    // Um link ativo por vez: o anterior deixa de valer.
    await tx.update(linksPreenchimento).set({ revogadoEm: agora }).where(and(eq(linksPreenchimento.contratoId, id), isNull(linksPreenchimento.usadoEm), isNull(linksPreenchimento.revogadoEm)));
    await tx.insert(linksPreenchimento).values({ contratoId: id, tokenHash: hashToken(token), expiraEm, criadoPorId: conta.id, criadoEm: agora });
    await evento(tx, id, "link_criado", `Link para a aluna preencher, válido por ${VALIDADE_LINK_DIAS} dias`, conta.id);
  });
  return { ok: true, token, expiraEm };
}

export interface LinkAberto {
  contratoId: string;
  linkId: string;
  contratante: Contratante;
  pagamento: Pagamento;
  config: Config;
}

async function abrirLink(banco: Banco, token: string, agora: Date): Promise<Resultado<{ link: LinkAberto }>> {
  const invalido = { ok: false as const, motivo: "Este link não vale mais. Peça um novo para a equipe do Donas de Loja." };
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return invalido;
  const [l] = await banco.select().from(linksPreenchimento).where(eq(linksPreenchimento.tokenHash, hashToken(token))).limit(1);
  if (!l) return invalido;
  if (l.usadoEm) return { ok: false, motivo: "Seus dados já foram enviados por este link. Obrigado! Se precisar corrigir algo, fale com a equipe." };
  if (l.revogadoEm || l.expiraEm <= agora) return invalido;
  const c = await contratoPorId(banco, l.contratoId);
  if (!c || c.status !== "rascunho") return invalido;
  return {
    ok: true,
    link: {
      contratoId: c.id,
      linkId: l.id,
      contratante: { ...CONTRATANTE_VAZIA, ...normalizarContratante(c.rascunhoContratante as Record<string, unknown>) },
      pagamento: pagamentoDoContrato(c),
      config: await lerConfig(banco),
    },
  };
}

export async function lerLink(banco: Banco, token: string, agora = new Date()) {
  return abrirLink(banco, token, agora);
}

export async function enviarPeloLink(
  banco: Banco,
  token: string,
  entrada: Record<string, unknown>,
  ip: string,
  agora = new Date()
): Promise<Resultado | { ok: false; motivo: string; erros: Erros<Contratante> }> {
  const aberto = await abrirLink(banco, token, agora);
  if (!aberto.ok) return aberto;
  const contratante = normalizarContratante(entrada);
  const erros = validarContratante(contratante);
  if (!vazio(erros)) return { ok: false, motivo: "Confira os campos marcados.", erros };
  const { link } = aberto;
  const usou = await banco.transaction(async (tx) => {
    const [l] = await tx
      .update(linksPreenchimento)
      .set({ usadoEm: agora })
      .where(and(eq(linksPreenchimento.id, link.linkId), isNull(linksPreenchimento.usadoEm), isNull(linksPreenchimento.revogadoEm)))
      .returning({ id: linksPreenchimento.id });
    if (!l) return false;
    const [c] = await tx
      .update(contratos)
      .set({ rascunhoContratante: contratante, atualizadoEm: agora })
      .where(and(eq(contratos.id, link.contratoId), eq(contratos.status, "rascunho")))
      .returning({ id: contratos.id });
    if (!c) throw new Error("O contrato mudou enquanto a aluna preenchia.");
    await evento(tx, link.contratoId, "preenchido_pela_aluna", `A aluna preencheu os dados pelo link (${contratante.nome})`, null, ip);
    return true;
  });
  if (!usou) return { ok: false, motivo: "Seus dados já foram enviados por este link." };
  return { ok: true };
}

// ---------- Leitura ----------

export interface ContratoLista {
  id: string;
  numero: string | null;
  status: Status;
  nome: string;
  loja: string;
  modalidade: "A" | "B";
  valor: number; // total em centavos
  contratanteId: string | null;
  criadoEm: Date;
  geradoEm: Date | null;
}

export function valorTotalDoContrato(c: { modalidade: "A" | "B"; valorTotal: number | null; primeiraParcela: number | null; mensalidade: number | null }, vigenciaMeses: number): number {
  if (c.modalidade === "A") return c.valorTotal ?? 0;
  return (c.primeiraParcela ?? 0) + (vigenciaMeses - 1) * (c.mensalidade ?? 0);
}

export async function listarContratos(banco: Banco, filtro: { busca?: string; contratanteId?: string; status?: Status } = {}): Promise<ContratoLista[]> {
  const condicoes: SQL[] = [];
  if (filtro.status) condicoes.push(eq(contratos.status, filtro.status));
  if (filtro.contratanteId && FORMATO_UUID.test(filtro.contratanteId)) condicoes.push(eq(contratos.contratanteId, filtro.contratanteId));
  const busca = filtro.busca?.trim().slice(0, 80);
  if (busca) {
    const like = `%${busca.replace(/[%_\\]/g, (x) => `\\${x}`)}%`;
    const cpf = soDigitos(busca);
    const ou = [
      ilike(contratos.numero, like),
      sql`${contratos.rascunhoContratante}->>'nome' ilike ${like}`,
      sql`${contratos.rascunhoContratante}->>'loja' ilike ${like}`,
    ];
    if (cpf.length >= 3) ou.push(sql`${contratos.rascunhoContratante}->>'cpf' like ${`${cpf}%`}`);
    condicoes.push(or(...ou)!);
  }
  const config = await lerConfig(banco);
  const linhas = await banco
    .select()
    .from(contratos)
    .where(condicoes.length ? and(...condicoes) : undefined)
    .orderBy(desc(contratos.criadoEm))
    .limit(200);
  return linhas.map((c) => {
    const ct = c.rascunhoContratante as Partial<Contratante>;
    const vigencia = (c.dados as DadosContrato | null)?.parametros.vigenciaMeses ?? config.parametros.vigenciaMeses;
    return {
      id: c.id,
      numero: c.numero,
      status: c.status,
      nome: ct.nome || "(sem nome ainda)",
      loja: ct.loja || "",
      modalidade: c.modalidade,
      valor: valorTotalDoContrato(c, vigencia),
      contratanteId: c.contratanteId,
      criadoEm: c.criadoEm,
      geradoEm: c.geradoEm,
    };
  });
}

export async function detalheContrato(banco: Banco, id: string) {
  const c = await contratoPorId(banco, id);
  if (!c) return null;
  const autor = usuarios;
  const eventos = await banco
    .select({ id: eventosContrato.id, tipo: eventosContrato.tipo, detalhe: eventosContrato.detalhe, criadoEm: eventosContrato.criadoEm, autor: autor.nome })
    .from(eventosContrato)
    .leftJoin(autor, eq(autor.id, eventosContrato.autorId))
    .where(eq(eventosContrato.contratoId, id))
    .orderBy(desc(eventosContrato.id));
  const [linkAtivo] = await banco
    .select({ expiraEm: linksPreenchimento.expiraEm, criadoEm: linksPreenchimento.criadoEm })
    .from(linksPreenchimento)
    .where(and(eq(linksPreenchimento.contratoId, id), isNull(linksPreenchimento.usadoEm), isNull(linksPreenchimento.revogadoEm)))
    .orderBy(desc(linksPreenchimento.criadoEm))
    .limit(1);
  const [gerador] = c.geradoPorId ? await banco.select({ nome: usuarios.nome }).from(usuarios).where(eq(usuarios.id, c.geradoPorId)).limit(1) : [];
  const [substituto] = await banco
    .select({ id: contratos.id, numero: contratos.numero, status: contratos.status })
    .from(contratos)
    .where(eq(contratos.substituiId, id))
    .orderBy(desc(contratos.criadoEm))
    .limit(1);
  const [substituido] = c.substituiId
    ? await banco.select({ id: contratos.id, numero: contratos.numero }).from(contratos).where(eq(contratos.id, c.substituiId)).limit(1)
    : [];
  return {
    contrato: c,
    contratante: { ...CONTRATANTE_VAZIA, ...normalizarContratante(c.rascunhoContratante as Record<string, unknown>) },
    pagamento: pagamentoDoContrato(c),
    eventos,
    linkAtivo: linkAtivo && linkAtivo.expiraEm > new Date() ? linkAtivo : null,
    geradoPor: gerador?.nome ?? null,
    substituto: substituto ?? null,
    substituido: substituido ?? null,
  };
}

export interface ContratanteResumo {
  id: string;
  nome: string;
  loja: string;
  cpf: string;
  dados: Contratante;
}

export async function buscarContratantes(banco: Banco, conta: Conta, termo: string): Promise<ContratanteResumo[]> {
  if (!podeGerirContratos(conta)) return [];
  const t = termo.trim().slice(0, 80);
  if (t.length < 2) return [];
  const like = `%${t.replace(/[%_\\]/g, (x) => `\\${x}`)}%`;
  const cpf = soDigitos(t);
  const ou = [ilike(contratantes.nome, like), sql`${contratantes.dados}->>'loja' ilike ${like}`, sql`${contratantes.dados}->>'email' ilike ${like}`];
  if (cpf.length >= 3) ou.push(sql`${contratantes.cpf} like ${`${cpf}%`}`);
  const linhas = await banco.select().from(contratantes).where(or(...ou)).orderBy(contratantes.nome).limit(8);
  return linhas.map((l) => {
    const dados = normalizarContratante(l.dados as Record<string, unknown>);
    return { id: l.id, nome: l.nome, loja: dados.loja, cpf: l.cpf, dados };
  });
}

export async function contratantePorId(banco: Banco, id: string) {
  if (!FORMATO_UUID.test(id)) return null;
  const [l] = await banco.select().from(contratantes).where(eq(contratantes.id, id)).limit(1);
  return l ? { id: l.id, dados: normalizarContratante(l.dados as Record<string, unknown>) } : null;
}

// Aviso: este CPF já tem contrato em vigor (gerado, enviado ou assinado)?
export async function contratosEmVigorDoCpf(banco: Banco, cpf: string, excetoId?: string): Promise<{ id: string; numero: string | null }[]> {
  const d = soDigitos(cpf);
  if (d.length !== 11) return [];
  const linhas = await banco
    .select({ id: contratos.id, numero: contratos.numero })
    .from(contratos)
    .where(and(inArray(contratos.status, ["gerado", "enviado", "assinado"]), sql`${contratos.rascunhoContratante}->>'cpf' = ${d}`));
  return linhas.filter((l) => l.id !== excetoId);
}
