# Roteiro de gravação: cartões de Natal da PILI

São duas versões, cada uma gravada à parte:
- **corporativa**: pili.ind.br/natal, 6 falas;
- **animada**: pili.ind.br/natal/animado, 6 falas.

Cada fala vira **um arquivo**, com o número da cena no nome (`1.mp3` a `6.mp3`; m4a também serve).

O texto é exatamente o que está na tela (`src/components/natal/<versao>/roteiro.json`). As marcas de pausa não aparecem na tela.

**Marcas de pausa:**
- `/` = pausa curta (uma respiração).

Não mude palavras nem a ordem das cenas: a gravação tem de bater com o texto na tela.

A duração alvo é um guia. O cartão espera a fala terminar antes de passar de cena.

---

## Como gravar

1. **Celular perto da boca**, a um palmo, um pouco de lado para o "p" e o "b" não estourarem.
2. **Sala sem eco**: quarto com cortina, cama ou sofá. Evite banheiro, cozinha, galpão e sala vazia. Desligue ar-condicionado e ventilador, e feche a janela.
3. **Um arquivo por cena.** Se errar, grave a cena de novo. Não emende.
4. **Formato**: mp3 ou m4a (o gravador do celular serve).
5. **2 segundos de silêncio** no começo e no fim de cada arquivo. O corte é feito aqui.
6. **Volume**: fale como numa conversa, sem gritar. O nível é ajustado aqui.
7. Grave sempre no **mesmo lugar e na mesma posição**, para as falas soarem iguais.
8. Faça um teste com a cena 1 e mande primeiro. Se estiver bom, grave o resto.

**Como entregar:**
- Duas pastas, `corporativo` e `animado`, cada uma com os arquivos `1` a `6`.
- Elas vão para o cartão com `python scripts/natal/nivelar-gravacao.py <pasta>`.
- O script corta o silêncio, ajusta o volume e grava em `public/cartao-natal/narracao/<versao>/<n>.mp3`.
- O cartão baixa a música enquanto a voz fala.

---

## Versão corporativa (pili.ind.br/natal)

**Tom:** sóbrio, calmo e caloroso, como um filme institucional. Devagar, com as pausas bem marcadas. Sorria só no fim.

| Arquivo | Na tela | Fala | Alvo |
|---|---|---|---|
| `corporativo/1` | Desde 1979. | Todo ano, quando a safra chega, / ela passa por muitas mãos. / Desde 1979, / algumas dessas mãos estão em Erechim. | 10 s |
| `corporativo/2` | Com segurança. | Cada caminhão que sobe num tombador PILI / carrega o trabalho de um ano inteiro. / Por isso, ele tem que descer com segurança. | 11 s |
| `corporativo/3` | Precisão. | E cada amostra que um coletor PILI tira / define o valor de uma carga. / Precisão não é detalhe. | 9 s |
| `corporativo/4` | Obrigado. | Em 2026, / você nos confiou essa responsabilidade. / Muito obrigado pela parceria. | 6 s |
| `corporativo/5` | 2027. | Para 2027, / o compromisso continua o mesmo: / equipamento robusto, / entrega no prazo / e gente por perto quando você precisar. | 10 s |
| `corporativo/6` | Feliz Natal. | Da família PILI para a sua: / feliz Natal / e uma safra farta em 2027. | 7 s |

---

## Versão animada (pili.ind.br/natal/animado)

**Tom:** alegre, com um sorriso na voz e um pouco mais rápido que o corporativo. Sem exagero de locutor de rádio: como quem conta uma novidade boa a um cliente amigo.

| Arquivo | Na tela | Fala | Alvo |
|---|---|---|---|
| `animado/1` | Chegou o Natal! | Ho, ho, ho! / Este ano, o Papai Noel trocou o trenó / por um tombador PILI! | 7 s |
| `animado/2` | Sobe a plataforma! | Sobe a plataforma... / e, em vez de grão, / caem presentes para você! | 6 s |
| `animado/3` | Que ano! | Em 2026 foi assim: / caminhão chegando, tombador subindo, / grão caindo na moega, sem parar! | 7 s |
| `animado/4` | Gira, coletor! | E o coletor girando pra lá e pra cá, / pegando a amostra certinha de cada carga! | 7 s |
| `animado/5` | Feito em Erechim | Tudo isso nasce em Erechim, / feito por uma turma que põe o coração em cada equipamento, / desde 1979! | 8 s |
| `animado/6` | Feliz Natal! | Obrigado por fazer parte da nossa história! / Feliz Natal, / e que 2027 venha com safra cheia! / Um abraço da família PILI! | 10 s |

---

## Sem gravação

Os dois cartões já funcionam sem voz:
- o texto fica na tela pelo tempo de leitura;
- a música toca no volume normal.

A narração atual é a voz pm_santa do Kokoro (modelo local), escolhida em 16/12. Uma gravação de pessoa pode substituir os arquivos com o mesmo nome, sem mexer no código.
