"use client";
import { useState } from "react";

/** Mini gráfico de vendas semanais (uma série só, sem legenda). Passe o mouse para ver cada semana. */
export function MiniGrafico({
  valores,
  largura = 140,
  altura = 44,
  rotulo = "Vendas por semana",
}: {
  valores: number[];
  largura?: number;
  altura?: number;
  rotulo?: string;
}) {
  const [foco, setFoco] = useState<number | null>(null);
  const pad = 5;
  const max = Math.max(1, ...valores);
  const passo = (largura - pad * 2) / Math.max(1, valores.length - 1);
  const x = (i: number) => pad + i * passo;
  const y = (v: number) => altura - pad - (v / max) * (altura - pad * 2);
  const pontos = valores.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const ultimo = valores.length - 1;
  const n = valores.length;
  const rotuloSemana = (i: number) => (i === ultimo ? "Esta semana" : `Há ${ultimo - i} sem.`);

  return (
    <div className="relative shrink-0" style={{ width: largura }}>
      <svg
        width={largura}
        height={altura}
        role="img"
        aria-label={`${rotulo}: ${valores.join(", ")}`}
        onMouseLeave={() => setFoco(null)}
      >
        <line x1={pad} x2={largura - pad} y1={altura - pad} y2={altura - pad} stroke="var(--borda)" strokeWidth={1} />
        <polyline points={pontos} fill="none" stroke="var(--texto-2)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {foco !== null && (
          <line x1={x(foco)} x2={x(foco)} y1={pad} y2={altura - pad} stroke="var(--texto-2)" strokeWidth={1} strokeDasharray="2 2" />
        )}
        <circle
          cx={x(foco ?? ultimo)}
          cy={y(valores[foco ?? ultimo])}
          r={4}
          fill={foco === null ? "var(--critico)" : "var(--texto)"}
          stroke="var(--superficie)"
          strokeWidth={2}
        />
        {valores.map((_, i) => (
          <rect
            key={i}
            x={x(i) - passo / 2}
            y={0}
            width={passo}
            height={altura}
            fill="transparent"
            onMouseEnter={() => setFoco(i)}
          />
        ))}
      </svg>
      {foco !== null && (
        <div
          className="pointer-events-none absolute -top-9 z-10 whitespace-nowrap rounded-md border border-borda bg-superficie-2 px-2 py-1 text-[13px] shadow-lg"
          style={{ left: Math.min(Math.max(x(foco) - 40, -10), largura - 70) }}
        >
          <span className="text-texto-2">{rotuloSemana(foco)}: </span>
          <span className="num font-medium">{valores[foco]} un</span>
        </div>
      )}
      <p className="sr-only">{`Últimas ${n} semanas`}</p>
    </div>
  );
}
