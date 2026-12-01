import {
  categoriaDocumento,
  linkSeguro,
  MAX_DOCUMENTO_BYTES,
  nivelDoAviso,
  NIVEIS,
  type AvisoPortal,
  type DocumentoPortal,
} from "./contrato";

/**
 * O que muda no banco a cada snapshot — decidido aqui, sem banco, para poder
 * ser testado. `aplicar.ts` só executa o plano.
 */

/* ---------- avisos ---------- */

export interface AvisoExistente {
  id: string;
  chave: string;
  nivel: string;
  titulo: string;
  mensagem: string;
  resolvidoEm: Date | null;
}

/** Aviso do Portal já normalizado para gravar. */
export interface AvisoNormalizado {
  chave: string;
  tipo: string;
  nivel: string;
  titulo: string;
  mensagem: string;
  data: Date;
  link: string | null;
}

export interface PlanoAvisos {
  criar: AvisoNormalizado[];
  atualizar: {
    id: string;
    aviso: AvisoNormalizado;
    /** Estava resolvido e voltou à lista: abre de novo. */
    reabrir: boolean;
    /** Mudou o que o cliente lê: volta a aparecer como não lido. */
    zerarLido: boolean;
  }[];
  /** Saíram da lista do Portal: viram "resolvidos", não são apagados. */
  resolver: string[];
}

export function normalizarAviso(
  a: AvisoPortal,
  dataDoPortal: (v: string) => Date | null,
  agora: Date,
): AvisoNormalizado {
  return {
    chave: a.chave,
    tipo: a.tipo.trim().toUpperCase(),
    nivel: nivelDoAviso(a.nivel),
    titulo: a.titulo.trim(),
    mensagem: a.mensagem.trim(),
    data: dataDoPortal(a.data) ?? agora,
    link: linkSeguro(a.link),
  };
}

/**
 * Compara a lista completa que o Portal mandou com o que o site tem.
 *
 * A lista do Portal é a verdade do momento: o que está nela fica aberto, o
 * que não está é dado como resolvido. Chave repetida no Portal vale a última.
 */
export function planejarAvisos(
  existentes: AvisoExistente[],
  recebidos: AvisoNormalizado[],
): PlanoAvisos {
  const porChave = new Map<string, AvisoNormalizado>();
  for (const a of recebidos) porChave.set(a.chave, a);

  const atuais = new Map(existentes.map((e) => [e.chave, e]));
  const plano: PlanoAvisos = { criar: [], atualizar: [], resolver: [] };

  for (const aviso of porChave.values()) {
    const atual = atuais.get(aviso.chave);
    if (!atual) {
      plano.criar.push(aviso);
      continue;
    }
    const reabrir = atual.resolvidoEm !== null;
    const mudouTexto =
      atual.nivel !== aviso.nivel ||
      atual.titulo !== aviso.titulo ||
      atual.mensagem !== aviso.mensagem;
    plano.atualizar.push({
      id: atual.id,
      aviso,
      reabrir,
      zerarLido: reabrir || mudouTexto,
    });
  }

  for (const e of existentes) {
    if (!porChave.has(e.chave) && e.resolvidoEm === null) {
      plano.resolver.push(e.id);
    }
  }

  return plano;
}

/** Peso do nível para ordenar: urgente primeiro. */
function pesoNivel(nivel: string): number {
  const i = (NIVEIS as readonly string[]).indexOf(nivel);
  return i === -1 ? NIVEIS.length : i;
}

/** Urgentes, depois atenção, depois informativos; dentro, o mais recente. */
export function ordenarAvisos<T extends { nivel: string; data: Date }>(
  avisos: T[],
): T[] {
  return [...avisos].sort(
    (a, b) =>
      pesoNivel(a.nivel) - pesoNivel(b.nivel) ||
      b.data.getTime() - a.data.getTime(),
  );
}

/* ---------- documentos ---------- */

export interface DocumentoExistente {
  id: string;
  origemArquivoId: string;
  size: number;
}

export interface PlanoDocumentos {
  /** Novos, ou com tamanho diferente do que o site guardou. */
  baixar: DocumentoPortal[];
  /** Já estão aqui: só título, categoria e nome podem ter mudado. */
  manter: DocumentoPortal[];
  /** Saíram do Portal (revisão trocada, arquivo retirado). */
  remover: string[];
  /** Não entram, com o motivo — vai para o log da sincronização. */
  ignorados: { doc: DocumentoPortal; motivo: string }[];
}

export function planejarDocumentos(
  existentes: DocumentoExistente[],
  recebidos: DocumentoPortal[],
): PlanoDocumentos {
  const plano: PlanoDocumentos = {
    baixar: [],
    manter: [],
    remover: [],
    ignorados: [],
  };
  const atuais = new Map(existentes.map((e) => [e.origemArquivoId, e]));
  const aceitos = new Set<string>();

  for (const doc of recebidos) {
    if (aceitos.has(doc.arquivo_id)) continue;
    if (!categoriaDocumento(doc.categoria)) {
      plano.ignorados.push({ doc, motivo: `categoria ${doc.categoria} desconhecida` });
      continue;
    }
    if (doc.tamanho !== null && doc.tamanho > MAX_DOCUMENTO_BYTES) {
      plano.ignorados.push({ doc, motivo: "arquivo maior que o limite" });
      continue;
    }
    aceitos.add(doc.arquivo_id);

    const atual = atuais.get(doc.arquivo_id);
    if (!atual || (doc.tamanho !== null && doc.tamanho !== atual.size)) {
      plano.baixar.push(doc);
    } else {
      plano.manter.push(doc);
    }
  }

  for (const e of existentes) {
    if (!aceitos.has(e.origemArquivoId)) plano.remover.push(e.id);
  }

  return plano;
}
