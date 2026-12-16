/**
 * Som dos cartoes de Natal: musica de fundo e a narracao de cada cena.
 *
 * Daniel, 16/12/2026: "narracao some com a musica". As vozes neurais da
 * nuvem foram reprovadas ("ficou uma bosta"); a narracao e a voz pm_santa do
 * Kokoro (modelo local, Apache 2.0), escolhida pelo Daniel em 16/12. Os
 * arquivos ficam em /cartao-natal/narracao/<versao>/<n>.mp3, nivelados com
 * scripts/natal/nivelar-gravacao.py (roteiro em docs/roteiro-narracao-natal.md).
 * Uma gravacao de pessoa pode substituir os arquivos com o mesmo nome.
 * - Com o arquivo da cena (voz em -16 LUFS): a musica desce para
 *   MUSICA_SOB_VOZ enquanto a voz fala (~14 dB abaixo dela) e volta depois.
 * - Sem o arquivo: a musica toca no volume normal (em torno de -16 LUFS) e o
 *   texto da cena fica na tela pelo tempo de leitura.
 * - Tudo sai por um limitador, para o celular nao distorcer.
 *
 * iPhone: o AudioContext so nasce e destrava dentro do toque (destravar()),
 * com um buffer mudo tocado na hora, e pede audioSession "playback" para
 * tocar mesmo com a chave do silencioso ligada.
 */

const MUSICA_LIVRE = 1;
const MUSICA_SOB_VOZ = 0.2;

export class SomNatal {
  private ctx: AudioContext | null = null;
  private mestre: GainNode | null = null;
  private trilha: GainNode | null = null;
  private brutos = new Map<string, Promise<ArrayBuffer | null>>();
  private prontos = new Map<string, AudioBuffer | null>();
  private fonteMusica: AudioBufferSourceNode | null = null;
  private fonteFala: AudioBufferSourceNode | null = null;

  /** Comeca a baixar sem decodificar (ainda nao ha AudioContext antes do toque). */
  baixar(url: string) {
    if (!this.brutos.has(url)) {
      this.brutos.set(url, fetch(url).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    }
  }

  /** Chamar DENTRO do handler do toque. */
  destravar() {
    if (this.ctx) { void this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext
      || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const nav = navigator as unknown as { audioSession?: { type: string } };
      if (nav.audioSession) nav.audioSession.type = 'playback';
    } catch { /* navegador sem audioSession */ }

    const ctx = new AC();
    const limitador = ctx.createDynamicsCompressor();
    limitador.threshold.value = -3;
    limitador.knee.value = 0;
    limitador.ratio.value = 20;
    limitador.attack.value = 0.002;
    limitador.release.value = 0.12;
    limitador.connect(ctx.destination);

    const mestre = ctx.createGain();
    mestre.connect(limitador);

    const trilha = ctx.createGain();
    trilha.gain.value = MUSICA_LIVRE;
    trilha.connect(mestre);

    // Buffer mudo tocado no toque: e o que destrava o som no Safari do iPhone.
    const mudo = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = mudo; s.connect(ctx.destination); s.start(0);
    void ctx.resume().catch(() => {});

    this.ctx = ctx; this.mestre = mestre; this.trilha = trilha;
  }

  private async buffer(url: string): Promise<AudioBuffer | null> {
    if (this.prontos.has(url)) return this.prontos.get(url) ?? null;
    this.baixar(url);
    const bruto = await this.brutos.get(url)!;
    let b: AudioBuffer | null = null;
    if (bruto && this.ctx) {
      try { b = await this.ctx.decodeAudioData(bruto.slice(0)); } catch { b = null; }
    }
    this.prontos.set(url, b);
    return b;
  }

  async tocarMusica(url: string) {
    const b = await this.buffer(url);
    if (!b || !this.ctx || !this.trilha) return;
    this.fonteMusica?.stop();
    const f = this.ctx.createBufferSource();
    f.buffer = b; f.loop = true; f.connect(this.trilha);
    // Entra devagar, sem susto.
    const t = this.ctx.currentTime;
    this.trilha.gain.cancelScheduledValues(t);
    this.trilha.gain.setValueAtTime(0, t);
    this.trilha.gain.linearRampToValueAtTime(MUSICA_LIVRE, t + 2.5);
    f.start();
    this.fonteMusica = f;
  }

  /**
   * Toca a gravacao da cena, se existir. A musica desce antes de a voz entrar
   * e so volta depois que ela termina. Devolve a duracao em ms; 0 = nao ha
   * gravacao (ou o som nao destravou) e o cartao usa o tempo de leitura.
   */
  async falar(url: string, aoTerminar: () => void): Promise<number> {
    const b = await this.buffer(url);
    if (!b || !this.ctx || !this.mestre || !this.trilha) return 0;
    // Som bloqueado pelo navegador: sem voz, o cartao segue pelo tempo de leitura.
    if (this.ctx.state !== 'running') return 0;
    this.pararFala();
    const f = this.ctx.createBufferSource();
    f.buffer = b; f.connect(this.mestre);
    const t = this.ctx.currentTime;
    const g = this.trilha.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(MUSICA_SOB_VOZ, t + 0.35);
    f.onended = () => {
      if (this.fonteFala !== f || !this.ctx || !this.trilha) return;
      const t2 = this.ctx.currentTime;
      this.trilha.gain.cancelScheduledValues(t2);
      this.trilha.gain.setValueAtTime(this.trilha.gain.value, t2);
      this.trilha.gain.linearRampToValueAtTime(MUSICA_LIVRE, t2 + 0.9);
      this.fonteFala = null;
      aoTerminar();
    };
    f.start(t + 0.3);
    this.fonteFala = f;
    return b.duration * 1000 + 300;
  }

  pararFala() {
    if (!this.fonteFala) return;
    this.fonteFala.onended = null;
    try { this.fonteFala.stop(); } catch { /* ja parou */ }
    this.fonteFala = null;
  }

  mudo(m: boolean) {
    if (this.mestre && this.ctx) this.mestre.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.05);
  }

  /** Fecha a musica com fade (fim do cartao). */
  encerrarMusica(segundos = 3) {
    if (!this.ctx || !this.trilha) return;
    const t = this.ctx.currentTime;
    this.trilha.gain.cancelScheduledValues(t);
    this.trilha.gain.setValueAtTime(this.trilha.gain.value, t);
    this.trilha.gain.linearRampToValueAtTime(0, t + segundos);
  }

  parar() {
    this.pararFala();
    try { this.fonteMusica?.stop(); } catch { /* ja parou */ }
    this.fonteMusica = null;
  }
}
