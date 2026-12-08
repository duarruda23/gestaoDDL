import { obterBanco } from "@/db";
import { exigirGestorContratos } from "@/lib/servidor/dal";
import { lerConfig } from "@/lib/servidor/contratos-nucleo";
import { CONTRATANTE_VAZIA } from "@/lib/contratos/tipos";
import { EditorContrato } from "@/components/contratos/EditorContrato";
import { TituloPagina } from "@/components/ui";

export const metadata = { title: "Novo contrato · Gestão Donas de Loja" };
export const dynamic = "force-dynamic";

export default async function NovoContrato() {
  await exigirGestorContratos();
  const config = await lerConfig(obterBanco());
  return (
    <div>
      <TituloPagina chapeu="Contratos" titulo="Novo contrato" subtitulo="Preencha o que já sabe. O resto a aluna pode completar pelo link." />
      <EditorContrato
        inicial={{ contratante: CONTRATANTE_VAZIA, modalidade: "B", valorTotal: null, primeiraParcela: null, mensalidade: null, dataPrimeiroPagamento: null }}
        contratada={config.contratada}
        parametros={config.parametros}
      />
    </div>
  );
}
