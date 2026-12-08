"use client";

import { useActionState, useState, useTransition } from "react";
import {
  anexarAssinadoAcao,
  cancelarAcao,
  criarLinkAcao,
  gerarAcao,
  marcarEnviadoAcao,
  novaVersaoAcao,
  type EstadoAcao,
} from "@/app/contratos/acoes";
import { useAvisos } from "../Avisos";
import { Aviso, Botao, Campo } from "../ui";

// Ações conforme o status. Nada de confirm()/alert(): o que não tem volta (gerar,
// cancelar) abre uma segunda etapa na própria tela.

type Status = "rascunho" | "gerado" | "enviado" | "assinado" | "cancelado";

function Mensagem({ estado }: { estado: EstadoAcao }) {
  if (!estado.mensagem) return null;
  return (
    <p className={`text-sm font-semibold ${estado.ok ? "text-success" : "text-danger"}`} role="status">
      {estado.mensagem}
    </p>
  );
}

function Gerar({ id, pendencias }: { id: string; pendencias: string[] }) {
  const [confirmando, setConfirmando] = useState(false);
  const [estado, setEstado] = useState<EstadoAcao>({ ok: false, mensagem: null });
  const [pendente, iniciar] = useTransition();
  const { avisar } = useAvisos();

  if (pendencias.length) {
    return <Aviso tom="warning" titulo="Ainda não dá para gerar" itens={pendencias} />;
  }
  return (
    <div className="flex flex-col gap-2">
      {!confirmando ? (
        <Botao variant="primary" onClick={() => setConfirmando(true)}>
          Gerar contrato (PDF e DOCX)
        </Botao>
      ) : (
        <div className="dl-callout flex flex-col gap-3">
          <p className="text-sm">
            Depois de gerado, o contrato recebe número, data de hoje e não pode mais ser editado. Para corrigir, cria-se uma nova versão. Conferiu a
            pré-visualização?
          </p>
          <div className="flex flex-wrap gap-2">
            <Botao
              variant="primary"
              disabled={pendente}
              onClick={() =>
                iniciar(async () => {
                  const r = await gerarAcao(id);
                  setEstado(r);
                  if (r.ok && r.mensagem) avisar(r.mensagem);
                  setConfirmando(false);
                })
              }
            >
              {pendente ? "Gerando..." : "Sim, gerar"}
            </Botao>
            <Botao variant="ghost" onClick={() => setConfirmando(false)}>
              Voltar
            </Botao>
          </div>
        </div>
      )}
      <Mensagem estado={estado} />
    </div>
  );
}

function LinkAluna({ id, linkAtivoAte }: { id: string; linkAtivoAte: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [estado, setEstado] = useState<EstadoAcao>({ ok: false, mensagem: null });
  const [pendente, iniciar] = useTransition();
  const [copiado, setCopiado] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-ink-muted">
        A aluna abre o link no celular, preenche os próprios dados, confere o contrato e envia. Vale 7 dias e uma única vez.
        {linkAtivoAte && !url && ` Já existe um link ativo até ${linkAtivoAte}; criar outro invalida o anterior.`}
      </p>
      {url ? (
        <div className="flex flex-col gap-2">
          <input className="dl-input" value={url} readOnly onFocus={(e) => e.currentTarget.select()} aria-label="Link para a aluna" />
          <Botao
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setCopiado(true);
              } catch {
                setCopiado(false);
              }
            }}
          >
            {copiado ? "Copiado" : "Copiar link"}
          </Botao>
        </div>
      ) : (
        <Botao
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await criarLinkAcao(id);
              setEstado(r);
              if (r.url) setUrl(r.url);
            })
          }
        >
          {pendente ? "Criando..." : linkAtivoAte ? "Criar link novo" : "Criar link para a aluna preencher"}
        </Botao>
      )}
      {!url && <Mensagem estado={estado} />}
    </div>
  );
}

function Cancelar({ id, rotulo }: { id: string; rotulo: string }) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, pendente] = useActionState<EstadoAcao, FormData>(cancelarAcao, { ok: false, mensagem: null });
  if (!aberto) {
    return (
      <Botao variant="ghost" onClick={() => setAberto(true)}>
        {rotulo}
      </Botao>
    );
  }
  return (
    <form action={acao} className="dl-callout dl-callout-danger flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <Campo id="motivo-cancelamento" rotulo="Motivo do cancelamento (fica no histórico)">
        <textarea id="motivo-cancelamento" name="motivo" className="dl-input" required minLength={3} maxLength={300} />
      </Campo>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" variant="danger" disabled={pendente}>
          {pendente ? "Cancelando..." : "Cancelar contrato"}
        </Botao>
        <Botao variant="ghost" onClick={() => setAberto(false)}>
          Voltar
        </Botao>
      </div>
      <Mensagem estado={estado} />
    </form>
  );
}

function AnexarAssinado({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState<EstadoAcao, FormData>(anexarAssinadoAcao, { ok: false, mensagem: null });
  return (
    <form action={acao} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <Campo id="arquivo-assinado" rotulo="PDF assinado (gov.br ou outro assinador)" ajuda="Só PDF, até 8 MB. Ao enviar, o contrato fica como assinado.">
        <input id="arquivo-assinado" name="arquivo" type="file" accept="application/pdf,.pdf" className="dl-input" required />
      </Campo>
      <Botao type="submit" variant="success" disabled={pendente}>
        {pendente ? "Enviando..." : "Anexar assinado"}
      </Botao>
      <Mensagem estado={estado} />
    </form>
  );
}

export function AcoesContrato({
  id,
  status,
  pendencias,
  linkAtivoAte,
  temPdf,
  temAssinado,
}: {
  id: string;
  status: Status;
  pendencias: string[];
  linkAtivoAte: string | null;
  temPdf: boolean;
  temAssinado: boolean;
}) {
  const [estado, setEstado] = useState<EstadoAcao>({ ok: false, mensagem: null });
  const [pendente, iniciar] = useTransition();
  const rodar = (f: () => Promise<EstadoAcao>) => iniciar(async () => setEstado(await f()));

  return (
    <div className="flex flex-col gap-5">
      {temPdf && (
        <div className="flex flex-wrap gap-2">
          <a className="dl-btn dl-btn-secondary" href={`/api/contratos/${id}/pdf`}>
            Baixar PDF
          </a>
          <a className="dl-btn dl-btn-secondary" href={`/api/contratos/${id}/docx`}>
            Baixar DOCX
          </a>
          {temAssinado && (
            <a className="dl-btn dl-btn-success" href={`/api/contratos/${id}/assinado`}>
              Baixar assinado
            </a>
          )}
        </div>
      )}

      {status === "rascunho" && (
        <>
          <Gerar id={id} pendencias={pendencias} />
          <LinkAluna id={id} linkAtivoAte={linkAtivoAte} />
          <Cancelar id={id} rotulo="Descartar rascunho" />
        </>
      )}

      {status === "gerado" && (
        <Botao variant="primary" disabled={pendente} onClick={() => rodar(() => marcarEnviadoAcao(id))}>
          Marcar como enviado para a aluna
        </Botao>
      )}

      {(status === "gerado" || status === "enviado") && <AnexarAssinado id={id} />}

      {(status === "gerado" || status === "enviado" || status === "assinado") && (
        <div className="flex flex-wrap gap-2">
          <Botao disabled={pendente} onClick={() => rodar(() => novaVersaoAcao(id))}>
            Corrigir (nova versão)
          </Botao>
          <Cancelar id={id} rotulo="Cancelar contrato" />
        </div>
      )}
      <Mensagem estado={estado} />
    </div>
  );
}
