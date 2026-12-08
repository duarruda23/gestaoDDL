import Link from "next/link";
import { notFound } from "next/navigation";
import { obterBanco } from "@/db";
import { exigirGestorContratos } from "@/lib/servidor/dal";
import {
  ROTULO_STATUS,
  contratosEmVigorDoCpf,
  detalheContrato,
  lerConfig,
  pendenciasParaGerar,
  valorTotalDoContrato,
} from "@/lib/servidor/contratos-nucleo";
import { descricaoDoModelo, montarContrato } from "@/lib/contratos/modelos";
import { formatarReais, reaisPorExtenso } from "@/lib/contratos/extenso";
import { dataHoraContrato, dataIsoContrato } from "@/lib/contratos/formato";
import type { DadosContrato } from "@/lib/contratos/tipos";
import { EditorContrato } from "@/components/contratos/EditorContrato";
import { AcoesContrato } from "@/components/contratos/AcoesContrato";
import { Previa } from "@/components/contratos/Previa";
import { Aviso, BotaoLink, TituloPagina } from "@/components/ui";

export const metadata = { title: "Contrato · Gestão Donas de Loja" };
export const dynamic = "force-dynamic";

export default async function Contrato({ params }: PageProps<"/contratos/[id]">) {
  await exigirGestorContratos();
  const { id } = await params;
  const banco = obterBanco();
  const d = await detalheContrato(banco, id);
  if (!d) notFound();
  const { contrato: c } = d;
  const config = await lerConfig(banco);
  const rascunho = c.status === "rascunho";
  const dados = c.dados as DadosContrato | null;
  const vigencia = dados?.parametros.vigenciaMeses ?? config.parametros.vigenciaMeses;
  const total = valorTotalDoContrato(c, vigencia);
  const outrosDoCpf = await contratosEmVigorDoCpf(banco, d.contratante.cpf, c.id);
  const pendencias = rascunho ? pendenciasParaGerar(c, config) : [];

  return (
    <div className="flex flex-col gap-6">
      <TituloPagina
        chapeu={c.numero ? `Contrato ${c.numero}` : "Rascunho de contrato"}
        titulo={d.contratante.nome || "Contratante ainda sem nome"}
        subtitulo={`${d.contratante.loja ? `${d.contratante.loja} · ` : ""}Modalidade ${c.modalidade} · ${formatarReais(total)} (${reaisPorExtenso(total)})`}
        acao={
          <div className="flex items-center gap-3">
            <span className={`contrato-status contrato-status-${c.status}`}>{ROTULO_STATUS[c.status]}</span>
            <BotaoLink href="/contratos" variant="ghost">
              Voltar
            </BotaoLink>
          </div>
        }
      />

      {d.substituido && (
        <Aviso titulo="Nova versão">
          <p className="text-sm">
            Corrige o contrato{" "}
            <Link className="dl-link" href={`/contratos/${d.substituido.id}`}>
              {d.substituido.numero}
            </Link>
            . Quando esta versão for gerada, a anterior é cancelada com o motivo registrado.
          </p>
        </Aviso>
      )}
      {d.substituto && (
        <Aviso tom="warning" titulo="Este contrato tem uma versão mais nova">
          <p className="text-sm">
            <Link className="dl-link" href={`/contratos/${d.substituto.id}`}>
              {d.substituto.numero ?? "Nova versão em rascunho"}
            </Link>{" "}
            ({ROTULO_STATUS[d.substituto.status]}).
          </p>
        </Aviso>
      )}
      {outrosDoCpf.length > 0 && (
        <Aviso tom="warning" titulo="Este CPF já tem contrato em vigor">
          <p className="text-sm">
            {outrosDoCpf.map((o, i) => (
              <span key={o.id}>
                {i > 0 && ", "}
                <Link className="dl-link" href={`/contratos/${o.id}`}>
                  {o.numero}
                </Link>
              </span>
            ))}
            . Confira se não é contrato em duplicidade.
          </p>
        </Aviso>
      )}
      {c.status === "cancelado" && c.motivoCancelamento && <Aviso tom="danger" titulo="Cancelado">{<p className="text-sm">{c.motivoCancelamento}</p>}</Aviso>}

      {rascunho ? (
        <>
          <section className="dl-panel !p-5 flex flex-col gap-4">
            <p className="dl-eyebrow">Próximos passos</p>
            <AcoesContrato id={c.id} status={c.status} pendencias={pendencias} linkAtivoAte={d.linkAtivo ? dataHoraContrato(d.linkAtivo.expiraEm) : null} temPdf={false} temAssinado={false} />
          </section>
          <EditorContrato
            key={c.atualizadoEm.toISOString()}
            inicial={{
              id: c.id,
              contratante: d.contratante,
              modalidade: c.modalidade,
              valorTotal: c.valorTotal,
              primeiraParcela: c.primeiraParcela,
              mensalidade: c.mensalidade,
              dataPrimeiroPagamento: c.dataPrimeiroPagamento,
            }}
            contratada={config.contratada}
            parametros={config.parametros}
          />
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="flex flex-col gap-5">
            <section className="dl-panel !p-5 flex flex-col gap-4">
              <p className="dl-eyebrow">Ações</p>
              <AcoesContrato
                id={c.id}
                status={c.status}
                pendencias={[]}
                linkAtivoAte={null}
                temPdf={Boolean(c.arquivoPdf)}
                temAssinado={Boolean(c.arquivoAssinado)}
              />
            </section>
            <section className="dl-panel !p-5 flex flex-col gap-2 text-sm">
              <p className="dl-eyebrow">Registro</p>
              {c.geradoEm && (
                <p>
                  Gerado em {dataHoraContrato(c.geradoEm)}
                  {d.geradoPor && ` por ${d.geradoPor}`}
                </p>
              )}
              {c.modeloVersao && <p>Modelo: {descricaoDoModelo(c.modeloVersao)} ({c.modeloVersao})</p>}
              {c.dataPrimeiroPagamento && <p>1º pagamento: {dataIsoContrato(c.dataPrimeiroPagamento)}</p>}
              {c.enviadoEm && <p>Enviado em {dataHoraContrato(c.enviadoEm)}</p>}
              {c.assinadoEm && (
                <p>
                  Assinado anexado em {dataHoraContrato(c.assinadoEm)} ({c.nomeArquivoAssinado})
                </p>
              )}
              {c.hashPdf && <p className="break-all text-xs text-ink-subtle">SHA-256 do PDF: {c.hashPdf}</p>}
              {c.contratanteId && (
                <Link className="dl-link" href={`/contratos?aluna=${c.contratanteId}`}>
                  Todos os contratos desta aluna
                </Link>
              )}
            </section>
          </div>
          {dados && c.modeloVersao && (
            <section className="flex flex-col gap-2">
              <p className="dl-eyebrow">Texto do contrato gerado</p>
              <Previa blocos={montarContrato(dados, c.modeloVersao)} destacar={false} />
            </section>
          )}
        </div>
      )}

      <section className="dl-panel !p-5 flex flex-col gap-3">
        <p className="dl-eyebrow">Histórico</p>
        <ol className="flex flex-col gap-2 text-sm">
          {d.eventos.map((e) => (
            <li key={e.id} className="flex flex-wrap gap-x-2">
              <span className="text-ink-subtle">{dataHoraContrato(e.criadoEm)}</span>
              <span className="font-semibold">{e.autor ?? "Aluna (link)"}</span>
              <span>{e.detalhe}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
