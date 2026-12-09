/**
 * Alinha o cadastro dos tombadores e do coletor móvel ao catálogo oficial
 * (CATALOGO-PILI.pdf, dezembro de 2026), aprovado pelo comercial.
 *
 * Uso:
 *   railway run node scripts/produtos-pelo-catalogo-pdf.mjs            (simulação)
 *   railway run node scripts/produtos-pelo-catalogo-pdf.mjs --gravar   (grava)
 *
 * O que muda:
 *   - a ficha técnica dos tombadores (capacidade, motor, reservatório, peso,
 *     ângulo e os campos que o PDF traz: cilindros, travamento, voltagem,
 *     óleo e descarga). Comprimento, largura e ciclo ficam como estão;
 *   - descrições e diferenciais que citavam números diferentes do PDF
 *     (motor de 100 a 300 CV, 55/70/75 t, ciclos de 75 a 90 s);
 *   - a ficha do coletor móvel ganha giro, sonda, vácuo e dimensões.
 *
 * Cada texto só é trocado se ainda estiver exatamente como foi lido na
 * aprovação; se alguém editou pelo painel no meio tempo, o item é pulado e
 * aparece no relatório. Antes de gravar, o estado atual vai para
 * `scripts/backup-produtos-<data>.json`.
 */
import { PrismaClient } from "@prisma/client";
import { writeFile } from "node:fs/promises";
import path from "node:path";

const db = new PrismaClient();
const SCRIPT_DIR = path.resolve(import.meta.dirname);
const GRAVAR = process.argv.includes("--gravar");

const COMUNS = {
  angulo: ["Ângulo de inclinação", "35° ou 40°"],
  oleo: ["Óleo hidráulico", "HLP 68"],
  cilindros: ["Cilindros", "Interno ou externo"],
  voltagem: ["Voltagem", "220 V ou 380 V"],
  descarga: ["Descarga", "Caminhões, toco e truck"],
};
const TRAVA_RODAS = "Trava rodas";
const TRAVA_RODAS_CHASSI = "Trava rodas e trava chassi";

/** Ficha nova de cada tombador, na ordem em que aparece no site. */
function fichaTombador({ capacidade, comprimento, largura, motor, reservatorio, travamento, peso, ciclo }) {
  return [
    ["Capacidade", capacidade],
    ["Comprimento", comprimento],
    ["Largura", largura],
    COMUNS.angulo,
    ["Motor principal", motor],
    ["Reservatório de óleo", reservatorio],
    COMUNS.oleo,
    COMUNS.cilindros,
    ["Travamento", travamento],
    COMUNS.voltagem,
    COMUNS.descarga,
    ...(peso ? [["Peso", peso]] : []),
    ["Ciclo", ciclo],
  ];
}

const FICHAS = {
  "tombador-caminhao-10m-fixo": fichaTombador({ capacidade: "40 t", comprimento: "10.000 mm", largura: "3.000 mm", motor: "20 cv", reservatorio: "350 l", travamento: TRAVA_RODAS, ciclo: "~180 s" }),
  "tombador-caminhao-11m-fixo": fichaTombador({ capacidade: "40 t", comprimento: "11.000 mm", largura: "3.000 mm", motor: "20 cv", reservatorio: "350 l", travamento: TRAVA_RODAS, peso: "4.000 kg", ciclo: "~360 s" }),
  "tombador-caminhao-12m-fixo": fichaTombador({ capacidade: "40 t", comprimento: "12.000 mm", largura: "3.200 mm", motor: "20 cv", reservatorio: "350 l", travamento: TRAVA_RODAS, peso: "4.800 kg", ciclo: "~360 s" }),
  "tombador-caminhao-18m-fixo": fichaTombador({ capacidade: "80 t", comprimento: "18.000 mm", largura: "3.400 mm", motor: "50 cv", reservatorio: "750 l", travamento: TRAVA_RODAS, peso: "9,5 t", ciclo: "~360 s" }),
  "tombador-caminhao-21m-fixo": fichaTombador({ capacidade: "80 t", comprimento: "21.000 mm", largura: "3.400 mm", motor: "50 cv", reservatorio: "750 l", travamento: TRAVA_RODAS, peso: "13,6 t", ciclo: "~360 s" }),
  "tombador-21m-movel": fichaTombador({ capacidade: "80 t", comprimento: "21.000 mm", largura: "3.400 mm", motor: "50 cv", reservatorio: "750 l", travamento: TRAVA_RODAS, ciclo: "~360 s" }),
  "tombador-caminhao-26m-fixo": fichaTombador({ capacidade: "90 t", comprimento: "26.000 mm", largura: "3.400 mm", motor: "80 cv", reservatorio: "1.500 l", travamento: TRAVA_RODAS_CHASSI, peso: "19 t", ciclo: "~360 s" }),
  "tombador-caminhao-30m-fixo": fichaTombador({ capacidade: "100 t", comprimento: "30.000 mm", largura: "3.400 mm", motor: "100 cv", reservatorio: "1.500 l", travamento: TRAVA_RODAS_CHASSI, peso: "26 t", ciclo: "~360 s" }),
  "coletor-de-amostra-de-graos-movel": [
    ["Metragem", "à partir 10m"],
    ["Giro", "180° ou 270°"],
    ["Sonda", 'Ø 3" ou 4"'],
    ["Tecnologia", 'Vácuo "0" na face bocal'],
    ["Alcance horizontal", "Até 6.000 mm"],
    ["Altura", "Até 7.900 mm"],
  ],
};

/**
 * Trechos de texto a trocar. `onde`: descrição ("descricao") ou diferencial
 * (título atual em `titulo`). `de` precisa existir exatamente no texto.
 */
const TEXTOS = [
  { slug: "tombador-caminhao-10m-fixo", locale: "pt_BR", onde: "descricao", de: "capacidade para 35 toneladas", para: "capacidade para 40 toneladas" },
  { slug: "tombador-caminhao-10m-fixo", locale: "es", onde: "descricao", de: "capacidad para 35 toneladas", para: "capacidad para 40 toneladas" },
  { slug: "tombador-caminhao-11m-fixo", locale: "pt_BR", onde: "descricao", de: "capacidade para 35 toneladas", para: "capacidade para 40 toneladas" },
  { slug: "tombador-caminhao-11m-fixo", locale: "es", onde: "descricao", de: "capacidad para 35 toneladas", para: "capacidad para 40 toneladas" },
  { slug: "tombador-caminhao-30m-fixo", locale: "pt_BR", onde: "descricao", de: "capacidade para 90 toneladas", para: "capacidade para 100 toneladas" },
  { slug: "tombador-caminhao-30m-fixo", locale: "es", onde: "descricao", de: "capacidad para 90 toneladas", para: "capacidad para 100 toneladas" },

  { slug: "tombador-caminhao-12m-fixo", locale: "pt_BR", onde: "diferencial", titulo: "Motor de alta potência",
    de: "Motor de 100 CV garante ciclo estável mesmo com cargas máximas de 55 toneladas.",
    para: "Motor de 20 CV garante ciclo estável mesmo com a carga máxima de 40 toneladas." },
  { slug: "tombador-caminhao-12m-fixo", locale: "es", onde: "diferencial", titulo: "Motor de alta potencia",
    de: "El motor de 100 CV garantiza un ciclo estable incluso con cargas máximas de 55 toneladas.",
    para: "El motor de 20 CV garantiza un ciclo estable incluso con la carga máxima de 40 toneladas." },

  { slug: "tombador-caminhao-18m-fixo", locale: "pt_BR", onde: "diferencial", titulo: "Motor de 150 CV", novoTitulo: "Motor de 50 CV",
    de: "Potência robusta para ciclos rápidos mesmo com 70 toneladas de carga.",
    para: "Potência robusta para ciclos rápidos mesmo com 80 toneladas de carga." },
  { slug: "tombador-caminhao-18m-fixo", locale: "es", onde: "diferencial", titulo: "Motor de 150 CV", novoTitulo: "Motor de 50 CV",
    de: "Potencia robusta para ciclos rápidos incluso con 70 toneladas de carga.",
    para: "Potencia robusta para ciclos rápidos incluso con 80 toneladas de carga." },

  { slug: "tombador-caminhao-21m-fixo", locale: "pt_BR", onde: "diferencial", titulo: "Ciclo otimizado",
    de: "Descarga completa em aproximadamente 75 segundos com motor de 200 CV.",
    para: "Descarga completa com motor de 50 CV." },
  { slug: "tombador-caminhao-21m-fixo", locale: "es", onde: "diferencial", titulo: "Ciclo optimizado",
    de: "Descarga completa en aproximadamente 75 segundos con motor de 200 CV.",
    para: "Descarga completa con motor de 50 CV." },

  { slug: "tombador-caminhao-26m-fixo", locale: "pt_BR", onde: "diferencial", titulo: "Potência industrial",
    de: "Motor de 250 CV para movimentação segura de cargas de até 90 toneladas.",
    para: "Motor de 80 CV para movimentação segura de cargas de até 90 toneladas." },
  { slug: "tombador-caminhao-26m-fixo", locale: "es", onde: "diferencial", titulo: "Potencia industrial",
    de: "Motor de 250 CV para el movimiento seguro de cargas de hasta 90 toneladas.",
    para: "Motor de 80 CV para el movimiento seguro de cargas de hasta 90 toneladas." },

  { slug: "tombador-caminhao-30m-fixo", locale: "pt_BR", onde: "diferencial", titulo: "Motor de 300 CV", novoTitulo: "Motor de 100 CV",
    de: "Potência excepcional para ciclos de descarga completa em aproximadamente 90 segundos.",
    para: "Potência para o ciclo completo de descarga com a plataforma de 30 metros." },
  { slug: "tombador-caminhao-30m-fixo", locale: "es", onde: "diferencial", titulo: "Motor de 300 CV", novoTitulo: "Motor de 100 CV",
    de: "Potencia excepcional para ciclos de descarga completa en aproximadamente 90 segundos.",
    para: "Potencia para el ciclo completo de descarga con la plataforma de 30 metros." },

  { slug: "tombador-21m-movel", locale: "pt_BR", onde: "diferencial", titulo: "Maior móvel do mercado",
    de: "75 toneladas de capacidade em configuração móvel", para: "80 toneladas de capacidade em configuração móvel" },
  { slug: "tombador-21m-movel", locale: "es", onde: "diferencial", titulo: "El mayor móvil del mercado",
    de: "75 toneladas de capacidad en configuración móvil", para: "80 toneladas de capacidad en configuración móvil" },
  { slug: "tombador-21m-movel", locale: "pt_BR", onde: "diferencial", titulo: "Motor de 200 CV", novoTitulo: "Motor de 50 CV",
    de: "Potência excepcional para movimentar os maiores rodotrens com ciclo de 80 segundos.",
    para: "Potência para movimentar os maiores rodotrens." },
  { slug: "tombador-21m-movel", locale: "es", onde: "diferencial", titulo: "Motor de 200 CV", novoTitulo: "Motor de 50 CV",
    de: "Potencia excepcional para mover los mayores bitrenes con un ciclo de 80 segundos.",
    para: "Potencia para mover los mayores bitrenes." },
];

async function main() {
  const slugs = [...new Set([...Object.keys(FICHAS), ...TEXTOS.map((t) => t.slug)])];
  const produtos = await db.product.findMany({
    where: { slug: { in: slugs } },
    include: {
      translations: true,
      specs: { orderBy: { order: "asc" } },
      features: { orderBy: { order: "asc" } },
    },
  });
  const porSlug = new Map(produtos.map((p) => [p.slug, p]));
  const faltando = slugs.filter((s) => !porSlug.has(s));
  if (faltando.length) throw new Error(`Produtos não encontrados: ${faltando.join(", ")}`);

  const operacoes = [];
  const pulados = [];

  // Fichas técnicas: a lista inteira é substituída, na ordem nova.
  for (const [slug, ficha] of Object.entries(FICHAS)) {
    const p = porSlug.get(slug);
    const antes = p.specs.map((s) => `${s.key}=${s.value}`).join("; ");
    const depois = ficha.map(([k, v]) => `${k}=${v}`).join("; ");
    if (antes === depois) continue;
    console.log(`\n[ficha] ${slug}\n  antes : ${antes}\n  depois: ${depois}`);
    operacoes.push(db.spec.deleteMany({ where: { productId: p.id } }));
    operacoes.push(
      db.spec.createMany({
        data: ficha.map(([key, value], order) => ({ productId: p.id, key, value, order })),
      }),
    );
  }

  // Textos: troca só o trecho aprovado.
  for (const t of TEXTOS) {
    const p = porSlug.get(t.slug);
    if (t.onde === "descricao") {
      const tr = p.translations.find((x) => x.locale === t.locale);
      if (!tr || !tr.description.includes(t.de)) {
        pulados.push(`${t.slug} [${t.locale}] descrição: trecho "${t.de}" não encontrado`);
        continue;
      }
      console.log(`\n[descrição] ${t.slug} [${t.locale}]\n  - ${t.de}\n  + ${t.para}`);
      operacoes.push(
        db.productTranslation.update({
          where: { id: tr.id },
          data: { description: tr.description.replace(t.de, t.para) },
        }),
      );
    } else {
      const f = p.features.find((x) => x.locale === t.locale && x.title === t.titulo);
      if (!f || !f.description.includes(t.de)) {
        pulados.push(`${t.slug} [${t.locale}] diferencial "${t.titulo}": texto mudou ou não existe`);
        continue;
      }
      console.log(
        `\n[diferencial] ${t.slug} [${t.locale}] "${t.titulo}"${t.novoTitulo ? ` -> "${t.novoTitulo}"` : ""}\n  - ${t.de}\n  + ${t.para}`,
      );
      operacoes.push(
        db.feature.update({
          where: { id: f.id },
          data: {
            title: t.novoTitulo ?? f.title,
            description: f.description.replace(t.de, t.para),
          },
        }),
      );
    }
  }

  console.log(`\n${operacoes.length} operações; ${pulados.length} itens pulados.`);
  for (const p of pulados) console.log(`  PULADO: ${p}`);

  if (!GRAVAR) {
    console.log("\nSimulação. Rode com --gravar para aplicar.");
    return;
  }
  if (pulados.length) throw new Error("Há itens pulados: revise antes de gravar.");

  const arquivo = path.join(SCRIPT_DIR, `backup-produtos-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(arquivo, JSON.stringify(produtos, null, 1));
  console.log(`Backup: ${arquivo}`);

  await db.$transaction(operacoes);
  console.log("Gravado.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
