"use client";

import { useEffect, useState, type BaseSyntheticEvent } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import {
  catalogFormSchema,
  type CatalogFormInput,
} from "@/lib/validators/lead";
import { Label } from "@/components/ui/label";
import { BookOpen, FileText, Loader2, MessageCircle } from "lucide-react";
import { CatalogoFolheto } from "@/components/marketing/catalogo-folheto";
import { registrarEvento } from "@/lib/eventos";
import { CAMPO_ARMADILHA } from "@/lib/armadilha";
import { mascaraTelefoneBR } from "@/lib/telefone";
import { mascaraDocumento } from "@/lib/documento";
import { buscarEmpresaPeloCnpj } from "@/lib/empresa-pelo-cnpj";
import {
  CampoArmadilha,
  lerArmadilha,
} from "@/components/shared/campo-armadilha";

/** Mesmo desenho dos campos do formulário de contato (`lead-form.tsx`). */
const CAMPO =
  "h-10 w-full border border-pili-mist bg-pili-white px-3 py-2 text-sm text-pili-black transition-colors focus:border-pili-safety focus:outline-none focus:ring-1 focus:ring-pili-safety";
const ROTULO = "mb-1.5 text-pili-graphite";
const AJUDA = "mt-1 text-xs text-pili-concrete";
const ERRO = "mt-1 text-xs text-pili-danger";

const PAISES = ["BR", "PY", "AR", "UY", "BO", "CO", "PE", "US"] as const;

/** O pedido em andamento sobrevive à ida ao app do WhatsApp e ao recarregar. */
const CHAVE_PEDIDO = "pili-catalogo-pedido";
/** De quanto em quanto tempo a página pergunta se a pessoa já confirmou. */
const INTERVALO_MS = 4_000;

interface Pedido {
  token: string;
  /** O WhatsApp para onde a confirmação foi, como a pessoa digitou. */
  telefone: string;
  expira: number;
}

/** O que impede a liberação depois do envio; a chave do texto na tradução. */
type Problema = "expirado" | "recusado" | "naoEntregue";

/**
 * Catálogo liberado só depois da confirmação pelo WhatsApp.
 *
 * Os leads do catálogo chegavam sem telefone, sem documento e com qualquer
 * e-mail, e o comercial não conseguia esquentar nenhum. Agora são três passos:
 * os dados (conferidos no servidor — e-mail com domínio real, CNPJ na Receita),
 * a confirmação no WhatsApp — a PILI manda uma mensagem ao número informado e
 * a pessoa toca em Confirmar no celular — e o catálogo, que abre aqui na
 * página. Só o dono do número confirma; o lead só é gravado nesse momento, e a
 * conversa fica aberta no WhatsApp do Comercial. Ver `lib/catalogo-liberacao.ts`.
 */
export default function CatalogoPage() {
  const t = useTranslations();
  // O catalogo sai no idioma da pagina: o PDF tem versao pt-BR e es.
  const locale = useLocale();
  const emPortugues = locale === "pt-BR";

  const [etapa, setEtapa] = useState<"dados" | "whatsapp" | "liberado">("dados");
  const [status, setStatus] = useState<
    "idle" | "loading" | "error" | "indisponivel"
  >("idle");
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [problema, setProblema] = useState<Problema | null>(null);
  const [reenviada, setReenviada] = useState(false);
  /** Razão social achada pelo CNPJ, mostrada embaixo do campo. */
  const [empresaEncontrada, setEmpresaEncontrada] = useState<string | null>(
    null,
  );
  /** Para voltar ao formulário preenchido ao corrigir os dados. */
  const [ultimosDados, setUltimosDados] = useState<CatalogFormInput | null>(
    null,
  );

  /**
   * O catálogo só é visto na tela: o folheto busca e desenha o PDF quando o
   * visitante decide folhear, e não há botão de download.
   */
  const [folhetoAberto, setFolhetoAberto] = useState(false);
  const pdfHref = `/api/catalogo/pdf?locale=${locale}`;

  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    clearErrors,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<CatalogFormInput>({
    resolver: zodResolver(catalogFormSchema),
    // O CPF/CNPJ só existe com o Brasil selecionado: escondido, sai do envio.
    shouldUnregister: true,
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      company: "",
      // No site em espanhol o visitante é de outro país: ele escolhe.
      country: emPortugues ? "BR" : "",
    },
  });
  const pais = useWatch({ control, name: "country" });
  const noBrasil = pais === "BR";
  const telefone = register("phone");
  const documento = register("cnpj", {
    setValueAs: (v: string) => v || undefined,
  });

  // Quem já liberou neste navegador (cookie de 30 dias) vai direto ao
  // catálogo; quem estava no meio da confirmação volta a esperar por ela.
  useEffect(() => {
    let ativo = true;
    fetch("/api/catalogo/liberacao")
      .then((r) => r.json() as Promise<{ liberado?: boolean }>)
      .then((d) => {
        if (!ativo) return;
        if (d.liberado) {
          setEtapa("liberado");
          return;
        }
        const salvo = sessionStorage.getItem(CHAVE_PEDIDO);
        const p = salvo ? (JSON.parse(salvo) as Pedido) : null;
        if (p && p.expira > Date.now()) {
          setPedido(p);
          setEtapa("whatsapp");
        }
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, []);

  // Enquanto espera, pergunta se a pessoa já tocou em Confirmar — e na hora
  // em que ela volta do WhatsApp para a página.
  useEffect(() => {
    if (etapa !== "whatsapp" || !pedido || problema) return;
    let ativo = true;
    let perguntando = false;

    async function conferir() {
      if (!ativo || perguntando || !pedido) return;
      if (Date.now() > pedido.expira) {
        setProblema("expirado");
        return;
      }
      perguntando = true;
      try {
        const res = await fetch("/api/catalogo/liberacao/confirmar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: pedido.token }),
        });
        if (!ativo) return;
        if (res.status === 410) {
          setProblema("expirado");
          return;
        }
        if (!res.ok) return;
        const d = (await res.json()) as {
          confirmado?: boolean;
          situacao?: "recusado" | "nao_entregue";
        };
        if (!ativo) return;
        if (d.situacao === "recusado") setProblema("recusado");
        if (d.situacao === "nao_entregue") setProblema("naoEntregue");
        if (d.confirmado) {
          sessionStorage.removeItem(CHAVE_PEDIDO);
          registrarEvento("generate_lead", { formulario: "CATALOGO" });
          setEtapa("liberado");
        }
      } catch {
        // Rede instável: a próxima volta pergunta de novo.
      } finally {
        perguntando = false;
      }
    }

    const intervalo = window.setInterval(conferir, INTERVALO_MS);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void conferir();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("focus", aoVoltar);
    return () => {
      ativo = false;
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("focus", aoVoltar);
    };
  }, [etapa, pedido, problema]);

  /**
   * Com um CNPJ válido, busca a razão social e preenche a empresa. Só troca o
   * campo se ele estiver vazio ou com o que o próprio preenchimento colocou.
   */
  async function buscarEmpresa(valor: string) {
    const anterior = empresaEncontrada;
    setEmpresaEncontrada(null);
    const r = await buscarEmpresaPeloCnpj(valor);
    if (r.status === "inexistente") {
      setError("cnpj", { message: t("forms.cnpjNaoEncontrado") });
    } else if (r.status === "encerrada") {
      setError("cnpj", { message: t("forms.cnpjEncerrado") });
    } else if (r.status === "ok") {
      clearErrors("cnpj");
      setEmpresaEncontrada(r.razaoSocial);
      const atual = getValues("company")?.trim();
      if (!atual || atual === anterior) {
        setValue("company", r.razaoSocial, { shouldValidate: true });
      }
    }
  }

  function onSubmit(values: CatalogFormInput, evento?: BaseSyntheticEvent) {
    setUltimosDados(values);
    return enviarPedido(values, lerArmadilha(evento));
  }

  /** Manda de novo a mensagem de confirmação, com os mesmos dados. */
  async function reenviar() {
    if (!ultimosDados) return;
    if (await enviarPedido(ultimosDados, "")) setReenviada(true);
  }

  /**
   * Pede ao servidor a mensagem de confirmação no WhatsApp. `true` quando ela
   * saiu e a página passou a esperar o Confirmar.
   */
  async function enviarPedido(
    values: CatalogFormInput,
    armadilha: string,
  ): Promise<boolean> {
    setStatus("loading");
    try {
      const res = await fetch("/api/catalogo/liberacao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          pageUrl: window.location.href,
          [CAMPO_ARMADILHA]: armadilha,
        }),
      });
      // Recusa do servidor (e-mail sem domínio, CNPJ baixado): a mensagem vai
      // para o campo, e não um "erro ao enviar" que não diz o que corrigir.
      if (res.status === 400) {
        const corpo = (await res.json().catch(() => null)) as {
          issues?: { path?: (string | number)[]; message?: string }[];
        } | null;
        const porCampo = (corpo?.issues ?? []).filter(
          (i) => typeof i.path?.[0] === "string" && i.message,
        );
        if (porCampo.length > 0) {
          // A recusa é de um campo: o formulário volta para a pessoa corrigir.
          setEtapa("dados");
          for (const i of porCampo) {
            setError(i.path![0] as keyof CatalogFormInput, {
              message: i.message,
            });
          }
          setStatus("idle");
          return false;
        }
      }
      if (res.status === 503) {
        setStatus("indisponivel");
        return false;
      }
      if (!res.ok) throw new Error("Failed");
      const p = (await res.json()) as Partial<Pedido>;
      if (!p.token || !p.telefone || !p.expira) throw new Error("Failed");
      const novo = p as Pedido;
      sessionStorage.setItem(CHAVE_PEDIDO, JSON.stringify(novo));
      registrarEvento("catalogo_confirmacao", { idioma: locale });
      setPedido(novo);
      setProblema(null);
      setStatus("idle");
      setEtapa("whatsapp");
      return true;
    } catch {
      setStatus("error");
      return false;
    }
  }

  /** Volta ao formulário com o que já foi digitado. */
  function corrigirDados() {
    sessionStorage.removeItem(CHAVE_PEDIDO);
    setPedido(null);
    setProblema(null);
    setReenviada(false);
    setStatus("idle");
    setEtapa("dados");
    if (ultimosDados) reset(ultimosDados);
  }

  return (
    <main className="pt-[var(--header-height)]">
      {/* Hero */}
      <section className="bg-pili-black py-20 px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">
          <h1 className="font-display text-[length:var(--text-display-2)] font-black uppercase text-pili-white">
            {t("catalogo.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-pili-cement">
            {t("catalogo.intro")}
          </p>
        </div>
      </section>

      <section className="py-16 px-6 lg:px-8">
        <div className="mx-auto max-w-2xl">
          {etapa === "liberado" && (
            /* Catálogo liberado */
            <div className="border border-pili-success/30 bg-pili-success/5 p-10 text-center">
              <BookOpen className="mx-auto h-12 w-12 text-pili-success" />
              <h2 className="mt-6 font-display text-xl font-bold uppercase text-pili-black">
                {t("catalogo.released")}
              </h2>
              <p className="mt-3 text-sm text-pili-concrete">
                {t("catalogo.releasedTextRevista")}
              </p>
              <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => {
                    registrarEvento("catalogo_folhear", { idioma: locale });
                    setFolhetoAberto(true);
                  }}
                  className="inline-flex items-center gap-2 bg-pili-safety px-8 py-4 text-sm font-semibold uppercase tracking-wider text-pili-white transition-colors hover:bg-pili-safety-deep"
                >
                  <BookOpen className="h-4 w-4" />
                  {t("catalogo.abrir")}
                </button>
                <Link
                  href="/produtos"
                  className="inline-flex items-center gap-2 border border-pili-mist px-8 py-4 text-sm font-semibold uppercase tracking-wider text-pili-black transition-colors hover:border-pili-black"
                >
                  {t("catalogo.seeProducts")}
                </Link>
              </div>
            </div>
          )}

          {etapa === "whatsapp" && pedido && (
            /* Confirmação pelo WhatsApp */
            <div className="border border-pili-mist p-8 lg:p-10">
              <div className="flex items-center gap-4">
                <MessageCircle className="h-10 w-10 shrink-0 text-pili-safety" />
                <div>
                  <h2 className="font-display text-xl font-bold uppercase text-pili-black">
                    {t("catalogo.confirmarTitulo")}
                  </h2>
                  <p className="mt-1 text-sm text-pili-concrete">
                    {t("catalogo.confirmarTexto", { telefone: pedido.telefone })}
                  </p>
                </div>
              </div>

              {problema ? (
                <p className="mt-8 text-sm text-pili-danger">
                  {t(`catalogo.${problema}`)}
                </p>
              ) : (
                <p className="mt-8 flex items-center justify-center gap-2 text-sm text-pili-concrete">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t("catalogo.aguardando")}
                </p>
              )}

              {status === "indisponivel" && (
                <p className="mt-4 text-sm text-pili-danger">
                  {t("catalogo.indisponivel")}
                </p>
              )}
              {status === "error" && (
                <p className="mt-4 text-sm text-pili-danger">
                  {t("catalogo.sendError")}
                </p>
              )}

              <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                {/* Recusado pelo dono do número: reenviar para ele não adianta. */}
                {ultimosDados && problema !== "recusado" && (
                  <button
                    type="button"
                    onClick={reenviar}
                    disabled={status === "loading"}
                    className="text-pili-concrete underline underline-offset-2 hover:text-pili-black disabled:opacity-50"
                  >
                    {status === "loading"
                      ? t("forms.sending")
                      : reenviada
                        ? t("catalogo.reenviada")
                        : t("catalogo.reenviar")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={corrigirDados}
                  className="text-pili-concrete underline underline-offset-2 hover:text-pili-black"
                >
                  {t("catalogo.corrigir")}
                </button>
              </div>
            </div>
          )}

          {etapa === "dados" && (
            /* Lead gate form */
            <div className="border border-pili-mist p-8 lg:p-10">
              <div className="flex items-center gap-4">
                <FileText className="h-10 w-10 shrink-0 text-pili-safety" />
                <div>
                  <h2 className="font-display text-xl font-bold uppercase text-pili-black">
                    {t("catalogo.download")}
                  </h2>
                  <p className="mt-1 text-sm text-pili-concrete">
                    {t("catalogo.formIntro")}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleSubmit(onSubmit)}
                className="relative mt-8 flex flex-col gap-4"
              >
                <CampoArmadilha />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="cat-name" className={ROTULO}>{t("forms.name")} *</Label>
                    <input id="cat-name" {...register("name")} className={CAMPO} />
                    {errors.name && <p className={ERRO}>{errors.name.message}</p>}
                  </div>

                  <div>
                    <Label htmlFor="cat-email" className={ROTULO}>{t("forms.email")} *</Label>
                    <input id="cat-email" type="email" {...register("email")} className={CAMPO} />
                    {errors.email && <p className={ERRO}>{errors.email.message}</p>}
                  </div>

                  <div>
                    <Label htmlFor="cat-country" className={ROTULO}>{t("catalogo.country")} *</Label>
                    <select id="cat-country" {...register("country")} className={CAMPO}>
                      {!emPortugues && <option value="">{t("forms.select")}</option>}
                      {PAISES.map((p) => (
                        <option key={p} value={p}>
                          {t(`catalogo.countries.${p}`)}
                        </option>
                      ))}
                      <option value="ZZ">{t("catalogo.countries.OUTRO")}</option>
                    </select>
                    {errors.country && <p className={ERRO}>{errors.country.message}</p>}
                  </div>

                  <div>
                    <Label htmlFor="cat-phone" className={ROTULO}>{t("catalogo.whatsapp")} *</Label>
                    <input
                      id="cat-phone"
                      type="tel"
                      autoComplete="tel"
                      {...telefone}
                      // A máscara brasileira só com o Brasil selecionado: o
                      // número de outro país tem outro formato.
                      onChange={(e) => {
                        if (noBrasil) e.target.value = mascaraTelefoneBR(e.target.value);
                        void telefone.onChange(e);
                      }}
                      placeholder={noBrasil ? "(54) 99999-9999" : "+595 981 123456"}
                      className={CAMPO}
                    />
                    {errors.phone ? (
                      <p className={ERRO}>{errors.phone.message}</p>
                    ) : (
                      <p className={AJUDA}>{t("catalogo.whatsappAjuda")}</p>
                    )}
                  </div>

                  {/* CPF e CNPJ só existem no Brasil. */}
                  {noBrasil && (
                    <div>
                      <Label htmlFor="cat-cnpj" className={ROTULO}>{t("forms.documento")} *</Label>
                      <input
                        id="cat-cnpj"
                        inputMode="numeric"
                        {...documento}
                        onChange={(e) => {
                          e.target.value = mascaraDocumento(e.target.value);
                          void documento.onChange(e);
                        }}
                        onBlur={(e) => {
                          void documento.onBlur(e);
                          void buscarEmpresa(e.target.value);
                        }}
                        className={CAMPO}
                      />
                      {errors.cnpj ? (
                        <p className={ERRO}>{errors.cnpj.message}</p>
                      ) : empresaEncontrada ? (
                        <p className="mt-1 text-xs text-pili-success">
                          {t("forms.empresaEncontrada", { nome: empresaEncontrada })}
                        </p>
                      ) : (
                        <p className={AJUDA}>{t("catalogo.documentoAjuda")}</p>
                      )}
                    </div>
                  )}

                  <div>
                    <Label htmlFor="cat-company" className={ROTULO}>{t("forms.company")} *</Label>
                    <input id="cat-company" {...register("company")} className={CAMPO} />
                    {errors.company && <p className={ERRO}>{errors.company.message}</p>}
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    id="cat-consent"
                    {...register("consent")}
                    className="mt-1 h-4 w-4 accent-pili-safety"
                  />
                  {/*
                   * <label> comum, e não o <Label> do shadcn: ele é flex, e cada
                   * trecho de texto em volta do link virava uma coluna.
                   */}
                  <label
                    htmlFor="cat-consent"
                    className="text-sm leading-relaxed text-pili-concrete"
                  >
                    {t("catalogo.consentPrefix")}{" "}
                    <Link
                      href="/politica-privacidade"
                      className="underline underline-offset-2 hover:text-pili-black"
                    >
                      {t("catalogo.consentMiddle")}
                    </Link>{" "}
                    {t("catalogo.consentSuffix")}
                  </label>
                </div>
                {errors.consent && (
                  <p className="text-xs text-pili-danger">
                    {errors.consent.message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={status === "loading"}
                  className="self-start bg-pili-safety px-8 py-3 text-sm font-semibold uppercase tracking-wider text-pili-white transition-colors hover:bg-pili-safety-deep disabled:opacity-50"
                >
                  {status === "loading" ? t("forms.sending") : t("catalogo.unlock")}
                </button>

                {status === "error" && (
                  <p className="text-sm text-pili-danger">
                    {t("catalogo.sendError")}
                  </p>
                )}
                {status === "indisponivel" && (
                  <p className="text-sm text-pili-danger">
                    {t("catalogo.indisponivel")}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>
      </section>

      {folhetoAberto && (
        <CatalogoFolheto
          pdfHref={pdfHref}
          aoFechar={() => setFolhetoAberto(false)}
        />
      )}
    </main>
  );
}
