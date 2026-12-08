import { obterBanco } from "@/db";
import { lerLink } from "@/lib/servidor/contratos-nucleo";
import { FormAluna } from "@/components/contratos/FormAluna";

export const metadata = { title: "Seus dados para o contrato · Mentoria Donas de Loja", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function PreencherContrato({ params }: PageProps<"/c/[token]">) {
  const { token } = await params;
  const r = await lerLink(obterBanco(), token);
  if (!r.ok) {
    return (
      <div className="mx-auto max-w-xl dl-panel !p-6 flex flex-col gap-2">
        <p className="dl-eyebrow">Mentoria Donas de Loja</p>
        <h1 className="dl-heading">Link indisponível</h1>
        <p className="text-ink-muted">{r.motivo}</p>
      </div>
    );
  }
  const { link } = r;
  return (
    <FormAluna
      token={token}
      inicial={link.contratante}
      pagamento={link.pagamento}
      contratada={link.config.contratada}
      parametros={link.config.parametros}
    />
  );
}
