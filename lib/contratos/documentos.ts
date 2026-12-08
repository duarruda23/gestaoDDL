// Validação e máscara dos documentos e contatos do contrato. Puro: usado no
// formulário (navegador) e revalidado no servidor.

export function soDigitos(v: string): string {
  return v.replace(/\D/g, "");
}

// ---------- CPF ----------

export function cpfValido(v: string): boolean {
  const d = soDigitos(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (base: string) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (base.length + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(d.slice(0, 9)) === Number(d[9]) && dv(d.slice(0, 10)) === Number(d[10]);
}

export function mascararCpf(v: string): string {
  const d = soDigitos(v).slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

// ---------- CNPJ (numérico e alfanumérico, IN RFB 2.229/2024, vigente desde 07/2026) ----------
// 12 posições alfanuméricas (A-Z, 0-9) + 2 dígitos verificadores numéricos.
// Cada caractere vale (código ASCII − 48): "0".."9" = 0..9, "A" = 17, "B" = 18 ...

export function normalizarCnpj(v: string): string {
  return v.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

export function cnpjValido(v: string): boolean {
  const c = normalizarCnpj(v);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < base.length; i++) soma += (base.charCodeAt(i) - 48) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(c.slice(0, 12)) === Number(c[12]) && dv(c.slice(0, 13)) === Number(c[13]);
}

export function mascararCnpj(v: string): string {
  const c = normalizarCnpj(v).slice(0, 14);
  return c
    .replace(/^(\w{2})(\w)/, "$1.$2")
    .replace(/^(\w{2})\.(\w{3})(\w)/, "$1.$2.$3")
    .replace(/\.(\w{3})(\w)/, ".$1/$2")
    .replace(/\/(\w{4})(\w)/, "/$1-$2");
}

// ---------- CEP, telefone, e-mail ----------

export function cepValido(v: string): boolean {
  return soDigitos(v).length === 8;
}

export function mascararCep(v: string): string {
  return soDigitos(v).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2");
}

// WhatsApp brasileiro: DDD + 8 ou 9 dígitos. Aceita "+55" na frente.
export function normalizarWhatsapp(v: string): string {
  let d = soDigitos(v);
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d;
}

export function whatsappValido(v: string): boolean {
  const d = normalizarWhatsapp(v);
  return /^[1-9]{2}9?\d{8}$/.test(d);
}

export function mascararWhatsapp(v: string): string {
  const d = normalizarWhatsapp(v).slice(0, 11);
  if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, "($1) $2").replace(/(\d{4})(\d{1,4})$/, "$1-$2");
  return d.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
}

export function emailValido(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;
