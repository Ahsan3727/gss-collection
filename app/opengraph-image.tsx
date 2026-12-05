import { ImageResponse } from 'next/og';

export const alt = 'GSS Collection — Handcrafted 925 Sterling Silver & Natural Gemstones';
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
          backgroundColor: '#0B0B0B',
          color: '#FFFFFF',
          padding: '64px 72px',
          border: '1px solid #262626',
          fontFamily: 'serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: 20,
            letterSpacing: '0.28em',
            textTransform: 'uppercase',
            color: '#D4D4D4',
            fontFamily: 'sans-serif',
          }}
        >
          <span>Hallmarked 925 Sterling Silver</span>
          <span>gsscollection.com</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div
            style={{
              fontSize: 82,
              fontWeight: 600,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              lineHeight: 1.05,
            }}
          >
            GSS Collection
          </div>
          <div
            style={{
              fontSize: 32,
              color: '#E5E5E5',
              lineHeight: 1.35,
              maxWidth: 920,
              fontFamily: 'sans-serif',
              fontWeight: 300,
            }}
          >
            Fine 925 sterling silver ladies rings, gents signets, and untreated natural earth-mined gemstones.
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid #333333',
            paddingTop: 28,
            fontSize: 20,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: '#A3A3A3',
            fontFamily: 'sans-serif',
          }}
        >
          <span>Handcrafted Atelier Pieces</span>
          <span>Cash on Delivery Across Pakistan</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
