import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** Previa do link pili.ind.br/natal no WhatsApp (1200x630). */
export const runtime = 'nodejs';
export const alt = 'Cartão de Natal da PILI';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Imagem() {
  const logo = await readFile(path.join(process.cwd(), 'public', 'cartao-natal', 'logo-pili-branco.png'));
  const src = `data:image/png;base64,${logo.toString('base64')}`;
  const foto = await readFile(path.join(process.cwd(), 'public', 'cartao-natal', 'fotos', 'tombador-30.jpg'));
  const fundo = `data:image/jpeg;base64,${foto.toString('base64')}`;
  const neve = Array.from({ length: 60 }, (_, i) => ({
    x: (i * 197) % 1200, y: (i * 89) % 630, r: 2 + (i % 4),
  }));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative',
        background: '#0b0b0e', color: '#fff' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={fundo} width={1200} height={900} alt="" style={{ position: 'absolute', left: 0, top: -135, opacity: 0.45 }} />
        <div style={{ position: 'absolute', inset: 0, display: 'flex', background: 'linear-gradient(180deg, rgba(11,11,14,.35) 0%, rgba(11,11,14,.85) 100%)' }} />
        {neve.map((f, i) => (
          <div key={i} style={{ position: 'absolute', left: f.x, top: f.y, width: f.r * 2, height: f.r * 2, borderRadius: 99, background: 'rgba(255,255,255,0.55)' }} />
        ))}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} width={330} height={111} alt="" />
        <div style={{ marginTop: 34, fontSize: 92, fontWeight: 800, letterSpacing: -2, color: '#fff' }}>Boas festas</div>
        <div style={{ display: 'flex', alignItems: 'center', marginTop: 10 }}>
          <div style={{ width: 120, height: 2, background: '#D9A93A' }} />
          <div style={{ margin: '0 22px', width: 16, height: 16, background: '#F5C451', transform: 'rotate(45deg)' }} />
          <div style={{ width: 120, height: 2, background: '#D9A93A' }} />
        </div>
        <div style={{ marginTop: 22, fontSize: 36, color: '#F5E6C8' }}>Tombadores e coletores de grãos · toque para abrir</div>
      </div>
    ),
    size,
  );
}
