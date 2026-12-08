// Makes and models seen on Indian roads: cars, SUVs and commercial vehicles (no two-wheelers).
// Older / discontinued models are included on purpose — they still come in for tyres and repairs.
// Anything not listed can be typed in; it is remembered from past bills.

export const VEHICLE_CATALOG: Record<string, string[]> = {
  'Maruti Suzuki': [
    '800', 'Alto', 'Alto 800', 'Alto K10', 'A-Star', 'Baleno', 'Brezza', 'Celerio', 'Ciaz', 'Dzire', 'Eeco', 'Eeco Cargo',
    'e Vitara', 'Ertiga', 'Esteem', 'Fronx', 'Grand Vitara', 'Gypsy', 'Ignis', 'Invicto', 'Jimny', 'Omni', 'Ritz',
    'S-Cross', 'S-Presso', 'Super Carry', 'Swift', 'Swift Dzire', 'SX4', 'Victoris', 'Vitara Brezza', 'Wagon R',
    'XL6', 'Zen', 'Zen Estilo',
  ],
  Hyundai: [
    'Accent', 'Alcazar', 'Aura', 'Creta', 'Creta N Line', 'Elite i20', 'Eon', 'Exter', 'Getz', 'Grand i10',
    'Grand i10 Nios', 'i10', 'i20', 'i20 N Line', 'Ioniq 5', 'Kona Electric', 'Santro', 'Tucson', 'Venue',
    'Venue N Line', 'Verna', 'Xcent',
  ],
  Tata: [
    // cars & SUVs
    'Altroz', 'Aria', 'Bolt', 'Curvv', 'Harrier', 'Hexa', 'Indica', 'Indigo', 'Nano', 'Nexon', 'Nexon EV', 'Punch',
    'Punch EV', 'Safari', 'Sierra', 'Sumo', 'Sumo Gold', 'Tiago', 'Tiago EV', 'Tigor', 'Zest',
    // commercial
    'Ace', 'Ace Gold', 'Intra V30', 'Intra V50', 'Magic', 'Winger', 'Xenon', 'Yodha', '407', '709', 'LPT 1109', 'Ultra',
  ],
  Mahindra: [
    // cars & SUVs
    'BE 6', 'Bolero', 'Bolero Neo', 'KUV100', 'Logan', 'Marazzo', 'Quanto', 'Scorpio', 'Scorpio Classic', 'Scorpio N',
    'Thar', 'Thar Roxx', 'TUV300', 'Verito', 'XEV 9e', 'XUV 3XO', 'XUV300', 'XUV400', 'XUV500', 'XUV700', 'Xylo',
    // commercial
    'Bolero Camper', 'Bolero Maxx Pik-Up', 'Bolero Pickup', 'Furio', 'Imperio', 'Jeeto', 'Maxximo', 'Supro',
  ],
  Toyota: [
    'Camry', 'Corolla Altis', 'Etios', 'Etios Cross', 'Etios Liva', 'Fortuner', 'Fortuner Legender', 'Glanza', 'Hilux',
    'Innova', 'Innova Crysta', 'Innova Hycross', 'Land Cruiser', 'Qualis', 'Rumion', 'Urban Cruiser',
    'Urban Cruiser Hyryder', 'Urban Cruiser Taisor', 'Vellfire',
  ],
  Honda: ['Accord', 'Amaze', 'BR-V', 'Brio', 'City', 'Civic', 'CR-V', 'Elevate', 'Jazz', 'Mobilio', 'WR-V'],
  Kia: ['Carens', 'Carens Clavis', 'Carnival', 'EV6', 'Seltos', 'Sonet', 'Syros'],
  Renault: ['Captur', 'Duster', 'Kiger', 'Kwid', 'Lodgy', 'Pulse', 'Scala', 'Triber'],
  Nissan: ['Kicks', 'Magnite', 'Micra', 'Sunny', 'Terrano', 'X-Trail'],
  Datsun: ['GO', 'GO+', 'redi-GO'],
  Volkswagen: ['Ameo', 'Jetta', 'Passat', 'Polo', 'Taigun', 'Tiguan', 'Vento', 'Virtus'],
  Skoda: ['Fabia', 'Kodiaq', 'Kushaq', 'Kylaq', 'Laura', 'Octavia', 'Rapid', 'Slavia', 'Superb'],
  MG: ['Astor', 'Comet EV', 'Gloster', 'Hector', 'Hector Plus', 'Windsor EV', 'ZS EV'],
  Ford: ['Aspire', 'EcoSport', 'Endeavour', 'Fiesta', 'Figo', 'Figo Aspire', 'Freestyle', 'Ikon'],
  Chevrolet: ['Aveo', 'Beat', 'Captiva', 'Cruze', 'Enjoy', 'Optra', 'Sail', 'Spark', 'Tavera'],
  Jeep: ['Compass', 'Meridian', 'Wrangler'],
  Fiat: ['Linea', 'Palio', 'Punto'],
  Citroen: ['Basalt', 'C3', 'C3 Aircross', 'C5 Aircross', 'eC3'],
  BYD: ['Atto 3', 'eMAX 7', 'Seal', 'Sealion 7'],
  'Mercedes-Benz': ['A-Class', 'C-Class', 'E-Class', 'GLA', 'GLC', 'GLE', 'GLS', 'S-Class'],
  BMW: ['2 Series', '3 Series', '5 Series', '7 Series', 'X1', 'X3', 'X5', 'X7'],
  Audi: ['A4', 'A6', 'Q3', 'Q5', 'Q7'],
  Isuzu: ['D-Max', 'D-Max V-Cross', 'Hi-Lander', 'MU-X'],
  'Force Motors': ['Gurkha', 'Traveller', 'Trax', 'Trax Cruiser', 'Urbania'],
  // commercial-only makes
  'Ashok Leyland': ['Bada Dost', 'Boss', 'Dost', 'Ecomet', 'Partner'],
  Eicher: ['Pro 2049', 'Pro 2059', 'Pro 2095', 'Pro 2110', 'Pro 3015', 'Skyline'],
  BharatBenz: ['1015R', '1217C', '1415R'],
  'SML Isuzu': ['Samrat', 'Sartaj'],
  Piaggio: ['Ape', 'Ape Xtra', 'Porter 700'],
  Bajaj: ['Maxima', 'Maxima Cargo', 'RE'],
};

export interface Catalog {
  makes: string[];
  modelsByMake: Map<string, string[]>;
  makeOfModel: Map<string, string>; // lower-case model → make (only when the model name is unique)
}

const lc = (s: string) => s.trim().toLowerCase();

/** Built-in list plus "Make Model" strings remembered from past bills. */
export function buildCatalog(learned: string[] = []): Catalog {
  const modelsByMake = new Map<string, Set<string>>();
  for (const [make, models] of Object.entries(VEHICLE_CATALOG)) modelsByMake.set(make, new Set(models));
  for (const mm of learned) {
    const { make, model } = splitMakeModel(mm);
    if (!make) continue;
    if (!modelsByMake.has(make)) modelsByMake.set(make, new Set());
    if (model) modelsByMake.get(make)!.add(model);
  }
  const makeOfModel = new Map<string, string>();
  const clash = new Set<string>();
  for (const [make, models] of modelsByMake) {
    for (const m of models) {
      const k = lc(m);
      if (makeOfModel.has(k) && makeOfModel.get(k) !== make) clash.add(k);
      else makeOfModel.set(k, make);
    }
  }
  clash.forEach((k) => makeOfModel.delete(k));
  const sorted = new Map([...modelsByMake].map(([k, v]) => [k, [...v].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))]));
  return { makes: [...sorted.keys()].sort((a, b) => a.localeCompare(b)), modelsByMake: sorted, makeOfModel };
}

const KNOWN_MAKES = Object.keys(VEHICLE_CATALOG).sort((a, b) => b.length - a.length); // longest first

/** Short / common names people type for a make. */
export const MAKE_ALIASES: Record<string, string> = {
  maruti: 'Maruti Suzuki', suzuki: 'Maruti Suzuki', mercedes: 'Mercedes-Benz', benz: 'Mercedes-Benz',
  vw: 'Volkswagen', chevy: 'Chevrolet', force: 'Force Motors', leyland: 'Ashok Leyland', 'bharat benz': 'BharatBenz',
  mahindra: 'Mahindra', 'tata motors': 'Tata', 'mg motor': 'MG', citroën: 'Citroen', sml: 'SML Isuzu',
};

/** "maruti" → "Maruti Suzuki", "tata" → "Tata"; unknown makes are returned as typed. */
export function canonicalMake(s: string): string {
  const k = lc(s);
  if (!k) return '';
  return MAKE_ALIASES[k] ?? Object.keys(VEHICLE_CATALOG).find((m) => lc(m) === k) ?? s.trim();
}

/** "Maruti Suzuki Swift" → { make: 'Maruti Suzuki', model: 'Swift' }. Unknown make → first word is the make. */
export function splitMakeModel(s: string | null | undefined): { make: string; model: string } {
  const t = (s ?? '').trim().replace(/\s+/g, ' ');
  if (!t) return { make: '', model: '' };
  for (const make of KNOWN_MAKES) {
    if (lc(t) === lc(make)) return { make, model: '' };
    if (lc(t).startsWith(lc(make) + ' ')) return { make, model: t.slice(make.length + 1) };
  }
  // a bare known model, e.g. "Swift"
  for (const [make, models] of Object.entries(VEHICLE_CATALOG)) {
    const m = models.find((x) => lc(x) === lc(t));
    if (m) return { make, model: m };
  }
  // an alias as the first word(s), e.g. "Maruti Swift", "Mercedes C-Class"
  for (const [alias, make] of Object.entries(MAKE_ALIASES)) {
    if (lc(t) === alias) return { make, model: '' };
    if (lc(t).startsWith(alias + ' ')) return { make, model: t.slice(alias.length + 1) };
  }
  const i = t.indexOf(' ');
  return i < 0 ? { make: t, model: '' } : { make: t.slice(0, i), model: t.slice(i + 1) };
}

export const joinMakeModel = (make: string, model: string) => [make.trim(), model.trim()].filter(Boolean).join(' ');

/** Fix capitalisation to the catalogue's spelling when it matches ("swift" → "Swift"). */
export function canonical(value: string, options: string[]): string {
  const hit = options.find((o) => lc(o) === lc(value));
  return hit ?? value;
}
