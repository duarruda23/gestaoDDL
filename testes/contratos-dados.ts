import type { Contratada, Contratante } from "@/lib/contratos/tipos";

// Dados fictícios (CPF/CNPJ válidos de exemplo, não pertencem a ninguém do projeto).
export const CONTRATANTE_TESTE: Contratante = {
  nome: "Maria Exemplo da Silva",
  loja: "Loja Exemplo",
  cpf: "52998224725",
  cnpj: "11222333000181",
  cep: "55000000",
  rua: "Rua das Flores",
  numero: "100",
  complemento: "",
  bairro: "Centro",
  cidade: "Caruaru",
  uf: "PE",
  email: "maria@exemplo.com",
  whatsapp: "81999990000",
};

export const CONTRATADA_TESTE: Contratada = {
  razaoSocial: "Empresa Exemplo Ltda",
  cnpj: "11444777000161",
  endereco: "Av. Exemplo, 1, Centro, Caruaru/PE",
  cep: "55000111",
  email: "contato@exemplo.com",
  representante: "Pessoa Representante",
};

