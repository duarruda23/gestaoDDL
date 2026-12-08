"use client";

import { useActionState, useState } from "react";
import { enviarDadosAcao, type EstadoEnvio } from "@/app/c/[token]/acoes";
import { montarContrato } from "@/lib/contratos/modelos";
import { validarContratante, vazio, type Contratada, type Contratante, type Erros, type Pagamento, type Parametros } from "@/lib/contratos/tipos";
import { Aviso, Botao } from "../ui";
import { CamposContratante } from "./CamposContratante";
import { Previa } from "./Previa";

// Página da aluna: preenche os dados, confere o contrato com eles e envia.
// Valores e cláusulas vêm do rascunho da equipe e não podem ser alterados aqui.

const CAMPOS: (keyof Contratante)[] = ["nome", "loja", "cpf", "cnpj", "cep", "rua", "numero", "complemento", "bairro", "cidade", "uf", "email", "whatsapp"];

export function FormAluna({
  token,
  inicial,
  pagamento,
  contratada,
  parametros,
}: {
  token: string;
  inicial: Contratante;
  pagamento: Pagamento;
  contratada: Contratada;
  parametros: Parametros;
}) {
  const [estado, acao, enviando] = useActionState<EstadoEnvio, FormData>(enviarDadosAcao.bind(null, token), { ok: false, mensagem: null });
  const [dados, setDados] = useState<Contratante>(inicial);
  const [etapa, setEtapa] = useState<"dados" | "revisao">("dados");
  const [erros, setErros] = useState<Erros<Contratante>>({});

  const blocos = montarContrato({ contratante: dados, contratada, parametros, pagamento, dataAssinatura: null });
  const errosServidor = (estado.erros ?? {}) as Erros<Contratante>;

  if (estado.ok) {
    return (
      <div className="mx-auto max-w-xl dl-panel !p-6 flex flex-col gap-2">
        <p className="dl-eyebrow">Mentoria Donas de Loja</p>
        <h1 className="dl-heading">Recebemos seus dados</h1>
        <p className="text-ink-muted">A equipe vai conferir e mandar o contrato para você assinar. Pode fechar esta página.</p>
      </div>
    );
  }

  function revisar() {
    const e = validarContratante(dados);
    setErros(e);
    if (vazio(e)) {
      setEtapa("revisao");
      window.scrollTo({ top: 0 });
    }
  }

  return (
    <div className="mx-auto max-w-3xl flex flex-col gap-5">
      <header>
        <p className="dl-eyebrow">Mentoria Donas de Loja</p>
        <h1 className="dl-heading">{etapa === "dados" ? "Seus dados para o contrato" : "Confira o contrato"}</h1>
        <p className="dl-subheading">
          {etapa === "dados"
            ? "Preencha com os dados de quem vai assinar. Pelo CEP, o endereço aparece sozinho."
            : "Seus dados estão marcados em laranja. Se estiver tudo certo, envie. A data entra quando a equipe gerar o contrato."}
        </p>
      </header>

      {estado.mensagem && <Aviso tom="danger">{<p className="text-sm">{estado.mensagem}</p>}</Aviso>}

      {etapa === "dados" ? (
        <section className="dl-panel !p-5 flex flex-col gap-4">
          <CamposContratante valor={dados} onChange={setDados} erros={{ ...errosServidor, ...erros }} idPrefixo="aluna" />
          <Botao variant="primary" size="lg" onClick={revisar}>
            Conferir o contrato
          </Botao>
        </section>
      ) : (
        <>
          <Previa blocos={blocos} />
          <form action={acao} className="flex flex-col gap-3 sm:flex-row">
            {CAMPOS.map((k) => (
              <input key={k} type="hidden" name={k} value={dados[k]} />
            ))}
            <Botao type="submit" variant="primary" size="lg" disabled={enviando}>
              {enviando ? "Enviando..." : "Está tudo certo, enviar"}
            </Botao>
            <Botao variant="ghost" size="lg" onClick={() => setEtapa("dados")}>
              Voltar e corrigir
            </Botao>
          </form>
        </>
      )}
    </div>
  );
}
