"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";

/**
 * Catálogo folheável: as páginas do PDF viradas na tela.
 *
 * O desenho é o do arquivo, não uma remontagem em HTML — o pdf.js desenha
 * cada página do PDF gerado pelo site num canvas. Assim a capa, a malha da
 * ficha técnica e a tipografia chegam iguais às do arquivo. O catálogo é só
 * para ver na tela: não há botão de download.
 *
 * As páginas são A4 em pé. Em tela larga o catálogo abre como revista, com
 * duas páginas por vez e a folha girando pela lombada; no celular vai uma
 * página por vez, que ocupa a largura toda. Os controles flutuam sobre a área
 * das páginas, para nenhuma barra roubar altura, e a página aceita zoom:
 * pinça ou toque duplo no celular, duplo clique no computador.
 */

/** Duração da virada, em segundos. */
const VIRADA_S = 0.92;

/**
 * Curva da virada. Papel começa devagar, ganha peso quando passa da vertical
 * e assenta sem repique.
 */
const CURVA_VIRADA = [0.42, 0.02, 0.18, 1] as const;

/** Desenhos guardados em memória. O mais antigo sai primeiro. */
const MAX_CACHE = 24;

/**
 * Teto do desenho, em pixels de largura. Acima de ~16 milhões de pixels o
 * Safari do iPhone recusa o canvas; 3200 x 4525 fica abaixo disso.
 */
const PIXELS_MAXIMO = 3200;

/** Degrau dos tamanhos de desenho: redimensionar não redesenha a cada pixel. */
const DEGRAU = 64;

/** Proporção do A4 (altura ÷ largura) até a primeira página ser medida. */
const ASPECTO_A4 = 1.414;

const ZOOM_MAXIMO = 4;
/** Zoom do toque duplo. */
const ZOOM_DO_TOQUE = 2.5;
/** Dois toques mais próximos que isto, no tempo e no espaço, são um toque duplo. */
const TOQUE_DUPLO_MS = 280;
const TOQUE_DUPLO_PX = 40;

interface Props {
  /** Endereço do PDF que o folheto desenha. */
  pdfHref: string;
  aoFechar: () => void;
}

interface Zoom {
  escala: number;
  x: number;
  y: number;
}

const SEM_ZOOM: Zoom = { escala: 1, x: 0, y: 0 };

/** Páginas de cada vista: [esquerda, direita]. A capa vai sozinha à direita. */
function paginasDaVista(
  indice: number,
  duplo: boolean,
  total: number,
): [number | null, number | null] {
  if (total === 0) return [null, null];
  if (!duplo) {
    const n = indice + 1;
    return [null, n >= 1 && n <= total ? n : null];
  }
  if (indice <= 0) return [null, 1];
  const esquerda = indice * 2;
  const direita = esquerda + 1;
  return [
    esquerda <= total ? esquerda : null,
    direita <= total ? direita : null,
  ];
}

/** Quantas vistas o catálogo tem no modo atual. */
function totalDeVistas(duplo: boolean, total: number): number {
  if (total === 0) return 0;
  return duplo ? 1 + Math.ceil((total - 1) / 2) : total;
}

/** Largura do desenho em pixels, arredondada para cima: nunca menor que a tela. */
function pixelsDe(larguraCss: number, fator: number): number {
  const px = Math.ceil((larguraCss * fator) / DEGRAU) * DEGRAU;
  return Math.max(DEGRAU, Math.min(px, PIXELS_MAXIMO));
}

async function renderizarPagina(
  doc: PDFDocumentProxy,
  numero: number,
  larguraPx: number,
): Promise<string> {
  const pagina = await doc.getPage(numero);
  const base = pagina.getViewport({ scale: 1 });
  const viewport = pagina.getViewport({ scale: larguraPx / base.width });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const contexto = canvas.getContext("2d", { alpha: false });
  if (!contexto) throw new Error("canvas indisponível");

  await pagina.render({ canvas, canvasContext: contexto, viewport }).promise;
  // JPEG em vez de PNG: as páginas têm foto, e o PNG encheria a memória do
  // celular. Desenhada maior que a tela, a letra continua nítida.
  const imagem = canvas.toDataURL("image/jpeg", 0.9);
  // Libera o bitmap antes do GC — o Safari do iPhone é sovina com canvas.
  canvas.width = 0;
  canvas.height = 0;
  pagina.cleanup();
  return imagem;
}

export function CatalogoFolheto({ pdfHref, aoFechar }: Props) {
  const t = useTranslations();
  const semMovimento = useReducedMotion();

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [total, setTotal] = useState(0);
  const [aspecto, setAspecto] = useState(ASPECTO_A4);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState(false);

  const [indice, setIndice] = useState(0);
  const [area, setArea] = useState({ largura: 0, altura: 0 });
  const [dpr, setDpr] = useState(1);
  const [imagens, setImagens] = useState<Record<string, string>>({});
  /** +1 virando para a frente, -1 voltando, null parado. */
  const [virando, setVirando] = useState<1 | -1 | null>(null);
  const [zoom, setZoom] = useState<Zoom>(SEM_ZOOM);
  /** Pinça ou arraste em curso: o zoom segue o dedo, sem transição. */
  const [emGesto, setEmGesto] = useState(false);

  const areaRef = useRef<HTMLDivElement>(null);
  const imagensRef = useRef(imagens);
  useEffect(() => {
    imagensRef.current = imagens;
  }, [imagens]);

  /* ---------- Carrega o PDF ---------- */
  useEffect(() => {
    let vivo = true;
    // No pdf.js 6 quem libera worker e memória é a tarefa, não o documento.
    let tarefa: PDFDocumentLoadingTask | null = null;

    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        // O worker sai do próprio domínio: a CSP do site aceita worker-src
        // apenas de 'self'.
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        tarefa = pdfjs.getDocument({ url: pdfHref });
        tarefa.onProgress = ({
          loaded,
          total: bytes,
        }: {
          loaded: number;
          total: number;
        }) => {
          if (vivo && bytes > 0) setProgresso(Math.min(1, loaded / bytes));
        };

        const documento = await tarefa.promise;
        if (!vivo) return;
        const primeira = await documento.getPage(1);
        const vista = primeira.getViewport({ scale: 1 });
        setAspecto(vista.height / vista.width);
        setTotal(documento.numPages);
        setDoc(documento);
      } catch (err) {
        console.error("[CATALOGO_FOLHETO]", err);
        if (vivo) setErro(true);
      }
    })();

    return () => {
      vivo = false;
      void tarefa?.destroy();
    };
  }, [pdfHref]);

  /* ---------- Mede a área ---------- */
  useEffect(() => {
    const elemento = areaRef.current;
    if (!elemento) return;
    const observador = new ResizeObserver(([entrada]) => {
      if (!entrada) return;
      const { width, height } = entrada.contentRect;
      setArea({ largura: width, altura: height });
      setDpr(window.devicePixelRatio || 1);
    });
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  /**
   * Revista só quando as duas páginas lado a lado ficam quase do tamanho de
   * uma sozinha — em tela larga, onde a altura é que limita. No celular em pé
   * a página única ocupa a largura toda.
   */
  const duplo =
    area.largura >= 760 && area.largura / 2 >= (area.altura / aspecto) * 0.85;

  const larguraPagina = Math.max(
    0,
    Math.min(area.largura / (duplo ? 2 : 1), area.altura / aspecto),
  );
  const alturaPagina = larguraPagina * aspecto;
  const larguraConjunto = larguraPagina * (duplo ? 2 : 1);

  /**
   * O desenho base sai com pelo menos o dobro dos pixels da tela, e um pouco
   * mais na página única (celular), onde o zoom é mais usado.
   */
  const fator = Math.min(Math.max(dpr, 2) * (duplo ? 1 : 1.25), 4);
  const pxBase = larguraPagina > 0 ? pixelsDe(larguraPagina, fator) : 0;
  /** Com zoom, as páginas à vista ganham um desenho na resolução do zoom. */
  const nivelZoom = zoom.escala > 1.01 ? Math.ceil(zoom.escala) : 1;
  const pxZoom =
    nivelZoom > 1 ? pixelsDe(larguraPagina, Math.max(dpr, 1) * nivelZoom) : 0;

  const ultimaVista = Math.max(0, totalDeVistas(duplo, total) - 1);

  /* ---------- Troca de modo mantém a página que está à vista ---------- */
  const duploAnterior = useRef(duplo);
  useEffect(() => {
    if (duploAnterior.current === duplo) return;
    const [, direita] = paginasDaVista(indice, duploAnterior.current, total);
    const pagina = direita ?? 1;
    setIndice(duplo ? (pagina <= 1 ? 0 : Math.floor(pagina / 2)) : pagina - 1);
    setZoom(SEM_ZOOM);
    duploAnterior.current = duplo;
  }, [duplo, indice, total]);

  const [esqAtual, dirAtual] = paginasDaVista(indice, duplo, total);

  /* ---------- Desenha as páginas à vista e as vizinhas ---------- */
  const pedidos = useMemo(() => {
    const lista: { numero: number; px: number }[] = [];
    if (pxBase <= 0) return lista;
    // Primeiro o zoom das páginas à vista, se houver: é o que a pessoa olha.
    if (pxZoom > pxBase) {
      for (const n of [esqAtual, dirAtual]) if (n) lista.push({ numero: n, px: pxZoom });
    }
    const vistos: number[] = [];
    for (const i of [indice, indice + 1, indice - 1]) {
      for (const n of paginasDaVista(i, duplo, total)) {
        if (n && !vistos.includes(n)) {
          vistos.push(n);
          lista.push({ numero: n, px: pxBase });
        }
      }
    }
    return lista;
  }, [indice, duplo, total, pxBase, pxZoom, esqAtual, dirAtual]);

  useEffect(() => {
    if (!doc || pedidos.length === 0) return;
    let vivo = true;

    (async () => {
      for (const { numero, px } of pedidos) {
        const chave = `${numero}@${px}`;
        if (imagensRef.current[chave]) continue;
        try {
          const imagem = await renderizarPagina(doc, numero, px);
          if (!vivo) return;
          setImagens((anterior) => {
            const novo = { ...anterior, [chave]: imagem };
            const chaves = Object.keys(novo);
            for (const velha of chaves.slice(0, chaves.length - MAX_CACHE)) {
              delete novo[velha];
            }
            return novo;
          });
        } catch (err) {
          console.error("[CATALOGO_FOLHETO] página", numero, err);
        }
      }
    })();

    return () => {
      vivo = false;
    };
  }, [doc, pedidos]);

  /** O melhor desenho pronto da página: o do zoom, se já chegou. */
  const imagemDe = useCallback(
    (numero: number | null) => {
      if (!numero) return undefined;
      return (
        (pxZoom > pxBase ? imagens[`${numero}@${pxZoom}`] : undefined) ??
        imagens[`${numero}@${pxBase}`]
      );
    },
    [imagens, pxBase, pxZoom],
  );

  /* ---------- Zoom ---------- */

  /** Mantém a página ampliada cobrindo a área: sem fresta de fundo nas bordas. */
  const limitar = useCallback(
    (z: Zoom): Zoom => {
      const escala = Math.min(ZOOM_MAXIMO, Math.max(1, z.escala));
      const maxX = ((escala - 1) * larguraConjunto) / 2;
      const maxY = ((escala - 1) * alturaPagina) / 2;
      return {
        escala,
        x: Math.min(maxX, Math.max(-maxX, z.x)),
        y: Math.min(maxY, Math.max(-maxY, z.y)),
      };
    },
    [larguraConjunto, alturaPagina],
  );

  /** Centro da área na tela: é a origem do zoom. */
  const centro = useCallback(() => {
    const caixa = areaRef.current?.getBoundingClientRect();
    return caixa
      ? { x: caixa.left + caixa.width / 2, y: caixa.top + caixa.height / 2 }
      : { x: 0, y: 0 };
  }, []);

  /** Amplia mantendo o ponto tocado sob o dedo; amplada, volta ao normal. */
  const alternarZoom = useCallback(
    (px: number, py: number) => {
      if (zoom.escala > 1.01) {
        setZoom(SEM_ZOOM);
        return;
      }
      const c = centro();
      const s = ZOOM_DO_TOQUE;
      setZoom(limitar({ escala: s, x: (1 - s) * (px - c.x), y: (1 - s) * (py - c.y) }));
    },
    [zoom.escala, centro, limitar],
  );

  /* ---------- Navegação ---------- */
  const ir = useCallback(
    (sentido: 1 | -1) => {
      if (virando) return;
      const alvo = indice + sentido;
      if (alvo < 0 || alvo > ultimaVista) return;
      setZoom(SEM_ZOOM);
      if (semMovimento) {
        setIndice(alvo);
        return;
      }
      setVirando(sentido);
    },
    [indice, ultimaVista, virando, semMovimento],
  );

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "ArrowRight") ir(1);
      else if (e.key === "ArrowLeft") ir(-1);
      else if (e.key === "Escape") {
        if (zoom.escala > 1.01) setZoom(SEM_ZOOM);
        else aoFechar();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [ir, aoFechar, zoom.escala]);

  /* ---------- Trava o scroll do fundo ---------- */
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  /* ---------- Gestos: arrastar folheia; pinça, toque duplo e arraste ampliado ---------- */
  const ponteiros = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<
    | { tipo: "deslizar" | "mover"; x0: number; y0: number; zoom0: Zoom; moveu: boolean }
    | { tipo: "pinca"; d0: number; m0: { x: number; y: number }; zoom0: Zoom }
    | null
  >(null);
  const ultimoToque = useRef<{ t: number; x: number; y: number } | null>(null);
  const toqueSimples = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (toqueSimples.current) clearTimeout(toqueSimples.current);
    },
    [],
  );

  function distanciaEMeio() {
    const [a, b] = [...ponteiros.current.values()];
    if (!a || !b) return null;
    return {
      d: Math.hypot(a.x - b.x, a.y - b.y),
      m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }

  function aoPressionar(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    ponteiros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ponteiros.current.size === 2) {
      const dm = distanciaEMeio();
      if (dm && dm.d > 0) {
        gesto.current = { tipo: "pinca", d0: dm.d, m0: dm.m, zoom0: zoom };
        setEmGesto(true);
      }
      return;
    }
    if (ponteiros.current.size === 1) {
      gesto.current = {
        tipo: zoom.escala > 1.01 ? "mover" : "deslizar",
        x0: e.clientX,
        y0: e.clientY,
        zoom0: zoom,
        moveu: false,
      };
      if (zoom.escala > 1.01) setEmGesto(true);
    }
  }

  function aoMover(e: React.PointerEvent<HTMLDivElement>) {
    if (!ponteiros.current.has(e.pointerId)) return;
    ponteiros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesto.current;
    if (!g) return;

    if (g.tipo === "pinca") {
      const dm = distanciaEMeio();
      if (!dm) return;
      const escala = Math.min(ZOOM_MAXIMO, Math.max(1, (g.zoom0.escala * dm.d) / g.d0));
      // O ponto sob o meio dos dedos fica sob o meio dos dedos.
      const c = centro();
      const qx = (g.m0.x - c.x - g.zoom0.x) / g.zoom0.escala;
      const qy = (g.m0.y - c.y - g.zoom0.y) / g.zoom0.escala;
      setZoom(limitar({ escala, x: dm.m.x - c.x - escala * qx, y: dm.m.y - c.y - escala * qy }));
      return;
    }

    const dx = e.clientX - g.x0;
    const dy = e.clientY - g.y0;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) g.moveu = true;
    if (g.tipo === "mover") {
      setZoom(limitar({ ...g.zoom0, x: g.zoom0.x + dx, y: g.zoom0.y + dy }));
    }
  }

  function aoSoltar(e: React.PointerEvent<HTMLDivElement>) {
    ponteiros.current.delete(e.pointerId);
    const g = gesto.current;
    if (!g) return;

    if (g.tipo === "pinca") {
      // Ao tirar um dedo, a pinça acaba; abaixo de 1,05 volta ao normal.
      if (ponteiros.current.size < 2) {
        gesto.current = null;
        setEmGesto(false);
        setZoom((z) => (z.escala < 1.05 ? SEM_ZOOM : z));
      }
      return;
    }
    if (ponteiros.current.size > 0) return;
    gesto.current = null;
    setEmGesto(false);

    const dx = e.clientX - g.x0;
    if (g.tipo === "deslizar" && g.moveu) {
      if (dx < -60) ir(1);
      else if (dx > 60) ir(-1);
      return;
    }
    if (g.moveu) return;

    // Toque parado: duplo amplia (ou volta); simples, sem zoom, folheia pela
    // metade tocada — mas só depois de ver que não vem o segundo toque.
    const agora = Date.now();
    const anterior = ultimoToque.current;
    if (
      anterior &&
      agora - anterior.t < TOQUE_DUPLO_MS &&
      Math.hypot(e.clientX - anterior.x, e.clientY - anterior.y) < TOQUE_DUPLO_PX
    ) {
      ultimoToque.current = null;
      if (toqueSimples.current) clearTimeout(toqueSimples.current);
      toqueSimples.current = null;
      alternarZoom(e.clientX, e.clientY);
      return;
    }
    ultimoToque.current = { t: agora, x: e.clientX, y: e.clientY };
    if (g.tipo !== "deslizar") return;
    const caixa = e.currentTarget.getBoundingClientRect();
    const sentido: 1 | -1 = e.clientX > caixa.left + caixa.width / 2 ? 1 : -1;
    if (toqueSimples.current) clearTimeout(toqueSimples.current);
    toqueSimples.current = setTimeout(() => {
      toqueSimples.current = null;
      ir(sentido);
    }, TOQUE_DUPLO_MS);
  }

  function aoCancelar(e: React.PointerEvent<HTMLDivElement>) {
    ponteiros.current.delete(e.pointerId);
    if (ponteiros.current.size === 0) {
      gesto.current = null;
      setEmGesto(false);
    }
  }

  const [esqProxima, dirProxima] = paginasDaVista(indice + 1, duplo, total);
  const [esqAnterior, dirAnterior] = paginasDaVista(indice - 1, duplo, total);

  // Embaixo da folha que gira fica o destino; o lado que a folha cobre
  // continua mostrando a página de onde ela saiu.
  const estatico =
    virando === 1
      ? { esq: duplo ? esqAtual : null, dir: dirProxima }
      : virando === -1
        ? { esq: esqAnterior, dir: duplo ? dirAtual : dirAnterior }
        : { esq: esqAtual, dir: dirAtual };

  // A folha tem frente e verso, como papel: de um lado a página que sai, do
  // outro a que entra.
  const folha =
    virando === 1
      ? { frente: dirAtual, verso: duplo ? esqProxima : dirProxima }
      : virando === -1
        ? { frente: duplo ? esqAtual : dirAtual, verso: dirAnterior }
        : null;

  const paginaVisivel = dirAtual ?? esqAtual ?? 1;
  const carregando = !doc && !erro;
  const ampliado = zoom.escala > 1.01;

  const botaoRedondo =
    "flex size-11 items-center justify-center rounded-full border border-pili-iron bg-pili-graphite/80 text-pili-mist backdrop-blur transition-colors hover:border-pili-safety hover:text-pili-white disabled:opacity-30 disabled:hover:border-pili-iron";

  return (
    <div
      // Acima do aviso de cookies, que também é z-50 e esconderia a navegação.
      className="fixed inset-0 z-[60] bg-pili-black/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t("catalogo.title")}
    >
      {/* -------- Páginas: a tela toda, menos as margens dos controles -------- */}
      <div
        ref={areaRef}
        className={`absolute inset-0 touch-none select-none overflow-hidden px-2 pb-24 pt-16 sm:px-20 sm:py-4 ${
          ampliado ? "cursor-grab active:cursor-grabbing" : ""
        }`}
        style={{ perspective: "2600px" }}
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoCancelar}
      >
        {carregando && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <Loader2 className="size-7 animate-spin text-pili-safety" />
            <p className="font-mono text-xs uppercase tracking-widest text-pili-cement">
              {t("catalogo.carregando")}
            </p>
            {progresso > 0 && (
              <div className="h-0.5 w-40 bg-pili-steel">
                <div
                  className="h-full bg-pili-safety transition-[width]"
                  style={{ width: `${Math.round(progresso * 100)}%` }}
                />
              </div>
            )}
          </div>
        )}

        {erro && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="max-w-sm text-pili-mist">{t("catalogo.erroFolheto")}</p>
            <button
              type="button"
              onClick={aoFechar}
              className="bg-pili-safety px-6 py-3 text-sm font-semibold uppercase tracking-wider text-pili-white transition-colors hover:bg-pili-safety-deep"
            >
              {t("catalogo.fechar")}
            </button>
          </div>
        )}

        {doc && larguraPagina > 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className="relative"
              style={{
                width: larguraConjunto,
                height: alturaPagina,
                transformStyle: "preserve-3d",
                transform: ampliado
                  ? `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.escala})`
                  : undefined,
                // Durante a pinça o zoom segue o dedo; no toque duplo, desliza.
                transition: emGesto ? undefined : "transform 0.2s ease-out",
              }}
            >
              {/* Páginas paradas */}
              <div className="absolute inset-0 flex">
                {/* No celular não existe lado esquerdo: ele roubaria metade da largura. */}
                {duplo && (
                  <Pagina
                    src={imagemDe(estatico.esq)}
                    largura={larguraPagina}
                    altura={alturaPagina}
                    // Com a capa sozinha à direita, o lado esquerdo fica vazio.
                    visivel={estatico.esq !== null}
                  />
                )}
                <Pagina
                  src={imagemDe(estatico.dir)}
                  largura={larguraPagina}
                  altura={alturaPagina}
                  visivel={estatico.dir !== null}
                />
              </div>

              {/* Vinco da lombada */}
              {duplo && (
                <div
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-10 -translate-x-1/2 bg-gradient-to-r from-transparent via-pili-black/25 to-transparent"
                  aria-hidden
                />
              )}

              {/* Folha girando */}
              {folha && (
                <motion.div
                  className="absolute top-0"
                  style={{
                    left: duplo && virando === 1 ? larguraPagina : 0,
                    width: larguraPagina,
                    height: alturaPagina,
                    transformStyle: "preserve-3d",
                    transformOrigin:
                      virando === 1 ? "left center" : "right center",
                    zIndex: 10,
                  }}
                  initial={{ rotateY: 0 }}
                  animate={{ rotateY: virando === 1 ? -180 : 180 }}
                  transition={{ duration: VIRADA_S, ease: [...CURVA_VIRADA] }}
                  onAnimationComplete={() => {
                    setIndice((i) => i + (virando ?? 0));
                    setVirando(null);
                  }}
                >
                  <Face src={imagemDe(folha.frente)} />
                  <Face src={imagemDe(folha.verso)} verso />
                </motion.div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* -------- Controles flutuantes -------- */}
      <span className="pointer-events-none absolute left-4 top-5 font-mono text-xs uppercase tracking-widest text-pili-cement sm:hidden">
        {t("catalogo.title")}
      </span>

      <button
        type="button"
        onClick={aoFechar}
        className={`absolute right-3 top-3 z-20 ${botaoRedondo}`}
        aria-label={t("catalogo.fechar")}
      >
        <X className="size-5" />
      </button>

      {/* Tela larga: setas nas laterais, fora das páginas. */}
      <button
        type="button"
        onClick={() => ir(-1)}
        disabled={indice === 0 || !doc}
        className={`absolute left-4 top-1/2 z-20 hidden -translate-y-1/2 sm:flex ${botaoRedondo}`}
        aria-label={t("catalogo.anterior")}
      >
        <ChevronLeft className="size-5" />
      </button>
      <div className="absolute right-4 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-center gap-3 sm:flex">
        <button
          type="button"
          onClick={() => ir(1)}
          disabled={indice >= ultimaVista || !doc}
          className={botaoRedondo}
          aria-label={t("catalogo.proxima")}
        >
          <ChevronRight className="size-5" />
        </button>
        <span className="font-mono text-xs tabular-nums text-pili-cement">
          {total > 0 ? `${paginaVisivel}/${total}` : "—"}
        </span>
      </div>

      {/* Celular: setas e número embaixo, longe do polegar que folheia. */}
      <div className="absolute inset-x-0 bottom-5 z-20 flex items-center justify-center gap-4 sm:hidden">
        <button
          type="button"
          onClick={() => ir(-1)}
          disabled={indice === 0 || !doc}
          className={botaoRedondo}
          aria-label={t("catalogo.anterior")}
        >
          <ChevronLeft className="size-5" />
        </button>
        <span className="min-w-16 text-center font-mono text-xs tabular-nums text-pili-cement">
          {total > 0 ? `${paginaVisivel} / ${total}` : "—"}
        </span>
        <button
          type="button"
          onClick={() => ir(1)}
          disabled={indice >= ultimaVista || !doc}
          className={botaoRedondo}
          aria-label={t("catalogo.proxima")}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
    </div>
  );
}

/** Uma página parada, com o lugar reservado enquanto o desenho não chega. */
function Pagina({
  src,
  largura,
  altura,
  visivel,
}: {
  src: string | undefined;
  largura: number;
  altura: number;
  visivel: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden ${visivel ? "bg-pili-white shadow-2xl" : ""}`}
      style={{ width: largura, height: altura }}
    >
      {visivel && src && (
        // Desenho do pdf.js em data URI: o next/image não tem o que otimizar.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} className="size-full object-contain" />
      )}
      {visivel && !src && (
        <div className="flex size-full items-center justify-center">
          <Loader2 className="size-6 animate-spin text-pili-mist" />
        </div>
      )}
    </div>
  );
}

/** Frente ou verso da folha que gira. */
function Face({ src, verso = false }: { src?: string; verso?: boolean }) {
  return (
    <div
      className="absolute inset-0 overflow-hidden bg-pili-white shadow-2xl"
      style={{
        backfaceVisibility: "hidden",
        transform: verso ? "rotateY(180deg)" : undefined,
      }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" draggable={false} className="size-full object-contain" />
      )}
    </div>
  );
}
