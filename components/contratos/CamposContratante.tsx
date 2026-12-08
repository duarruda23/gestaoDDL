"use client";

import { useState } from "react";
import { UFS, mascararCep, mascararCnpj, mascararCpf, mascararWhatsapp, soDigitos } from "@/lib/contratos/documentos";
import type { Contratante, Erros } from "@/lib/contratos/tipos";
import { Campo } from "../ui";

// Campos da contratante, com máscara e endereço pelo CEP (ViaCEP, chamado do navegador:
// a API é pública, sem chave, e aceita CORS). Se o ViaCEP falhar, tudo continua editável.
// Usado na tela da equipe e na página da aluna.

export function CamposContratante({
  valor,
  onChange,
  erros = {},
  idPrefixo,
}: {
  valor: Contratante;
  onChange: (c: Contratante) => void;
  erros?: Erros<Contratante>;
  idPrefixo: string;
}) {
  const [cepSituacao, setCepSituacao] = useState<string | null>(null);
  const mudar = (campo: keyof Contratante, v: string) => onChange({ ...valor, [campo]: v });
  const id = (campo: string) => `${idPrefixo}-${campo}`;
  const estado = (campo: keyof Contratante) => (erros[campo] ? ("error" as const) : undefined);

  async function buscarCep(cep: string) {
    const d = soDigitos(cep);
    if (d.length !== 8) return;
    setCepSituacao("Buscando endereço...");
    try {
      const r = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: AbortSignal.timeout(6000) });
      const j = (await r.json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
      if (!r.ok || j.erro) {
        setCepSituacao("CEP não encontrado. Preencha o endereço à mão.");
        return;
      }
      onChange({
        ...valor,
        cep: d,
        rua: j.logradouro || valor.rua,
        bairro: j.bairro || valor.bairro,
        cidade: j.localidade || valor.cidade,
        uf: j.uf || valor.uf,
      });
      setCepSituacao(j.logradouro ? "Endereço preenchido pelo CEP. Confira e complete o número." : "CEP geral da cidade: preencha rua e bairro.");
    } catch {
      setCepSituacao("Não deu para consultar o CEP agora. Preencha o endereço à mão.");
    }
  }

  return (
    <div className="grid gap-4 sm:grid-cols-6">
      <div className="sm:col-span-4">
        <Campo id={id("nome")} rotulo="Nome completo" estado={estado("nome")} ajuda={erros.nome}>
          <input id={id("nome")} name="nome" className="dl-input" value={valor.nome} onChange={(e) => mudar("nome", e.target.value)} autoComplete="name" />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id={id("loja")} rotulo="Nome da loja" estado={estado("loja")} ajuda={erros.loja}>
          <input id={id("loja")} name="loja" className="dl-input" value={valor.loja} onChange={(e) => mudar("loja", e.target.value)} autoComplete="organization" />
        </Campo>
      </div>
      <div className="sm:col-span-3">
        <Campo id={id("cpf")} rotulo="CPF" estado={estado("cpf")} ajuda={erros.cpf}>
          <input id={id("cpf")} name="cpf" className="dl-input" value={mascararCpf(valor.cpf)} onChange={(e) => mudar("cpf", soDigitos(e.target.value))} inputMode="numeric" placeholder="000.000.000-00" />
        </Campo>
      </div>
      <div className="sm:col-span-3">
        <Campo id={id("cnpj")} rotulo="CNPJ da loja (opcional)" estado={estado("cnpj")} ajuda={erros.cnpj ?? "Deixe em branco se não tiver."}>
          <input id={id("cnpj")} name="cnpj" className="dl-input" value={mascararCnpj(valor.cnpj)} onChange={(e) => mudar("cnpj", e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))} placeholder="00.000.000/0000-00" autoCapitalize="characters" />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id={id("cep")} rotulo="CEP" estado={estado("cep")} ajuda={erros.cep ?? cepSituacao ?? undefined}>
          <input
            id={id("cep")}
            name="cep"
            className="dl-input"
            value={mascararCep(valor.cep)}
            onChange={(e) => {
              const d = soDigitos(e.target.value).slice(0, 8);
              mudar("cep", d);
              if (d.length === 8) void buscarCep(d);
            }}
            inputMode="numeric"
            placeholder="00000-000"
            autoComplete="postal-code"
          />
        </Campo>
      </div>
      <div className="sm:col-span-4">
        <Campo id={id("rua")} rotulo="Rua" estado={estado("rua")} ajuda={erros.rua}>
          <input id={id("rua")} name="rua" className="dl-input" value={valor.rua} onChange={(e) => mudar("rua", e.target.value)} autoComplete="address-line1" />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id={id("numero")} rotulo="Número" estado={estado("numero")} ajuda={erros.numero}>
          <input id={id("numero")} name="numero" className="dl-input" value={valor.numero} onChange={(e) => mudar("numero", e.target.value)} placeholder="Ex.: 120 ou s/n" />
        </Campo>
      </div>
      <div className="sm:col-span-4">
        <Campo id={id("complemento")} rotulo="Complemento (opcional)" estado={estado("complemento")} ajuda={erros.complemento}>
          <input id={id("complemento")} name="complemento" className="dl-input" value={valor.complemento} onChange={(e) => mudar("complemento", e.target.value)} placeholder="Ex.: Loja 12, Galeria Centro" autoComplete="address-line2" />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id={id("bairro")} rotulo="Bairro" estado={estado("bairro")} ajuda={erros.bairro}>
          <input id={id("bairro")} name="bairro" className="dl-input" value={valor.bairro} onChange={(e) => mudar("bairro", e.target.value)} />
        </Campo>
      </div>
      <div className="sm:col-span-4">
        <Campo id={id("cidade")} rotulo="Cidade" estado={estado("cidade")} ajuda={erros.cidade}>
          <input id={id("cidade")} name="cidade" className="dl-input" value={valor.cidade} onChange={(e) => mudar("cidade", e.target.value)} autoComplete="address-level2" />
        </Campo>
      </div>
      <div className="sm:col-span-2">
        <Campo id={id("uf")} rotulo="Estado" estado={estado("uf")} ajuda={erros.uf}>
          <select id={id("uf")} name="uf" className="dl-input" value={valor.uf} onChange={(e) => mudar("uf", e.target.value)} autoComplete="address-level1">
            <option value="">Escolha</option>
            {UFS.map((uf) => (
              <option key={uf} value={uf}>
                {uf}
              </option>
            ))}
          </select>
        </Campo>
      </div>
      <div className="sm:col-span-3">
        <Campo id={id("email")} rotulo="E-mail" estado={estado("email")} ajuda={erros.email}>
          <input id={id("email")} name="email" type="email" className="dl-input" value={valor.email} onChange={(e) => mudar("email", e.target.value)} autoComplete="email" />
        </Campo>
      </div>
      <div className="sm:col-span-3">
        <Campo id={id("whatsapp")} rotulo="WhatsApp" estado={estado("whatsapp")} ajuda={erros.whatsapp}>
          <input id={id("whatsapp")} name="whatsapp" className="dl-input" value={mascararWhatsapp(valor.whatsapp)} onChange={(e) => mudar("whatsapp", soDigitos(e.target.value))} inputMode="tel" placeholder="(81) 99999-0000" autoComplete="tel" />
        </Campo>
      </div>
    </div>
  );
}
