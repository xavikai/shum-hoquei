// Escuts coincidents amb els clubs de les classificacions públiques de HoqueiHub.
// Conservem les imatges locals del SHUM i de l’Infantil Or.
const local = [
  [/^shum\b/, 'badge.png'],
  [/\bcerdanyola (?:cch|ch)\b/, 'crest-cerdanyola.webp'],
  [/\b(?:ch|club hoquei) mataro\b/, 'crest-mataro.webp'],
  [/\bvoltrega\b/, 'crest-voltrega.webp'],
  [/\bsant cugat\b/, 'crest-sant-cugat.webp'],
  [/\bsant just\b/, 'crest-sant-just.webp'],
  [/\bcubelles\b/, 'crest-cubelles.webp'],
];

const clubs = [
  [/\breus deportiu\b/, 26],
  [/\bcalafell\b/, 50],
  [/\bhockey rivas\b/, 223],
  [/\bnoia freixenet\b/, 11],
  [/\bch lloret vila esportiva\b/, 834],
  [/\bch lloret\b/, 118],
  [/\bch caldes\b/, 16],
  [/\bcp caldes\b/, 109],
  [/\bhockey club liceo\b/, 224],
  [/\bpas alcoi\b/, 199],
  [/\bpons lleida\b/, 67],
  [/\bllista-bell-lloc\b/, 13],
  [/\bcp vilafranca\b/, 48],
  [/^barca$/, 14],
  [/\bigualada femeni\b/, 598],
  [/\bigualada (?:rigat|hc)\b/, 15],
  [/\bcp blanes\b/, 83],
  [/\barenys de mar\b/, 60],
  [/\barenys de munt\b/, 80],
  [/\bvila-sana\b/, 28],
  [/\bmollet hc\b/, 58],
  [/\bclub martinenc\b/, 66],
  [/\bfarners\b/, 86],
  [/\bbigues i riells\b/, 56],
  [/\bpati roda\b/, 39],
  [/\bsanta perpetua\b/, 81],
  [/\bpati malgrat\b/, 36],
  [/\bchp sant feliu\b/, 1],
  [/\bpati torrelles\b/, 63],
  [/\bch les franqueses\b/, 107],
  [/\bch figueres\b/, 84],
  [/\bhc salt\b/, 59],
  [/\bchp martorell\b/, 78],
  [/\bcp vilanova\b/, 6],
  [/\bcp masquefa\b/, 77],
  [/\bchp .*\bamposta\b/, 96],
  [/\bhc palau\b/, 21],
  [/\bhoquei patins tona\b/, 40],
  [/\bhoquei claret\b/, 79],
  [/\bgirona club hoquei\b/, 25],
  [/\bpati breda\b/, 113],
  [/\bcp jonquerenc\b/, 111],
  [/^geieg$/, 87],
  [/\bcham maristes-sagrerenc\b/, 60],
  [/cassanenc\b/, 127],
  [/\bch palafrugell\b/, 34],
  [/\bpati monjos\b/, 101],
  [/\bcpi espanyol\b/, 70],
  [/\bhoquei prat\b/, 90],
  [/\bhc valls\b/, 119],
  [/\bhoquei casal espluga\b/, 99],
  [/\bhoquei club castellar\b/, 4],
  [/\bcp montesquiu\b/, 134],
  [/\bcp taradell\b/, 3],
  [/\bahc andorra\b/, 31],
  [/\bcp folgueroles\b/, 114],
  [/\bch olot\b/, 37],
  [/\bpati vic\b/, 23],
  [/\bhoquei cadi\b/, 5],
  [/\bmartinelia manlleu\b/, 20],
  [/\bhoquei club ripoll\b/, 10],
  [/\bhoquei banyoles\b/, 108],
  [/\bhoquei sant jordi\b/, 89],
];

export function crestURL(name) {
  const key = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const file = local.find(([pattern]) => pattern.test(key))?.[1];
  if (file) return new URL('./' + file, import.meta.url).href;
  const club = clubs.find(([pattern]) => pattern.test(key))?.[1];
  return club ? `https://hoqueihub.cat/escuts/${club}-o.webp` : '';
}

export function teamCrest(name) {
  const src = crestURL(name);
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = /^shum\b/i.test(name) ? 'SHUM' : words.slice(0, 3).map(word => word[0]).join('').toUpperCase();
  const label = initials.replace(/[^\p{L}\p{N}]/gu, '');
  const image = src ? `<img src="${src}" width="112" height="112" alt="" referrerpolicy="no-referrer">` : '';
  return `<span class="team-crest" aria-hidden="true">${image}<span class="crest-initials">${label}</span></span>`;
}
