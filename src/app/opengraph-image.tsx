import { ImageResponse } from 'next/og';

/** Default preview card for links shared on social media and chat apps (FR-30). */
export const alt = 'OpenArchive: a free digital library and web archive';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '72px 80px', background: '#faf8f4', color: '#18202f', fontFamily: 'serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: '#1d3557', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 40, fontWeight: 700 }}>O</div>
          <div style={{ fontSize: 40, fontWeight: 700, fontFamily: 'sans-serif' }}>OpenArchive</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ fontSize: 92, lineHeight: 1.05, fontWeight: 700 }}>Keep knowledge alive.</div>
          <div style={{ fontSize: 34, color: '#3d4657', fontFamily: 'sans-serif', maxWidth: 950 }}>
            A free library of openly licensed works and an archive of dated web pages. Every link preserved, every source verifiable.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 16, fontSize: 26, fontFamily: 'sans-serif', color: '#0b6e69' }}>
          <span>Free</span><span>·</span><span>Open licences</span><span>·</span><span>No trackers</span>
        </div>
      </div>
    ),
    size,
  );
}
