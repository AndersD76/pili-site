import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Comparacao, LinhaRanking } from "@/lib/ga4";
import { cn } from "@/lib/utils";

const inteiro = new Intl.NumberFormat("pt-BR");
const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const porcento = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });

/** 1.284 até 9.999; acima disso, 12,9 mil. */
export function formatarNumero(valor: number): string {
  return Math.abs(valor) < 10_000 ? inteiro.format(Math.round(valor)) : compacto.format(valor);
}

export function formatarDuracao(segundos: number): string {
  const total = Math.round(segundos);
  const min = Math.floor(total / 60);
  const seg = total % 60;
  return `${min}min ${String(seg).padStart(2, "0")}s`;
}

/** Variação relativa; `null` quando o período anterior é zero. */
export function variacao({ atual, anterior }: Comparacao): number | null {
  if (anterior === 0) return null;
  return (atual - anterior) / anterior;
}

/**
 * Seta, sinal e texto: a direção nunca depende só da cor. Subir é bom em
 * todos os indicadores desta página.
 */
export function Variacao({ valor, periodo }: { valor: Comparacao; periodo: number }) {
  const v = variacao(valor);
  if (v === null) {
    return (
      <span className="text-xs text-pili-concrete">
        {valor.atual > 0 ? "sem dados no período anterior" : `nada nos ${periodo} dias anteriores`}
      </span>
    );
  }
  const arredondado = Math.round(v * 100);
  const Icone = arredondado > 0 ? ArrowUpRight : arredondado < 0 ? ArrowDownRight : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium",
        arredondado > 0 && "text-pili-success",
        arredondado < 0 && "text-pili-danger",
        arredondado === 0 && "text-pili-concrete",
      )}
    >
      <Icone className="size-3.5" aria-hidden="true" />
      {arredondado > 0 ? "+" : ""}
      {arredondado}%
      <span className="ml-1 font-normal text-pili-concrete">vs {periodo} dias anteriores</span>
    </span>
  );
}

export function Indicador({
  rotulo,
  valor,
  comparacao,
  periodo,
  nota,
}: {
  rotulo: string;
  valor: string;
  comparacao?: Comparacao;
  periodo: number;
  nota?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-pili-mist bg-pili-white p-4">
      <span className="text-sm text-pili-concrete">{rotulo}</span>
      <span className="font-display text-2xl font-bold text-pili-black">{valor}</span>
      {comparacao && <Variacao valor={comparacao} periodo={periodo} />}
      {nota && <span className="text-xs text-pili-concrete">{nota}</span>}
    </div>
  );
}

/**
 * Lista ranqueada: nome, valor e uma barra por linha, todas na mesma escala
 * (a maior linha ocupa a largura inteira). Uma cor só: aqui o que importa é
 * o tamanho, não a identidade.
 */
export function ListaRanqueada({
  titulo,
  linhas,
  unidade,
  vazio = "Sem dados no período.",
  mostrarParticipacao = false,
}: {
  titulo: string;
  linhas: LinhaRanking[];
  unidade: string;
  vazio?: string;
  mostrarParticipacao?: boolean;
}) {
  const maior = Math.max(0, ...linhas.map((l) => l.valor));
  const soma = linhas.reduce((s, l) => s + l.valor, 0);

  return (
    <section className="min-w-0 rounded-lg border border-pili-mist bg-pili-white p-5">
      <h2 className="text-base font-semibold text-pili-black">{titulo}</h2>
      <p className="text-xs text-pili-concrete first-letter:uppercase">{unidade}</p>
      {linhas.length === 0 ? (
        <p className="py-6 text-center text-sm text-pili-concrete">{vazio}</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {linhas.map((linha) => (
            <li key={linha.nome} title={`${linha.nome}: ${inteiro.format(linha.valor)} ${unidade}`}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate text-pili-black">{linha.nome}</span>
                <span className="shrink-0 tabular-nums text-pili-black">
                  {inteiro.format(linha.valor)}
                  {mostrarParticipacao && soma > 0 && (
                    <span className="ml-1.5 text-xs text-pili-concrete">
                      {porcento.format(linha.valor / soma)}
                    </span>
                  )}
                </span>
              </div>
              <div className="mt-1 h-2 w-full">
                <div
                  className="h-2 rounded-r-[4px] bg-pili-steel"
                  style={{ width: `${maior > 0 ? Math.max(1, (linha.valor / maior) * 100) : 0}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
