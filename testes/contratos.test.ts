import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import type { Banco } from "@/db";
import { contratos, eventosContrato } from "@/db/schema";
import {
  anexarAssinado,
  atualizarRascunho,
  buscarContratantes,
  cancelarContrato,
  contratosEmVigorDoCpf,
  criarLink,
  criarRascunho,
  detalheContrato,
  enviarPeloLink,
  gerarContrato,
  lerArquivoContrato,
  lerConfig,
  lerLink,
  listarContratos,
  marcarEnviado,
  novaVersao,
  salvarConfig,
} from "@/lib/servidor/contratos-nucleo";
import { CONTRATANTE_VAZIA } from "@/lib/contratos/tipos";
import { criarBancoDeTeste, criarConta, limparBanco } from "./banco";
import { CONTRATADA_TESTE, CONTRATANTE_TESTE } from "./contratos-dados";

let banco: Banco;
let pg: PGlite;
let pasta: string;

beforeAll(async () => {
  ({ banco, pg } = await criarBancoDeTeste());
  pasta = mkdtempSync(path.join(tmpdir(), "contratos-"));
  process.env.ANEXOS_DIR = pasta;
});
afterAll(() => rmSync(pasta, { recursive: true, force: true }));
beforeEach(() => limparBanco(pg));

const PAG_B = { modalidade: "B" as const, primeiraParcela: 99700, mensalidade: 39700 };

async function cenario() {
  const italo = await criarConta(banco, { dono: true, gerenciaAcessos: true });
  const ana = await criarConta(banco); // equipe sem permissão de gestor
  return { italo, ana };
}

async function configurar(italo: Awaited<ReturnType<typeof criarConta>>) {
  const r = await salvarConfig(banco, italo, { contratada: { ...CONTRATADA_TESTE }, parametros: {} });
  expect(r.ok).toBe(true);
}

describe("permissão", () => {
  it("só dono e quem gerencia acessos mexem em contratos", async () => {
    const { italo, ana } = await cenario();
    expect(await criarRascunho(banco, ana, { contratante: {}, pagamento: PAG_B })).toEqual({
      ok: false,
      motivo: "Só o Ítalo e quem gerencia acessos podem mexer em contratos.",
    });
    expect((await salvarConfig(banco, ana, { contratada: {}, parametros: {} })).ok).toBe(false);
    const r = await criarRascunho(banco, italo, { contratante: {}, pagamento: PAG_B });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect((await gerarContrato(banco, ana, r.id, "2026-12-08")).ok).toBe(false);
    expect((await criarLink(banco, ana, r.id)).ok).toBe(false);
    expect(await buscarContratantes(banco, ana, "Maria")).toEqual([]);
  });
});

describe("configuração", () => {
  it("começa vazia, com os parâmetros padrão, e lista o que falta da contratada", async () => {
    const config = await lerConfig(banco);
    expect(config.faltando).toEqual(["razão social", "CNPJ", "endereço da sede", "CEP", "e-mail", "representante legal"]);
    expect(config.parametros.vigenciaMeses).toBe(12);
    expect(config.parametros.foro).toBe("Caruaru/PE");
  });

  it("aceita salvar a contratada aos poucos, mas recusa dado preenchido errado e parâmetro inválido", async () => {
    const { italo } = await cenario();
    expect((await salvarConfig(banco, italo, { contratada: { razaoSocial: "Empresa Exemplo Ltda" }, parametros: {} })).ok).toBe(true);
    expect((await lerConfig(banco)).faltando).not.toContain("razão social");
    const ruim = await salvarConfig(banco, italo, { contratada: { cnpj: "123" }, parametros: { vigenciaMeses: "12", permanenciaMeses: "20" } });
    expect(ruim.ok).toBe(false);
    if (!ruim.ok && "erros" in ruim) expect(Object.keys(ruim.erros).sort()).toEqual(["cnpj", "permanenciaMeses"]);
  });
});

describe("rascunho e geração", () => {
  it("bloqueia a geração enquanto faltar dado da contratada ou da contratante", async () => {
    const { italo } = await cenario();
    const r = await criarRascunho(banco, italo, { contratante: { ...CONTRATANTE_TESTE }, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    const semConfig = await gerarContrato(banco, italo, r.id, "2026-12-08");
    expect(semConfig.ok).toBe(false);
    if (!semConfig.ok) expect(semConfig.motivo).toContain("Faltam dados da contratada na configuração: razão social, CNPJ");

    await configurar(italo);
    await atualizarRascunho(banco, italo, r.id, { contratante: { ...CONTRATANTE_TESTE, cpf: "111" }, pagamento: PAG_B });
    const semCpf = await gerarContrato(banco, italo, r.id, "2026-12-08");
    expect(semCpf.ok).toBe(false);
    if (!semCpf.ok) expect(semCpf.motivo).toContain("CPF inválido");
  });

  it("gera: número, PDF no volume com hash, cadastro da contratante, dados congelados e histórico", async () => {
    const { italo } = await cenario();
    await configurar(italo);
    const r = await criarRascunho(banco, italo, { contratante: { ...CONTRATANTE_TESTE }, pagamento: PAG_B, dataPrimeiroPagamento: "2026-12-10" });
    if (!r.ok) throw new Error(r.motivo);
    const g = await gerarContrato(banco, italo, r.id, "2026-12-08");
    expect(g).toEqual({ ok: true, numero: "DDL-2026-0001" });

    const [c] = await banco.select().from(contratos).where(eq(contratos.id, r.id));
    expect(c.status).toBe("gerado");
    expect(c.modeloVersao).toBe("mentoria-v1");
    expect(c.dataPrimeiroPagamento).toBe("2026-12-10");
    const pdf = await lerArquivoContrato(c.arquivoPdf!);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(createHash("sha256").update(pdf).digest("hex")).toBe(c.hashPdf);
    expect((c.dados as { dataAssinatura: string }).dataAssinatura).toBe("2026-12-08");

    // Cadastro da contratante para autocompletar o próximo contrato.
    const achadas = await buscarContratantes(banco, italo, "529.982");
    expect(achadas.map((a) => a.nome)).toEqual(["Maria Exemplo da Silva"]);
    expect(await contratosEmVigorDoCpf(banco, "52998224725")).toHaveLength(1);

    // O segundo contrato pega o próximo número.
    const r2 = await criarRascunho(banco, italo, { contratante: { ...CONTRATANTE_TESTE }, pagamento: { modalidade: "A", valorTotal: 499700 } });
    if (!r2.ok) throw new Error(r2.motivo);
    expect(await gerarContrato(banco, italo, r2.id, "2026-12-08")).toEqual({ ok: true, numero: "DDL-2026-0002" });

    const d = await detalheContrato(banco, r.id);
    expect(d?.eventos.map((e) => e.tipo)).toEqual(["gerado", "criado"]);
    expect(d?.geradoPor).toBe(italo.nome);
    // Histórico por aluna.
    const daAluna = await listarContratos(banco, { contratanteId: c.contratanteId! });
    expect(daAluna.map((x) => x.numero).sort()).toEqual(["DDL-2026-0001", "DDL-2026-0002"]);
    expect(daAluna.find((x) => x.numero === "DDL-2026-0001")?.valor).toBe(536400); // 997 + 11 × 397
  });

  it("contrato gerado não muda nem pelo app nem direto no banco", async () => {
    const { italo } = await cenario();
    await configurar(italo);
    const r = await criarRascunho(banco, italo, { contratante: { ...CONTRATANTE_TESTE }, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    await gerarContrato(banco, italo, r.id, "2026-12-08");
    expect((await atualizarRascunho(banco, italo, r.id, { contratante: {}, pagamento: PAG_B })).ok).toBe(false);
    expect((await gerarContrato(banco, italo, r.id, "2026-12-08")).ok).toBe(false);
    await expect(pg.query(`update contratos set mensalidade = 1 where id = '${r.id}'`)).rejects.toThrow(/não pode ser alterado/);
    await expect(pg.query(`update contratos set status = 'rascunho' where id = '${r.id}'`)).rejects.toThrow(/não pode ser alterado/);
    await expect(pg.query(`delete from contratos where id = '${r.id}'`)).rejects.toThrow(/não pode ser apagado/);
    await expect(pg.query(`delete from eventos_contrato`)).rejects.toThrow(/não pode ser alterado nem apagado/);
  });
});

describe("status", () => {
  it("gerado → enviado → assinado (só PDF), e cancelado não volta", async () => {
    const { italo } = await cenario();
    await configurar(italo);
    const r = await criarRascunho(banco, italo, { contratante: { ...CONTRATANTE_TESTE }, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    expect((await marcarEnviado(banco, italo, r.id)).ok).toBe(false); // rascunho
    await gerarContrato(banco, italo, r.id, "2026-12-08");
    expect((await marcarEnviado(banco, italo, r.id)).ok).toBe(true);

    const naoPdf = await anexarAssinado(banco, italo, r.id, { nome: "foto.png", tipo: "image/png", bytes: new Uint8Array([1, 2, 3]) });
    expect(naoPdf).toEqual({ ok: false, motivo: "Envie o contrato assinado em PDF." });
    const falsoPdf = await anexarAssinado(banco, italo, r.id, { nome: "x.pdf", tipo: "application/pdf", bytes: new TextEncoder().encode("<html>") });
    expect(falsoPdf.ok).toBe(false);
    const ok = await anexarAssinado(banco, italo, r.id, { nome: "contrato assinado.pdf", tipo: "application/pdf", bytes: new TextEncoder().encode("%PDF-1.7 assinado") });
    expect(ok.ok).toBe(true);
    const [c] = await banco.select().from(contratos).where(eq(contratos.id, r.id));
    expect(c.status).toBe("assinado");
    expect((await lerArquivoContrato(c.arquivoAssinado!)).toString()).toBe("%PDF-1.7 assinado");

    expect((await cancelarContrato(banco, italo, r.id, "")).ok).toBe(false);
    expect((await cancelarContrato(banco, italo, r.id, "Aluna desistiu no prazo de arrependimento")).ok).toBe(true);
    await expect(pg.query(`update contratos set status = 'assinado' where id = '${r.id}'`)).rejects.toThrow(/não volta a valer/);
  });

  it("rascunho também pode ser cancelado", async () => {
    const { italo } = await cenario();
    const r = await criarRascunho(banco, italo, { contratante: {}, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    expect((await cancelarContrato(banco, italo, r.id, "Criado por engano")).ok).toBe(true);
  });

  it("nova versão: copia os dados e, ao ser gerada, cancela a anterior", async () => {
    const { italo } = await cenario();
    await configurar(italo);
    const r = await criarRascunho(banco, italo, { contratante: { ...CONTRATANTE_TESTE }, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    await gerarContrato(banco, italo, r.id, "2026-12-08");
    const v2 = await novaVersao(banco, italo, r.id);
    if (!v2.ok) throw new Error(v2.motivo);
    expect(await novaVersao(banco, italo, r.id)).toEqual({ ok: true, id: v2.id }); // não duplica
    await atualizarRascunho(banco, italo, v2.id, { contratante: { ...CONTRATANTE_TESTE, numero: "200" }, pagamento: PAG_B });
    expect(await gerarContrato(banco, italo, v2.id, "2026-12-09")).toEqual({ ok: true, numero: "DDL-2026-0002" });
    const [antigo] = await banco.select().from(contratos).where(eq(contratos.id, r.id));
    expect(antigo.status).toBe("cancelado");
    expect(antigo.motivoCancelamento).toBe("Substituído por DDL-2026-0002");
  });
});

describe("link para a aluna preencher", () => {
  it("a aluna preenche uma vez; o link expira, é revogado ao criar outro e some quando o contrato é gerado", async () => {
    const { italo } = await cenario();
    await configurar(italo);
    const r = await criarRascunho(banco, italo, { contratante: { nome: "Maria" }, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    const agora = new Date("2026-12-08T12:00:00Z");
    const l1 = await criarLink(banco, italo, r.id, agora);
    if (!l1.ok) throw new Error(l1.motivo);
    const l2 = await criarLink(banco, italo, r.id, agora);
    if (!l2.ok) throw new Error(l2.motivo);
    expect((await lerLink(banco, l1.token, agora)).ok).toBe(false); // revogado pelo segundo
    expect((await lerLink(banco, "x".repeat(43), agora)).ok).toBe(false);

    const aberto = await lerLink(banco, l2.token, agora);
    if (!aberto.ok) throw new Error(aberto.motivo);
    expect(aberto.link.contratante.nome).toBe("Maria");
    expect(aberto.link.pagamento).toEqual(PAG_B);

    const incompleto = await enviarPeloLink(banco, l2.token, { ...CONTRATANTE_VAZIA, nome: "Maria Exemplo" }, "1.2.3.4", agora);
    expect(incompleto.ok).toBe(false);
    if (!incompleto.ok && "erros" in incompleto) expect(incompleto.erros.cpf).toBe("CPF inválido.");

    const ok = await enviarPeloLink(banco, l2.token, { ...CONTRATANTE_TESTE }, "1.2.3.4", agora);
    expect(ok.ok).toBe(true);
    const repetido = await enviarPeloLink(banco, l2.token, { ...CONTRATANTE_TESTE }, "1.2.3.4", agora);
    expect(repetido.ok).toBe(false);

    const ev = await banco.select().from(eventosContrato).where(eq(eventosContrato.contratoId, r.id));
    const preenchido = ev.find((e) => e.tipo === "preenchido_pela_aluna");
    expect(preenchido?.autorId).toBeNull();
    expect(preenchido?.ip).toBe("1.2.3.4");

    // Com os dados da aluna, a equipe gera.
    expect((await gerarContrato(banco, italo, r.id, "2026-12-08")).ok).toBe(true);
    expect((await criarLink(banco, italo, r.id)).ok).toBe(false);
  });

  it("link vencido não abre", async () => {
    const { italo } = await cenario();
    const r = await criarRascunho(banco, italo, { contratante: {}, pagamento: PAG_B });
    if (!r.ok) throw new Error(r.motivo);
    const l = await criarLink(banco, italo, r.id, new Date("2026-12-01T12:00:00Z"));
    if (!l.ok) throw new Error(l.motivo);
    expect((await lerLink(banco, l.token, new Date("2026-12-08T12:00:01Z"))).ok).toBe(false);
  });
});
