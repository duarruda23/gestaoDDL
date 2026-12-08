import Link from "next/link";
import { obterBanco } from "@/db";
import { exigirGestorContratos } from "@/lib/servidor/dal";
import { ROTULO_STATUS, contratantePorId, lerConfig, listarContratos } from "@/lib/servidor/contratos-nucleo";
import { formatarReais } from "@/lib/contratos/extenso";
import { mascararCpf } from "@/lib/contratos/documentos";
import { dataContrato } from "@/lib/contratos/formato";
import { Aviso, BotaoLink, TituloPagina, Vazio } from "@/components/ui";

export const metadata = { title: "Contratos · Gestão Donas de Loja" };
export const dynamic = "force-dynamic";

const STATUS = ["rascunho", "gerado", "enviado", "assinado", "cancelado"] as const;
type Status = (typeof STATUS)[number];

export default async function Contratos({ searchParams }: PageProps<"/contratos">) {
  await exigirGestorContratos();
  const sp = await searchParams;
  const busca = typeof sp.busca === "string" ? sp.busca : "";
  const status = STATUS.find((s) => s === sp.status) as Status | undefined;
  const contratanteId = typeof sp.aluna === "string" ? sp.aluna : undefined;
  const banco = obterBanco();

  const [lista, config, aluna] = await Promise.all([
    listarContratos(banco, { busca, status, contratanteId }),
    lerConfig(banco),
    contratanteId ? contratantePorId(banco, contratanteId) : Promise.resolve(null),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <TituloPagina
        chapeu="Mentoria Donas de Loja"
        titulo={aluna ? `Contratos de ${aluna.dados.nome}` : "Contratos"}
        subtitulo={aluna ? `${aluna.dados.loja} · CPF ${mascararCpf(aluna.dados.cpf)}` : "Gere o contrato da Mentoria sem editar documento na mão."}
        acao={
          <div className="flex flex-wrap gap-2">
            <BotaoLink href="/contratos/configuracao" variant="ghost">
              Configuração
            </BotaoLink>
            <BotaoLink href="/contratos/novo" variant="primary">
              Novo contrato
            </BotaoLink>
          </div>
        }
      />

      {config.faltando.length > 0 && (
        <Aviso tom="warning" titulo="A geração está bloqueada">
          <p className="text-sm">
            Faltam dados da contratada: {config.faltando.join(", ")}.{" "}
            <Link href="/contratos/configuracao" className="dl-link">
              Preencher na configuração
            </Link>
            . Rascunhos e links para as alunas funcionam normalmente.
          </p>
        </Aviso>
      )}

      <form className="flex flex-wrap items-end gap-2" role="search">
        {contratanteId && <input type="hidden" name="aluna" value={contratanteId} />}
        <label className="flex-1 min-w-[220px]">
          <span className="sr-only">Buscar</span>
          <input name="busca" defaultValue={busca} className="dl-input" placeholder="Buscar por nome, loja, CPF ou número" />
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select name="status" defaultValue={status ?? ""} className="dl-input">
            <option value="">Todos os status</option>
            {STATUS.map((s) => (
              <option key={s} value={s}>
                {ROTULO_STATUS[s]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="dl-btn dl-btn-secondary">
          Filtrar
        </button>
        {(busca || status || contratanteId) && (
          <Link href="/contratos" className="dl-btn dl-btn-ghost">
            Limpar
          </Link>
        )}
      </form>

      {lista.length === 0 ? (
        <Vazio>{busca || status || contratanteId ? "Nenhum contrato com esse filtro." : "Nenhum contrato ainda. Comece por \"Novo contrato\"."}</Vazio>
      ) : (
        <ul className="flex flex-col gap-2">
          {lista.map((c) => (
            <li key={c.id} className="dl-panel !p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <Link href={`/contratos/${c.id}`} className="font-bold hover:text-brand-text">
                  {c.numero ?? "Rascunho"} · {c.nome}
                </Link>
                <span className="text-sm text-ink-muted">
                  {c.loja && `${c.loja} · `}Modalidade {c.modalidade} · {formatarReais(c.valor)} · {c.geradoEm ? `gerado em ${dataContrato(c.geradoEm)}` : `criado em ${dataContrato(c.criadoEm)}`}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {c.contratanteId && !contratanteId && (
                  <Link href={`/contratos?aluna=${c.contratanteId}`} className="text-sm dl-link">
                    Histórico da aluna
                  </Link>
                )}
                <span className={`contrato-status contrato-status-${c.status}`}>{ROTULO_STATUS[c.status]}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
