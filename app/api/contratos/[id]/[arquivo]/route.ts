import { obterBanco } from "@/db";
import { obterConta } from "@/lib/servidor/dal";
import { podeGerirContratos } from "@/lib/servidor/permissoes";
import { contratoPorId, lerArquivoContrato, registrarDownload } from "@/lib/servidor/contratos-nucleo";
import { gerarDocx } from "@/lib/contratos/arquivos";
import { montarContrato } from "@/lib/contratos/modelos";
import type { DadosContrato } from "@/lib/contratos/tipos";

// Download do contrato: PDF gerado (o arquivo guardado, com o hash registrado), DOCX
// (remontado do texto congelado, para quem precisar editar fora do sistema) e o PDF
// assinado. Só dono e quem gerencia acessos; cada download vai para o histórico.

const TIPOS = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  assinado: "application/pdf",
} as const;

function nomeArquivo(numero: string, nome: string, sufixo: string, ext: string): string {
  const slug = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  return `contrato-${numero}${slug ? `-${slug}` : ""}${sufixo}.${ext}`;
}

export async function GET(_req: Request, ctx: RouteContext<"/api/contratos/[id]/[arquivo]">) {
  const conta = await obterConta();
  if (!conta) return new Response("Entre na sua conta.", { status: 401 });
  if (!podeGerirContratos(conta)) return new Response("Sem permissão.", { status: 403 });
  const { id, arquivo } = await ctx.params;
  if (!(arquivo in TIPOS)) return new Response("Arquivo não encontrado.", { status: 404 });
  const banco = obterBanco();
  const c = await contratoPorId(banco, id);
  if (!c || !c.numero || !c.dados || !c.modeloVersao) return new Response("Contrato não encontrado.", { status: 404 });
  const dados = c.dados as DadosContrato;

  let bytes: Buffer;
  let nome: string;
  if (arquivo === "pdf") {
    if (!c.arquivoPdf) return new Response("PDF não encontrado.", { status: 404 });
    bytes = await lerArquivoContrato(c.arquivoPdf);
    nome = nomeArquivo(c.numero, dados.contratante.nome, "", "pdf");
    await registrarDownload(banco, conta, c.id, "PDF");
  } else if (arquivo === "docx") {
    bytes = await gerarDocx(montarContrato(dados, c.modeloVersao), { titulo: `Contrato ${c.numero}`, criadoEm: c.geradoEm ?? new Date() });
    nome = nomeArquivo(c.numero, dados.contratante.nome, "", "docx");
    await registrarDownload(banco, conta, c.id, "DOCX");
  } else {
    if (!c.arquivoAssinado) return new Response("Ainda não há PDF assinado.", { status: 404 });
    bytes = await lerArquivoContrato(c.arquivoAssinado);
    nome = nomeArquivo(c.numero, dados.contratante.nome, "-assinado", "pdf");
    await registrarDownload(banco, conta, c.id, "PDF assinado");
  }

  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": TIPOS[arquivo as keyof typeof TIPOS],
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}
