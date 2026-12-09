import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Pagina revalidada (ISR) nao pode ter `dynamicParams = false`.
 *
 * No Next 16, quando o prazo de `revalidate` vence, a regeneracao de uma rota
 * com fallback "not found" lanca NoFallbackError mesmo para os caminhos
 * gerados no build, e o 404 fica no cache no lugar da pagina. Foi assim que
 * as ~5.600 paginas de armazenagem, producao, armazenadores, tombador-para e
 * unidade-de-recebimento passaram a responder 404 um dia depois de cada
 * deploy. Endereco invalido deve cair no notFound() da propria pagina.
 */

const RAIZ = join(import.meta.dirname);

function paginas(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return paginas(caminho);
    return nome === "page.tsx" || nome === "page.ts" ? [caminho] : [];
  });
}

describe("rotas revalidadas", () => {
  // Varre src/app inteiro; com o disco frio passa dos 5 s padrao.
  it("nenhuma pagina com revalidate usa dynamicParams = false", { timeout: 30_000 }, () => {
    const conflitos = paginas(RAIZ)
      .filter((arquivo) => {
        const codigo = readFileSync(arquivo, "utf8");
        return (
          /export const dynamicParams\s*=\s*false/.test(codigo) &&
          /export const revalidate\s*=\s*\d/.test(codigo)
        );
      })
      .map((arquivo) => relative(RAIZ, arquivo));
    expect(conflitos).toEqual([]);
  });
});
