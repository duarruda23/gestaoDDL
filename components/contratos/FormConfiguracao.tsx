"use client";

import { useActionState } from "react";
import { salvarConfigAcao, type EstadoAcao } from "@/app/contratos/acoes";
import { mascararCep, mascararCnpj } from "@/lib/contratos/documentos";
import { PARAMETROS_PADRAO, type Contratada, type Parametros } from "@/lib/contratos/tipos";
import { Botao, Campo } from "../ui";

// Configuração do gerador: dados da contratada (preenchidos uma vez) e os parâmetros
// que aparecem no texto. Os parâmetros valem para todos os contratos gerados a partir
// de agora; os já gerados guardam os valores da época.

const PARAMETROS: { chave: keyof Parametros; rotulo: string; onde: string; tipo: "numero" | "texto" }[] = [
  { chave: "encontrosSemanais", rotulo: "Encontros coletivos por semana", onde: "2.1 a", tipo: "numero" },
  { chave: "plataformaMentorias", rotulo: "Plataforma das mentorias", onde: "2.1 a e 14.1", tipo: "texto" },
  { chave: "hotmartAnos", rotulo: "Acesso à Hotmart (anos)", onde: "2.1 d", tipo: "numero" },
  { chave: "diasTrafego", rotulo: "Dias gratuitos de tráfego pago", onde: "2.1 e, título da 4 e 4.1", tipo: "numero" },
  { chave: "reunioesIndividuais", rotulo: "Reuniões de consultoria individual", onde: "2.1 f", tipo: "numero" },
  { chave: "diasDiagnostico", rotulo: "Prazo do plano diagnóstico (dias)", onde: "2.1 f", tipo: "numero" },
  { chave: "suporteDias", rotulo: "Dias do suporte", onde: "3.1", tipo: "texto" },
  { chave: "suporteHoraInicio", rotulo: "Suporte: começa às (h)", onde: "3.1", tipo: "numero" },
  { chave: "suporteHoraFim", rotulo: "Suporte: termina às (h)", onde: "3.1", tipo: "numero" },
  { chave: "vigenciaMeses", rotulo: "Vigência (meses)", onde: "6.x e 7.1; mensalidades da B = vigência − 1", tipo: "numero" },
  { chave: "permanenciaMeses", rotulo: "Permanência mínima na recorrente (meses)", onde: "7.2 e 7.3", tipo: "numero" },
  { chave: "compensacaoPercentual", rotulo: "Compensação por saída antecipada (%)", onde: "7.3", tipo: "numero" },
  { chave: "diasSuspensao", rotulo: "Suspensão por atraso após (dias)", onde: "6.x (condições gerais)", tipo: "numero" },
  { chave: "diasArrependimento", rotulo: "Direito de arrependimento (dias corridos)", onde: "8.1", tipo: "numero" },
  { chave: "diasAvisoPrevio", rotulo: "Aviso prévio de encerramento (dias)", onde: "9.1", tipo: "numero" },
  { chave: "diasSanarDescumprimento", rotulo: "Prazo para sanar descumprimento (dias)", onde: "9.4", tipo: "numero" },
  { chave: "foro", rotulo: "Foro", onde: "19.2", tipo: "texto" },
  { chave: "cidadeAssinatura", rotulo: "Cidade da assinatura", onde: "linha da data", tipo: "texto" },
];

export function FormConfiguracao({ contratada, parametros }: { contratada: Contratada; parametros: Parametros }) {
  const [estado, acao, salvando] = useActionState<EstadoAcao, FormData>(salvarConfigAcao, { ok: false, mensagem: null });
  const erro = (k: string) => estado.erros?.[k];

  const campoContratada = (k: keyof Contratada, rotulo: string, valor: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Campo id={`ct-${k}`} rotulo={rotulo} estado={erro(k) ? "error" : !contratada[k] ? "pending" : undefined} ajuda={erro(k) ?? (!contratada[k] ? "Falta preencher." : undefined)}>
      <input id={`ct-${k}`} name={`contratada.${k}`} className="dl-input" defaultValue={valor} {...extra} />
    </Campo>
  );

  return (
    <form action={acao} className="flex flex-col gap-6">
      <section className="dl-panel !p-5 flex flex-col gap-4">
        <div>
          <p className="dl-eyebrow">Contratada</p>
          <p className="mt-1 text-sm text-ink-muted">Dados da empresa do Ítalo que assinam o contrato. Enquanto faltar algum, nenhum contrato pode ser gerado.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {campoContratada("razaoSocial", "Razão social", contratada.razaoSocial)}
          {campoContratada("cnpj", "CNPJ", mascararCnpj(contratada.cnpj), { placeholder: "00.000.000/0000-00" })}
          <div className="sm:col-span-2">{campoContratada("endereco", "Endereço completo da sede (rua, número, bairro, cidade/UF)", contratada.endereco)}</div>
          {campoContratada("cep", "CEP da sede", mascararCep(contratada.cep), { inputMode: "numeric", placeholder: "00000-000" })}
          {campoContratada("email", "E-mail da contratada", contratada.email, { type: "email" })}
          {campoContratada("representante", "Representante legal (nome)", contratada.representante)}
        </div>
      </section>

      <section className="dl-panel !p-5 flex flex-col gap-4">
        <div>
          <p className="dl-eyebrow">Parâmetros do texto</p>
          <p className="mt-1 text-sm text-ink-muted">
            Valem para os próximos contratos. Os já gerados não mudam. O padrão é o do modelo de 08/12/2026.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PARAMETROS.map((p) => (
            <Campo
              key={p.chave}
              id={`par-${p.chave}`}
              rotulo={p.rotulo}
              estado={erro(p.chave) ? "error" : undefined}
              ajuda={erro(p.chave) ?? `Cláusula ${p.onde}. Padrão: ${PARAMETROS_PADRAO[p.chave]}.`}
            >
              <input
                id={`par-${p.chave}`}
                name={`parametros.${p.chave}`}
                className="dl-input"
                defaultValue={String(parametros[p.chave])}
                inputMode={p.tipo === "numero" ? "numeric" : undefined}
                required
              />
            </Campo>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Botao type="submit" variant="primary" disabled={salvando}>
          {salvando ? "Salvando..." : "Salvar configuração"}
        </Botao>
        {estado.mensagem && (
          <span className={`text-sm font-semibold ${estado.ok ? "text-success" : "text-danger"}`} role="status">
            {estado.mensagem}
          </span>
        )}
      </div>
    </form>
  );
}
