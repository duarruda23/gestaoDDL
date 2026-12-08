import type { BlocoFinal } from "@/lib/contratos/motor";

// Pré-visualização do contrato como "folha": mesmo texto do PDF, com os trechos
// preenchidos pelo sistema destacados e os que faltam marcados.

export function Previa({ blocos, destacar = true }: { blocos: BlocoFinal[]; destacar?: boolean }) {
  return (
    <div className="contrato-folha" aria-label="Pré-visualização do contrato">
      {blocos.map((b, i) =>
        b.tipo === "separador" ? (
          <p key={i} aria-hidden="true">
            ⸻
          </p>
        ) : (
          <p key={i}>
            {b.numero && `${b.numero} `}
            {b.segmentos.map((s, j) =>
              s.campo && destacar ? (
                <mark key={j} className={s.vazio ? "contrato-vazio" : "contrato-campo"} title={s.vazio ? "Falta preencher" : undefined}>
                  {s.texto}
                </mark>
              ) : (
                <span key={j}>{s.texto}</span>
              )
            )}
          </p>
        )
      )}
    </div>
  );
}
