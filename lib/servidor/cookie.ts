// Nome e opções do cookie de sessão. Sem dependências: o proxy.ts importa
// este arquivo e não pode puxar nada que toque no banco.

export const COOKIE_SESSAO = "gdl_sessao";

export function opcoesDoCookie(expiraEm: Date) {
  return {
    httpOnly: true, // JavaScript da página não lê o token
    secure: process.env.NODE_ENV === "production", // só HTTPS em produção
    sameSite: "lax" as const, // não vai em requisições de outros sites (CSRF)
    path: "/",
    expires: expiraEm,
  };
}

// Rotas que funcionam sem sessão.
export function rotaPublica(caminho: string): boolean {
  return (
    caminho === "/entrar" ||
    caminho === "/entrar/esqueci" ||
    caminho.startsWith("/convite/") ||
    caminho.startsWith("/c/") || // link da aluna para preencher o contrato (token, sem conta)
    caminho.startsWith("/fontes/") || // fonte da prévia do contrato, usada também na página da aluna (licença OFL)
    caminho.startsWith("/api/n8n/") // autenticadas por N8N_TOKEN, não por cookie
  );
}
