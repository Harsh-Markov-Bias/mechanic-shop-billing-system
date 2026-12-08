// Placeholder logo (a wheel with the shop's initials) used until a real logo is uploaded in Settings.

/** "BAJRANG DEV WHEEL CARE" → "BDWC"; "Sharma Auto" → "SA". Max 4 letters. */
export function initials(name: string): string {
  const words = name.replace(/[^A-Za-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const s = words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '').slice(0, 3);
  return (s || 'SHOP').slice(0, 4).toUpperCase();
}

const esc = (s: string) => s.replace(/[<>&"']/g, '');

export function placeholderLogoSvg(shopName: string): string {
  const t = esc(initials(shopName));
  const size = t.length <= 2 ? 28 : t.length === 3 ? 24 : 20;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <circle cx="60" cy="60" r="56" fill="#1f2937"/>
  <circle cx="60" cy="60" r="44" fill="none" stroke="#9ca3af" stroke-width="3" stroke-dasharray="6 5"/>
  <circle cx="60" cy="60" r="33" fill="#f59e0b"/>
  <text x="60" y="${60 + size * 0.36}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="700" fill="#1f2937">${t}</text>
</svg>`;
}

export const placeholderLogoUrl = (shopName: string) => 'data:image/svg+xml;utf8,' + encodeURIComponent(placeholderLogoSvg(shopName));
