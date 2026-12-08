// Formatação de datas para as telas de contrato (fuso de Recife, com ano).
const DATA_HORA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const DATA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Recife", day: "2-digit", month: "2-digit", year: "numeric" });

export function dataHoraContrato(d: Date): string {
  return DATA_HORA.format(d);
}

export function dataContrato(d: Date): string {
  return DATA.format(d);
}

// "2026-12-10" → "10/12/2026"
export function dataIsoContrato(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}
