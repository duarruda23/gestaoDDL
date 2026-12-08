"use server";

import { obterBanco } from "@/db";
import { ipDaRequisicao } from "@/lib/servidor/ip";
import { enviarPeloLink } from "@/lib/servidor/contratos-nucleo";

// Página pública da aluna: sem conta, autenticada só pelo token do link (uso único,
// 7 dias, guardado como hash). Só grava os dados da própria aluna no rascunho.

export type EstadoEnvio = { ok: boolean; mensagem: string | null; erros?: Record<string, string> };

const CAMPOS = ["nome", "loja", "cpf", "cnpj", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf", "email", "whatsapp"];

export async function enviarDadosAcao(token: string, _: EstadoEnvio, dados: FormData): Promise<EstadoEnvio> {
  const entrada = Object.fromEntries(CAMPOS.map((k) => [k, String(dados.get(k) ?? "")]));
  const r = await enviarPeloLink(obterBanco(), token, entrada, await ipDaRequisicao());
  if (!r.ok) return { ok: false, mensagem: r.motivo, erros: "erros" in r ? (r.erros as Record<string, string>) : undefined };
  return { ok: true, mensagem: null };
}
