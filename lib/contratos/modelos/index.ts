// Registro das versões do modelo de contrato. Cada contrato gerado guarda a versão
// usada e sempre é remontado com ela, mesmo depois que surgir uma versão nova.

import { numerar, type Bloco, type BlocoFinal } from "../motor";
import type { DadosContrato } from "../tipos";
import * as mentoriaV1 from "./mentoria-v1";

interface Modelo {
  VERSAO: string;
  DESCRICAO: string;
  montar: (d: DadosContrato) => Bloco[];
}

const MODELOS: Record<string, Modelo> = {
  [mentoriaV1.VERSAO]: mentoriaV1,
};

export const MODELO_ATUAL = mentoriaV1.VERSAO;

export function descricaoDoModelo(versao: string): string {
  return MODELOS[versao]?.DESCRICAO ?? versao;
}

export function montarContrato(d: DadosContrato, versao: string = MODELO_ATUAL): BlocoFinal[] {
  const modelo = MODELOS[versao];
  if (!modelo) throw new Error(`Modelo de contrato desconhecido: ${versao}`);
  return numerar(modelo.montar(d));
}
