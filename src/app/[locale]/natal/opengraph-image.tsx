import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Previa do link pili.ind.br/natal no WhatsApp (1200x630): a foto do
 * tombador, a marca e "Boas festas", no mesmo grafite do cartao corporativo.
 */
export const runtime = 'nodejs';
export const alt = 'Boas festas da PILI';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Imagem() {
  const pasta = path.join(process.cwd(), 'public');
  const logo = await readFile(path.join(pasta, 'cartao-natal', 'logo-pili-branco.png'));
  const foto = await readFile(path.join(pasta, 'cartao-natal', 'fotos', 'tombador-ceu.jpg'));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#14181D', color: '#fff' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/jpeg;base64,${foto.toString('base64')}`} width={840} height={630} alt=""
          style={{ position: 'absolute', right: 0, top: 0, objectFit: 'cover' }} />
        <div style={{ position: 'absolute', inset: 0, display: 'flex',
          background: 'linear-gradient(90deg, #14181D 0%, #14181D 36%, rgba(20,24,29,0.55) 62%, rgba(20,24,29,0) 100%)' }} />
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '64px 72px', width: 640 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${logo.toString('base64')}`} width={150} height={50} alt="" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontSize: 112, fontWeight: 300, letterSpacing: -4, lineHeight: 0.95 }}>Boas festas</div>
            <div style={{ marginTop: 26, fontSize: 32, color: '#D9DEE3', lineHeight: 1.3 }}>
              Uma mensagem de fim de ano da PILI para você.
            </div>
            <div style={{ marginTop: 34, width: 96, height: 4, background: '#E30613' }} />
          </div>
        </div>
      </div>
    ),
    size,
  );
}
