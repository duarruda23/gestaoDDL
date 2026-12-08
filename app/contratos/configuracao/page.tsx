import { obterBanco } from "@/db";
import { exigirGestorContratos } from "@/lib/servidor/dal";
import { lerConfig } from "@/lib/servidor/contratos-nucleo";
import { dataHoraContrato } from "@/lib/contratos/formato";
import { FormConfiguracao } from "@/components/contratos/FormConfiguracao";
import { BotaoLink, TituloPagina } from "@/components/ui";

export const metadata = { title: "Configuração dos contratos · Gestão Donas de Loja" };
export const dynamic = "force-dynamic";

export default async function ConfiguracaoContratos() {
  await exigirGestorContratos();
  const config = await lerConfig(obterBanco());
  return (
    <div>
      <TituloPagina
        chapeu="Contratos"
        titulo="Configuração"
        subtitulo={config.atualizadoEm ? `Última alteração em ${dataHoraContrato(config.atualizadoEm)}.` : "Ainda não configurado."}
        acao={
          <BotaoLink href="/contratos" variant="ghost">
            Voltar aos contratos
          </BotaoLink>
        }
      />
      <FormConfiguracao contratada={config.contratada} parametros={config.parametros} />
    </div>
  );
}
