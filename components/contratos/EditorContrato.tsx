"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { buscarContratantesAcao, salvarRascunhoAcao, type EstadoAcao } from "@/app/contratos/acoes";
import { formatarReais, lerReais, reaisPorExtenso } from "@/lib/contratos/extenso";
import { mascararCpf } from "@/lib/contratos/documentos";
import { montarContrato } from "@/lib/contratos/modelos";
import { totalModalidadeB, validarContratante, type Contratada, type Contratante, type Modalidade, type Parametros } from "@/lib/contratos/tipos";
import type { ContratanteResumo } from "@/lib/servidor/contratos-nucleo";
import { Botao, Campo, Segmentado } from "../ui";
import { CamposContratante } from "./CamposContratante";
import { Previa } from "./Previa";

// Novo contrato / edição de rascunho. A pré-visualização é montada aqui mesmo, com o
// mesmo modelo que gera o PDF; a data da assinatura só entra na geração.

const centavosParaCampo = (c: number | null) => (c ? formatarReais(c).replace(/^R\$ /, "") : "");

export interface ValorInicial {
  id?: string;
  contratante: Contratante;
  modalidade: Modalidade;
  valorTotal: number | null;
  primeiraParcela: number | null;
  mensalidade: number | null;
  dataPrimeiroPagamento: string | null;
}

function BuscaContratante({ onEscolher }: { onEscolher: (c: ContratanteResumo) => void }) {
  const [termo, setTermo] = useState("");
  const [achadas, setAchadas] = useState<ContratanteResumo[]>([]);
  const ultimo = useRef(0);

  useEffect(() => {
    const t = termo.trim();
    if (t.length < 2) return;
    const n = ++ultimo.current;
    const espera = setTimeout(async () => {
      const r = await buscarContratantesAcao(t);
      if (n === ultimo.current) setAchadas(r); // descarta respostas atrasadas
    }, 250);
    return () => clearTimeout(espera);
  }, [termo]);

  const lista = termo.trim().length >= 2 ? achadas : [];
  return (
    <div className="flex flex-col gap-2">
      <Campo id="busca-contratante" rotulo="Aluna já cadastrada? Busque por nome, loja, CPF ou e-mail" ajuda="Preenche os dados com os do último contrato dela.">
        <input id="busca-contratante" className="dl-input" value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Ex.: Maria ou 529.982" autoComplete="off" />
      </Campo>
      {lista.length > 0 && (
        <ul className="flex flex-col gap-1" aria-label="Alunas encontradas">
          {lista.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="dl-btn dl-btn-ghost w-full !justify-start text-left"
                onClick={() => {
                  onEscolher(c);
                  setTermo("");
                  setAchadas([]);
                }}
              >
                <span className="font-semibold">{c.nome}</span>
                <span className="text-ink-muted">
                  {c.loja} · CPF {mascararCpf(c.cpf)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EditorContrato({
  inicial,
  contratada,
  parametros,
}: {
  inicial: ValorInicial;
  contratada: Contratada;
  parametros: Parametros;
}) {
  const [estado, acao, salvando] = useActionState<EstadoAcao, FormData>(salvarRascunhoAcao, { ok: false, mensagem: null });
  const [contratante, setContratante] = useState<Contratante>(inicial.contratante);
  const [modalidade, setModalidade] = useState<Modalidade>(inicial.modalidade);
  const [valorTotal, setValorTotal] = useState(centavosParaCampo(inicial.valorTotal));
  const [primeira, setPrimeira] = useState(centavosParaCampo(inicial.primeiraParcela));
  const [mensal, setMensal] = useState(centavosParaCampo(inicial.mensalidade));
  const [mostrarErros, setMostrarErros] = useState(false);

  const vTotal = lerReais(valorTotal);
  const vPrimeira = lerReais(primeira);
  const vMensal = lerReais(mensal);
  const totalB = vPrimeira !== null && vMensal !== null ? totalModalidadeB(vPrimeira, vMensal, parametros.vigenciaMeses) : null;
  const erros = mostrarErros ? validarContratante(contratante) : {};

  // O React Compiler memoiza; sem useMemo manual.
  const blocos = montarContrato({
    contratante,
    contratada,
    parametros,
    pagamento: modalidade === "A" ? { modalidade: "A", valorTotal: vTotal ?? 0 } : { modalidade: "B", primeiraParcela: vPrimeira ?? 0, mensalidade: vMensal ?? 0 },
    dataAssinatura: null,
  });

  const campoValor = (id: string, nome: string, rotulo: string, valor: string, setValor: (v: string) => void, centavos: number | null) => (
    <Campo id={id} rotulo={rotulo} estado={valor && centavos === null ? "error" : undefined} ajuda={valor && centavos === null ? "Use o formato 1.234,56." : centavos ? reaisPorExtenso(centavos) : undefined}>
      <input id={id} name={nome} className="dl-input" value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="0,00" />
    </Campo>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form action={acao} onSubmit={() => setMostrarErros(true)} className="flex flex-col gap-5">
        {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
        <input type="hidden" name="modalidade" value={modalidade} />

        <section className="dl-panel !p-5 flex flex-col gap-4">
          <p className="dl-eyebrow">Contratante</p>
          <BuscaContratante onEscolher={(c) => setContratante(c.dados)} />
          <CamposContratante valor={contratante} onChange={setContratante} erros={erros} idPrefixo="ct" />
          <p className="text-xs text-ink-subtle">Dá para salvar com dados faltando e mandar o link para a aluna completar.</p>
        </section>

        <section className="dl-panel !p-5 flex flex-col gap-4">
          <p className="dl-eyebrow">Pagamento</p>
          <Segmentado
            rotulo="Modalidade de pagamento"
            valor={modalidade}
            onChange={setModalidade}
            opcoes={[
              { valor: "A", rotulo: "A · Integral" },
              { valor: "B", rotulo: "B · 1ª parcela + mensalidades" },
            ]}
          />
          {modalidade === "A" ? (
            campoValor("valor-total", "valorTotal", "Valor total (R$)", valorTotal, setValorTotal, vTotal)
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {campoValor("primeira", "primeiraParcela", "Primeira parcela (R$)", primeira, setPrimeira, vPrimeira)}
              {campoValor("mensal", "mensalidade", `Mensalidade (R$) · ${parametros.vigenciaMeses - 1}x na Hotmart`, mensal, setMensal, vMensal)}
              <p className="sm:col-span-2 text-sm">
                Total em {parametros.vigenciaMeses} meses:{" "}
                <strong>{totalB !== null ? `${formatarReais(totalB)} (${reaisPorExtenso(totalB)})` : "preencha os dois valores"}</strong>
              </p>
            </div>
          )}
          <Campo id="primeiro-pagamento" rotulo="Data do 1º pagamento (opcional, controle interno)" ajuda="Não entra no texto. Serve para acompanhar vigência, permanência e arrependimento.">
            <input id="primeiro-pagamento" name="dataPrimeiroPagamento" type="date" className="dl-input" defaultValue={inicial.dataPrimeiroPagamento ?? ""} />
          </Campo>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Botao type="submit" variant="primary" disabled={salvando}>
            {salvando ? "Salvando..." : inicial.id ? "Salvar rascunho" : "Criar rascunho"}
          </Botao>
          {estado.mensagem && (
            <span className={`text-sm font-semibold ${estado.ok ? "text-success" : "text-danger"}`} role="status">
              {estado.mensagem}
            </span>
          )}
        </div>
      </form>

      <section className="flex flex-col gap-2 lg:sticky lg:top-24 lg:self-start">
        <p className="dl-eyebrow">Pré-visualização</p>
        <p className="text-xs text-ink-subtle">
          Em laranja, o que o sistema preencheu. Em amarelo, o que ainda falta. A data da assinatura entra quando o contrato for gerado.
        </p>
        <Previa blocos={blocos} />
      </section>
    </div>
  );
}
