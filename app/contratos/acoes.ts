"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { obterBanco } from "@/db";
import { exigirGestorContratos } from "@/lib/servidor/dal";
import {
  anexarAssinado,
  atualizarRascunho,
  buscarContratantes,
  cancelarContrato,
  criarLink,
  criarRascunho,
  gerarContrato,
  marcarEnviado,
  novaVersao,
  salvarConfig,
  type ContratanteResumo,
} from "@/lib/servidor/contratos-nucleo";
import { hojeEmRecife } from "@/lib/servidor/campanhas-nucleo";
import { lerReais } from "@/lib/contratos/extenso";
import { PARAMETROS_PADRAO, type Contratada, type Contratante, type Pagamento } from "@/lib/contratos/tipos";

// Server actions dos contratos. Todas começam pela DAL (exigirGestorContratos);
// as regras ficam no núcleo, testado (testes/contratos.test.ts).

export type EstadoAcao = { ok: boolean; mensagem: string | null; erros?: Record<string, string> };

const CAMPOS_CONTRATANTE: (keyof Contratante)[] = ["nome", "loja", "cpf", "cnpj", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf", "email", "whatsapp"];
const CAMPOS_CONTRATADA: (keyof Contratada)[] = ["razaoSocial", "cnpj", "endereco", "cep", "email", "representante"];

function lerContratante(dados: FormData, prefixo = ""): Record<string, unknown> {
  return Object.fromEntries(CAMPOS_CONTRATANTE.map((k) => [k, String(dados.get(`${prefixo}${k}`) ?? "")]));
}

function lerPagamento(dados: FormData): Pagamento | string {
  const modalidade = String(dados.get("modalidade") ?? "");
  if (modalidade === "A") {
    const valorTotal = lerReais(String(dados.get("valorTotal") ?? ""));
    if (valorTotal === null) return "Informe o valor total (ex.: 4.997,00).";
    return { modalidade: "A", valorTotal };
  }
  if (modalidade === "B") {
    const primeiraParcela = lerReais(String(dados.get("primeiraParcela") ?? ""));
    const mensalidade = lerReais(String(dados.get("mensalidade") ?? ""));
    if (primeiraParcela === null) return "Informe o valor da primeira parcela (ex.: 997,00).";
    if (mensalidade === null) return "Informe o valor da mensalidade (ex.: 397,00).";
    return { modalidade: "B", primeiraParcela, mensalidade };
  }
  return "Escolha a modalidade de pagamento.";
}

export async function salvarRascunhoAcao(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const pagamento = lerPagamento(dados);
  if (typeof pagamento === "string") return { ok: false, mensagem: pagamento };
  const entrada = {
    contratante: lerContratante(dados),
    pagamento,
    dataPrimeiroPagamento: String(dados.get("dataPrimeiroPagamento") ?? "") || null,
  };
  const id = String(dados.get("id") ?? "");
  const banco = obterBanco();
  if (!id) {
    const r = await criarRascunho(banco, conta, entrada);
    if (!r.ok) return { ok: false, mensagem: r.motivo };
    revalidatePath("/contratos");
    redirect(`/contratos/${r.id}?salvo=1`);
  }
  const r = await atualizarRascunho(banco, conta, id, entrada);
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath(`/contratos/${id}`);
  revalidatePath("/contratos");
  return { ok: true, mensagem: "Rascunho salvo." };
}

export async function gerarAcao(id: string): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const r = await gerarContrato(obterBanco(), conta, id, hojeEmRecife());
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath(`/contratos/${id}`);
  revalidatePath("/contratos");
  return { ok: true, mensagem: `Contrato ${r.numero} gerado.` };
}

async function urlBase(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const protocolo = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}`;
}

export async function criarLinkAcao(id: string): Promise<EstadoAcao & { url?: string }> {
  const conta = await exigirGestorContratos();
  const r = await criarLink(obterBanco(), conta, id);
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath(`/contratos/${id}`);
  return { ok: true, mensagem: "Link criado. Copie e mande para a aluna.", url: `${await urlBase()}/c/${r.token}` };
}

export async function marcarEnviadoAcao(id: string): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const r = await marcarEnviado(obterBanco(), conta, id);
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath(`/contratos/${id}`);
  revalidatePath("/contratos");
  return { ok: true, mensagem: "Marcado como enviado." };
}

export async function anexarAssinadoAcao(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const id = String(dados.get("id") ?? "");
  const arquivo = dados.get("arquivo");
  if (!(arquivo instanceof File) || !arquivo.size) return { ok: false, mensagem: "Escolha o PDF assinado." };
  const r = await anexarAssinado(obterBanco(), conta, id, { nome: arquivo.name, tipo: arquivo.type, bytes: new Uint8Array(await arquivo.arrayBuffer()) });
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath(`/contratos/${id}`);
  revalidatePath("/contratos");
  return { ok: true, mensagem: "PDF assinado anexado. Contrato marcado como assinado." };
}

export async function cancelarAcao(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const id = String(dados.get("id") ?? "");
  const r = await cancelarContrato(obterBanco(), conta, id, String(dados.get("motivo") ?? ""));
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath(`/contratos/${id}`);
  revalidatePath("/contratos");
  return { ok: true, mensagem: "Contrato cancelado." };
}

export async function novaVersaoAcao(id: string): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const r = await novaVersao(obterBanco(), conta, id);
  if (!r.ok) return { ok: false, mensagem: r.motivo };
  revalidatePath("/contratos");
  redirect(`/contratos/${r.id}`);
}

export async function buscarContratantesAcao(termo: string): Promise<ContratanteResumo[]> {
  const conta = await exigirGestorContratos();
  return buscarContratantes(obterBanco(), conta, termo);
}

export async function salvarConfigAcao(_: EstadoAcao, dados: FormData): Promise<EstadoAcao> {
  const conta = await exigirGestorContratos();
  const contratada = Object.fromEntries(CAMPOS_CONTRATADA.map((k) => [k, String(dados.get(`contratada.${k}`) ?? "")]));
  const parametros = Object.fromEntries(Object.keys(PARAMETROS_PADRAO).map((k) => [k, String(dados.get(`parametros.${k}`) ?? "")]));
  const r = await salvarConfig(obterBanco(), conta, { contratada, parametros });
  if (!r.ok) return { ok: false, mensagem: r.motivo, erros: "erros" in r ? (r.erros as Record<string, string>) : undefined };
  revalidatePath("/contratos", "layout");
  return { ok: true, mensagem: "Configuração salva." };
}
