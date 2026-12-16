"""
Nivela a narracao GRAVADA por uma pessoa para os cartoes de Natal.

A narracao dos cartoes e a voz pm_santa do Kokoro (modelo local, Apache 2.0),
escolhida pelo Daniel em 16/12/2026; uma gravacao de pessoa pode substituir os
arquivos. Este script prepara qualquer uma das duas: corta o silencio do comeco e do fim, tira o ronco grave,
nivela em -16 LUFS (o mesmo volume das musicas) e grava em
public/cartao-natal/narracao/<versao>/<n>.mp3, que o cartao toca sozinho.

Roteiro do que gravar: docs/roteiro-narracao-natal.md.

Uso: python scripts/natal/nivelar-gravacao.py <pasta-das-gravacoes>
A pasta tem as subpastas corporativo/ e animado/, com um arquivo por cena
chamado pelo numero da cena: 1.m4a, 2.m4a... (mp3, m4a ou wav).
"""
import pathlib
import subprocess
import sys

RAIZ = pathlib.Path(__file__).resolve().parents[2]
EXTENSOES = {".mp3", ".m4a", ".wav", ".aac", ".ogg"}

# Corta silencio no comeco e no fim (o fim, invertendo o audio), tira o
# ronco abaixo de 80 Hz, comprime de leve e nivela em -16 LUFS.
FILTRO = (
    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.15,"
    "areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.25,areverse,"
    "highpass=f=80,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=150,"
    "loudnorm=I=-16:TP=-1.5:LRA=7"
)


def main(pasta: pathlib.Path) -> None:
    for versao in ("corporativo", "animado"):
        origem = pasta / versao
        if not origem.is_dir():
            print(f"sem a pasta {origem}, pulei")
            continue
        destino = RAIZ / "public/cartao-natal/narracao" / versao
        destino.mkdir(parents=True, exist_ok=True)
        for arq in sorted(origem.iterdir()):
            if arq.suffix.lower() not in EXTENSOES or not arq.stem.isdigit():
                continue
            saida = destino / f"{int(arq.stem)}.mp3"
            subprocess.run(["ffmpeg", "-y", "-i", str(arq), "-af", FILTRO,
                            "-ac", "1", "-ar", "48000", "-b:a", "128k", str(saida)],
                           check=True, capture_output=True)
            print(versao, arq.name, "->", saida.relative_to(RAIZ))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(pathlib.Path(sys.argv[1]))
