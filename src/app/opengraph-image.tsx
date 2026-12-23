import { ImageResponse } from 'next/og';

export const alt = 'Patawi BrewSpace — Specialty Coffee Roastery Purwokerto';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 76px',
          background:
            'radial-gradient(circle at 80% 25%, #4A2815 0%, #24140C 48%, #140B07 100%)',
          color: '#F7EEE3',
          fontFamily: 'serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            fontSize: 22,
            letterSpacing: '0.22em',
            textTransform: 'uppercase',
            color: '#E7B582',
            fontFamily: 'sans-serif',
            fontWeight: 600,
          }}
        >
          <div
            style={{
              width: 14,
              height: 14,
              borderRadius: '999px',
              background: '#C87A3F',
            }}
          />
          <span>Specialty Coffee Roastery</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: 96,
              lineHeight: 0.98,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            <span style={{ color: '#FFF7ED' }}>Patawi</span>
            <span style={{ color: '#D98C4E', fontStyle: 'italic' }}>
              BrewSpace
            </span>
          </div>

          <div
            style={{
              fontSize: 28,
              lineHeight: 1.4,
              color: '#DFCFC0',
              fontFamily: 'sans-serif',
              maxWidth: '780px',
            }}
          >
            Biji kopi sangrai segar mingguan untuk seduh rumahan dan mitra kedai
            B2B.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(231, 181, 130, 0.25)',
            paddingTop: '24px',
            fontSize: 20,
            color: '#C7B29F',
            fontFamily: 'sans-serif',
          }}
        >
          <span>Purwokerto Utara · Kab. Banyumas, Jawa Tengah</span>
          <span style={{ color: '#F3D5B5', fontWeight: 600 }}>
            Freshly Roasted · QRIS Ready
          </span>
        </div>
      </div>
    ),
    size,
  );
}
