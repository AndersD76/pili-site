import Link from "next/link";
import { formatDateTime } from "@/lib/datetime";
import {
  EVENTOS_DO_SITE,
  PERIODOS,
  type Comparacao,
  type LinhaRanking,
  type Periodo,
  type ResultadoAnalytics,
} from "@/lib/ga4";
import { GraficoDiario } from "@/components/admin/analytics/grafico-diario";
import {
  Indicador,
  ListaRanqueada,
  Variacao,
  formatarDuracao,
  formatarNumero,
} from "@/components/admin/analytics/indicadores";
import { cn } from "@/lib/utils";

export interface LeadsDoPeriodo {
  linhas: LinhaRanking[];
  total: Comparacao;
}

const ROTULO_EVENTO: Record<(typeof EVENTOS_DO_SITE)[number], string> = {
  catalogo_folhear: "Abriram o catálogo para folhear",
  catalogo_confirmacao: "Confirmaram o catálogo no WhatsApp",
  calculadora_calcular: "Usaram a calculadora",
  whatsapp_click: "Clicaram no WhatsApp",
  generate_lead: "Enviaram um formulário",
};

function FiltroPeriodo({ atual }: { atual: Periodo }) {
  return (
    <nav aria-label="Período" className="flex flex-wrap gap-2">
      {PERIODOS.map((p) => (
        <Link
          key={p}
          href={`/admin/analytics?periodo=${p}`}
          aria-current={p === atual ? "page" : undefined}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm transition-colors",
            p === atual
              ? "border-pili-black bg-pili-black text-pili-white"
              : "border-pili-mist bg-pili-white text-pili-black hover:border-pili-cement",
          )}
        >
          Últimos {p} dias
        </Link>
      ))}
    </nav>
  );
}

function Configurar() {
  return (
    <section className="rounded-lg border border-pili-mist bg-pili-white p-6 text-sm text-pili-black">
      <h2 className="text-base font-semibold">Conectar o Google Analytics</h2>
      <p className="mt-1 text-pili-concrete">
        O site já envia as visitas para o Google Analytics 4. Para os números
        aparecerem aqui, o servidor precisa de uma conta de serviço com acesso
        de leitura à propriedade:
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5">
        <li>
          No Google Cloud (console.cloud.google.com), num projeto da PILI, ative
          a <strong>Google Analytics Data API</strong>.
        </li>
        <li>
          Em IAM e administrador → Contas de serviço, crie uma conta de serviço
          e gere uma chave do tipo JSON.
        </li>
        <li>
          No Google Analytics, na propriedade que recebe os dados de
          www.pili.ind.br, abra Administrador → Gerenciamento de acesso à
          propriedade e adicione o e-mail da conta de serviço como{" "}
          <strong>Leitor</strong>.
        </li>
        <li>
          No Railway, serviço pili-site, crie as variáveis{" "}
          <code className="rounded bg-pili-paper px-1">GA4_PROPERTY_ID</code> (o
          número da propriedade, em Administrador → Detalhes da propriedade) e{" "}
          <code className="rounded bg-pili-paper px-1">GA4_SERVICE_ACCOUNT_JSON</code>{" "}
          (o conteúdo inteiro do arquivo da chave).
        </li>
      </ol>
    </section>
  );
}

function TabelaEventos({
  eventos,
  periodo,
}: {
  eventos: Record<(typeof EVENTOS_DO_SITE)[number], Comparacao>;
  periodo: Periodo;
}) {
  return (
    <section className="rounded-lg border border-pili-mist bg-pili-white p-5">
      <h2 className="text-base font-semibold text-pili-black">O que os visitantes fizeram</h2>
      <p className="text-xs text-pili-concrete">Vezes que cada ação aconteceu no período</p>
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-xs text-pili-concrete">
          <tr>
            <th className="pb-2 font-medium">Ação</th>
            <th className="pb-2 text-right font-medium">Período</th>
            <th className="hidden pb-2 text-right font-medium sm:table-cell">Anterior</th>
          </tr>
        </thead>
        <tbody>
          {EVENTOS_DO_SITE.map((nome) => (
            <tr key={nome} className="border-t border-pili-mist align-top">
              <td className="py-2.5 pr-3">
                <span className="text-pili-black">{ROTULO_EVENTO[nome]}</span>
                <div>
                  <Variacao valor={eventos[nome]} periodo={periodo} />
                </div>
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums text-pili-black">
                {formatarNumero(eventos[nome].atual)}
              </td>
              <td className="hidden py-2.5 text-right tabular-nums text-pili-concrete sm:table-cell">
                {formatarNumero(eventos[nome].anterior)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/**
 * A página de analytics do painel, sem a busca de dados: a página do admin
 * busca no GA e no banco e passa tudo para cá.
 */
export function PainelAnalytics({
  periodo,
  resultado,
  tempoReal,
  leads,
}: {
  periodo: Periodo;
  resultado: ResultadoAnalytics;
  tempoReal: number | null;
  leads: LeadsDoPeriodo | null;
}) {
  const dados = resultado.estado === "ok" ? resultado.dados : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-pili-black">Analytics</h1>
        <p className="mt-1 max-w-3xl text-sm text-pili-concrete">
          Visitas de www.pili.ind.br pelo Google Analytics 4, em dias completos
          até ontem. O Analytics só conta quem aceitou os cookies de análise; os
          leads vêm do banco e contam todos os contatos.
        </p>
      </div>

      <FiltroPeriodo atual={periodo} />

      {resultado.estado === "sem-configuracao" && <Configurar />}
      {resultado.estado === "erro" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-medium">Não foi possível ler o Google Analytics.</p>
          <p className="mt-1">{resultado.mensagem}</p>
          {resultado.dica && <p className="mt-2">{resultado.dica}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tempoReal !== null && (
          <Indicador
            rotulo="No site agora"
            valor={formatarNumero(tempoReal)}
            periodo={periodo}
            nota="Usuários nos últimos 30 minutos"
          />
        )}
        {dados && (
          <>
            <Indicador
              rotulo="Usuários"
              valor={formatarNumero(dados.totais.usuarios.atual)}
              comparacao={dados.totais.usuarios}
              periodo={periodo}
            />
            <Indicador
              rotulo="Novos usuários"
              valor={formatarNumero(dados.totais.novosUsuarios.atual)}
              comparacao={dados.totais.novosUsuarios}
              periodo={periodo}
            />
            <Indicador
              rotulo="Sessões"
              valor={formatarNumero(dados.totais.sessoes.atual)}
              comparacao={dados.totais.sessoes}
              periodo={periodo}
            />
            <Indicador
              rotulo="Páginas vistas"
              valor={formatarNumero(dados.totais.visualizacoes.atual)}
              comparacao={dados.totais.visualizacoes}
              periodo={periodo}
            />
            <Indicador
              rotulo="Taxa de engajamento"
              valor={`${Math.round(dados.totais.engajamento.atual * 100)}%`}
              comparacao={dados.totais.engajamento}
              periodo={periodo}
            />
            <Indicador
              rotulo="Tempo médio por sessão"
              valor={formatarDuracao(dados.totais.duracaoMedia.atual)}
              comparacao={dados.totais.duracaoMedia}
              periodo={periodo}
            />
          </>
        )}
        {leads && (
          <Indicador
            rotulo="Leads recebidos"
            valor={formatarNumero(leads.total.atual)}
            comparacao={leads.total}
            periodo={periodo}
            nota="Do banco do site"
          />
        )}
      </div>

      {dados && (
        <section className="rounded-lg border border-pili-mist bg-pili-white p-5">
          <h2 className="text-base font-semibold text-pili-black">Usuários por dia</h2>
          <p className="mb-4 text-xs text-pili-concrete">Últimos {periodo} dias, até ontem</p>
          <GraficoDiario dias={dados.dias} />
        </section>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {dados && <TabelaEventos eventos={dados.eventos} periodo={periodo} />}
        {leads && (
          <ListaRanqueada
            titulo="Leads por origem"
            unidade="leads no período, do banco do site"
            linhas={leads.linhas}
            vazio="Nenhum lead no período."
          />
        )}
      </div>

      {dados && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ListaRanqueada titulo="Páginas mais vistas" unidade="visualizações" linhas={dados.paginas} />
            <ListaRanqueada
              titulo="De onde vêm as visitas"
              unidade="sessões por canal"
              linhas={dados.canais}
              mostrarParticipacao
            />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ListaRanqueada titulo="Origem e mídia" unidade="sessões" linhas={dados.origens} />
            <ListaRanqueada titulo="Cidades" unidade="usuários" linhas={dados.cidades} />
            <ListaRanqueada titulo="Países" unidade="usuários" linhas={dados.paises} mostrarParticipacao />
            <ListaRanqueada
              titulo="Dispositivos"
              unidade="usuários"
              linhas={dados.dispositivos}
              mostrarParticipacao
            />
          </div>
          <p className="text-xs text-pili-concrete">
            Consultado no Google Analytics em {formatDateTime(dados.geradoEm)}. Os
            números ficam guardados por 10 minutos.
          </p>
        </>
      )}
    </div>
  );
}
