import {
  decodeAdrKemlerCode,
  HAZMAT_SUBSTANCES,
  type HazmatSubstance,
} from '../data/hazmatData';

export interface BamAdrVariant {
  pg?: string;
  kem?: string;
  spec?: string;
  lq?: string;
  cat?: string;
  tunnel?: string;
  tankCode?: string;
}

export interface BamAdrEntry {
  un: string;
  name: string;
  alts: string[];
  cls: string;
  cc: string;
  pg: string;
  kem: string;
  allKems?: string[];
  labels: string[];
  lq: string;
  eq: string;
  cat: string;
  tunnel: string;
  tankVeh: string;
  tankCode: string;
  variants?: BamAdrVariant[];
}

export interface BamAdrDataset {
  source: string;
  sourceUrl: string;
  license: string;
  regulation: string;
  updatedAt: string;
  totalCount: number;
  entries: BamAdrEntry[];
}

export interface EnrichedHazmatSubstance extends HazmatSubstance {
  adrClassExact: string;
  allKemlerCodes: string[];
  hazardLabels: string[];
  limitedQuantity?: string;
  exceptedQuantity?: string;
  transportCategory?: string;
  tunnelCode?: string;
  tankVehicle?: string;
  tankCode?: string;
  variants?: BamAdrVariant[];
  bamSearchUrl: string;
  isCuratedDetailed: boolean;
  fromBamDataset: boolean;
}

const CURATED_BY_UN = new Map<string, HazmatSubstance>(
  HAZMAT_SUBSTANCES.map((s) => [s.unNumber.padStart(4, '0'), s])
);

const HAZARD_LABEL_TEXT: Record<string, string> = {
  '1': 'Explosiv (Kl. 1)',
  '1.4': 'Explosiv, geringe Gefahr (1.4)',
  '1.5': 'Sehr unempfindliche explosive Stoffe (1.5)',
  '1.6': 'Extrem unempfindliche Gegenstände (1.6)',
  '2.1': 'Entzündbare Gase (2.1)',
  '2.2': 'Nicht entzündbare, nicht giftige Gase (2.2)',
  '2.3': 'Giftige Gase (2.3)',
  '3': 'Entzündbare flüssige Stoffe (3)',
  '4.1': 'Entzündbare feste Stoffe (4.1)',
  '4.2': 'Selbstentzündliche Stoffe (4.2)',
  '4.3': 'Entzündbare Gase bei Wasserkontakt (4.3)',
  '5.1': 'Entzündend (oxidierend) wirkend (5.1)',
  '5.2': 'Organische Peroxide (5.2)',
  '6.1': 'Giftige Stoffe (6.1)',
  '6.2': 'Ansteckungsgefährliche Stoffe (6.2)',
  '7A': 'Radioaktiv Kat. I-Weiß (7A)',
  '7B': 'Radioaktiv Kat. II-Gelb (7B)',
  '7C': 'Radioaktiv Kat. III-Gelb (7C)',
  '7E': 'Spaltbare radioaktive Stoffe (7E)',
  '8': 'Ätzende Stoffe (8)',
  '9': 'Verschiedene gefährliche Stoffe (9)',
  '9A': 'Lithium- / Natrium-Ionen-Batterien (9A)',
};

export function describeHazardLabel(code: string): string {
  const clean = code.replace(/^\+/, '').trim();
  return HAZARD_LABEL_TEXT[clean] || `Gefahrzettel ${clean}`;
}

export function describeTunnelCode(code?: string): string | null {
  if (!code || code === '-' || code === '—') return null;
  const map: Record<string, string> = {
    'B/D': 'Tankbeförderung ab Tunnelkat. B gesperrt, sonst ab Kat. D',
    'B/E': 'Tankbeförderung ab Tunnelkat. B gesperrt, sonst ab Kat. E',
    'C/D': 'Tankbeförderung ab Tunnelkat. C gesperrt, sonst ab Kat. D',
    'C/E': 'Tankbeförderung ab Tunnelkat. C gesperrt, sonst ab Kat. E',
    'D/E': 'Tank- oder Schüttgutbeförderung ab Kat. D gesperrt, sonst ab Kat. E',
    'B': 'Durchfahrtsverbot für Tunnel der Kategorie B bis E',
    'C': 'Durchfahrtsverbot für Tunnel der Kategorie C bis E',
    'D': 'Durchfahrtsverbot für Tunnel der Kategorie D und E',
    'E': 'Durchfahrtsverbot für Tunnel der Kategorie E',
    'B1000C': 'Durchfahrtsverbot Kat. B (> 1000 kg NEM) bzw. Kat. C',
  };
  return map[code] || `ADR-Tunnelbeschränkungscode ${code}`;
}

export function buildBamSearchUrl(query: string): string {
  return `https://www.dgg.bam.de/dgginfo/search/query?value=${encodeURIComponent(
    query.trim()
  )}&results=all&lang=de`;
}

function formatReadableBamName(raw: string): string {
  // Keep readable mixed case if BAM supplied ALL CAPS while preserving abbreviations like N.A.G., UN, ADR, LPG
  const trimmed = raw.trim();
  if (!trimmed) return 'Unbenannter Gefahrgutstoff';
  const letters = trimmed.replace(/[^A-Za-zÄÖÜäöüß]/g, '');
  if (!letters) return trimmed;
  const upperCount = (letters.match(/[A-ZÄÖÜ]/g) || []).length;
  if (upperCount / letters.length < 0.72) return trimmed;

  const keepUpper = new Set(['N.A.G.', 'N.A.G', 'UN', 'ADR', 'LPG', 'CNG', 'LNG', 'CO2', 'PCB', 'PCT', 'TNT', 'RDX']);
  return trimmed
    .split(/(\s+|,|\/|-|\(|\))/)
    .map((token, idx) => {
      if (!token || /^(\s+|,|\/|-|\(|\))$/.test(token)) return token;
      if (keepUpper.has(token.toUpperCase())) return token.toUpperCase();
      if (/^[A-Z0-9]{1,3}$/.test(token) && idx > 0) return token;
      const lower = token.toLocaleLowerCase('de-DE');
      if (
        idx > 0 &&
        ['oder', 'und', 'mit', 'in', 'aus', 'von', 'für', 'als', 'bei', 'bis', 'höchstens', 'mindestens', 'mehr', 'weniger', 'wasserfrei', 'flüssig', 'fest', 'lösung', 'gemisch', 'trocken', 'angefeuchtet', 'stabilisiert', 'erwärmt'].includes(lower)
      ) {
        return lower;
      }
      return lower.charAt(0).toLocaleUpperCase('de-DE') + lower.slice(1);
    })
    .join('');
}

function inferState(entry: BamAdrEntry): string {
  const cls = entry.cls;
  const nameUpper = entry.name.toUpperCase();
  const cc = entry.cc.toUpperCase();
  const kem = entry.kem.toUpperCase();

  if (cls === '2') {
    if (kem.startsWith('22') || cc.startsWith('3')) return 'Tiefgekühlt verflüssigtes Gas';
    if (cc.startsWith('2')) return 'Verflüssigtes Gas unter Druck';
    if (cc.startsWith('4')) return 'Unter Druck gelöstes Gas';
    if (cc.startsWith('5')) return 'Druckgaspackung / Aerosol';
    return 'Gas unter Druck';
  }
  if (cls === '3') return 'Flüssig (entzündbar)';
  if (cls === '1') return 'Explosiver Stoff / Gegenstand';
  if (cls === '7') return 'Radioaktiver Stoff / Strahler';
  if (nameUpper.includes('BATTERIE') || cc === 'M4') return 'Batterie / Energiespeicher';
  if (nameUpper.includes('FLÜSSIG') || nameUpper.includes('LÖSUNG') || nameUpper.includes('SÄURE') || nameUpper.includes('LAUGE')) {
    return 'Flüssig / Lösung';
  }
  if (nameUpper.includes('FEST') || nameUpper.includes('PULVER') || nameUpper.includes('GRANULAT') || cls.startsWith('4.')) {
    return 'Feststoff / Pulver';
  }
  if (kem === '99' || cc.startsWith('M9') || cc.startsWith('M10')) {
    return 'Erwärmter Stoff (heiß)';
  }
  if (cls === '8') return cc.endsWith('2') || cc.endsWith('4') || cc.endsWith('6') || cc.endsWith('8') ? 'Feststoff (ätzend)' : 'Flüssig / ätzend';
  return 'Gefahrgut (ADR-Transportzustand beachten)';
}

function buildDefensiveProfileForBamEntry(entry: BamAdrEntry): EnrichedHazmatSubstance {
  const primaryClass = entry.cls.split('.')[0] || '9';
  const kem = entry.kem || '';
  const kemUpper = kem.toUpperCase();
  const cc = (entry.cc || '').toUpperCase();
  const labels = entry.labels || [];
  const nameUpper = entry.name.toUpperCase();

  const decoded = kem ? decodeAdrKemlerCode(kem) : null;
  const waterReactive =
    kemUpper.startsWith('X') ||
    entry.cls === '4.3' ||
    labels.includes('4.3') ||
    cc.startsWith('W');
  const isFlammable =
    entry.cls === '3' ||
    entry.cls === '4.1' ||
    entry.cls === '4.2' ||
    labels.includes('2.1') ||
    labels.includes('3') ||
    labels.includes('4.1') ||
    cc.includes('F') ||
    kemUpper.includes('3');
  const isToxic =
    entry.cls === '6.1' ||
    labels.includes('2.3') ||
    labels.includes('6.1') ||
    cc.includes('T') ||
    kemUpper.includes('6');
  const isInfectious = entry.cls === '6.2' || labels.includes('6.2');
  const isCorrosive =
    entry.cls === '8' ||
    labels.includes('8') ||
    cc.includes('C') ||
    kemUpper.includes('8');
  const isOxidizer =
    entry.cls === '5.1' ||
    entry.cls === '5.2' ||
    labels.includes('5.1') ||
    labels.includes('5.2') ||
    cc.includes('O') ||
    kemUpper.includes('5');
  const isCryogenic = entry.cls === '2' && (kemUpper.startsWith('22') || cc.startsWith('3'));
  const isBattery =
    entry.un === '3480' ||
    entry.un === '3481' ||
    entry.un === '3090' ||
    entry.un === '3091' ||
    entry.un === '3551' ||
    entry.un === '3552' ||
    cc === 'M4' ||
    labels.includes('9A') ||
    nameUpper.includes('BATTERIE');
  const isHot = kemUpper === '99' || cc === 'M9' || cc === 'M10' || nameUpper.includes('ERWÄRMT');
  const isHighPackingGroup = entry.pg.split('/').map((s) => s.trim()).includes('I');

  // --- HAZARDS ---
  const hazards: string[] = [];
  if (waterReactive) {
    hazards.push(
      'WASSERREAKTIV (KEIN WASSER!): Heftige Reaktion mit Wasser unter Bildung entzündbarer, ätzender oder giftiger Gase.'
    );
  }
  if (decoded?.summary) {
    hazards.push(`ADR-Gefahrnummer ${decoded.normalized}: ${decoded.summary}.`);
  }
  if (labels.length > 0) {
    hazards.push(
      `Gefahrzettel nach BAM/ADR: ${labels.map(describeHazardLabel).join(' · ')}.`
    );
  }
  if (entry.cls === '1') {
    hazards.push('Explosions-, Splitter- und Druckwellengefahr bei Brand, Schlag, Reibung oder Erwärmung.');
  }
  if (entry.cls === '2') {
    hazards.push('Druckgasbehälter können bei Wärmeeinwirkung bersten (Trümmerflug / BLEVE-Gefahr).');
    if (isCryogenic) {
      hazards.push('Tiefkaltes verflüssigtes Gas: Schwere Kälteverbrennungen und rasche Verdrängung von Luftsauerstoff.');
    }
  }
  if (isFlammable && entry.cls !== '1') {
    hazards.push('Brand- und Explosionsgefahr; Dämpfe oder Gase können mit Luft zündfähige Gemische bilden.');
  }
  if (isToxic) {
    hazards.push('Gesundheits- und Vergiftungsgefahr durch Einatmen, Verschlucken oder Hautkontakt.');
  }
  if (isInfectious) {
    hazards.push('Biologische Infektionsgefahr bei beschädigter Verpackung oder direktem Kontakt.');
  }
  if (isCorrosive) {
    hazards.push('Verätzungsgefahr für Haut, Augen und Atemwege; kann Metalle angreifen.');
  }
  if (isOxidizer) {
    hazards.push('Brandfördernde Wirkung: Kann brennbare Materialien heftig entzünden und Brände massiv anfachen.');
  }
  if (entry.cls === '7') {
    hazards.push('Ionisierende Strahlung und mögliche Kontaminationsgefahr bei beschädigter Abschirmung.');
  }
  if (isBattery) {
    hazards.push('Gefahr des thermischen Durchgehens (Thermal Runaway) und erneuter Rückzündung auch Stunden nach dem Löschen.');
  }
  if (isHot) {
    hazards.push('Schwere thermische Verbrennungsgefahr durch erhöhte Transporttemperatur; Wasserkontakt kann zu Siedeverzug führen.');
  }
  if (hazards.length === 0) {
    hazards.push('Transportgefahrgut nach ADR: Umwelt-, Gesundheits- und Sachgefährdung bei Freisetzung möglich.');
  }

  // --- PPE ---
  let ppe = 'Vollständige Feuerschutzkleidung + umluftunabhängiger Atemschutz (PA)';
  if (entry.cls === '7') {
    ppe = 'Feuerschutzkleidung + PA (Inkorporationsschutz), Kontaminationsschutzanzug, Dosisleistungsmessgerät & ABC-Erkunder anfordern';
  } else if (isInfectious) {
    ppe = 'Infektionsschutzkleidung (mind. Typ 3B/4B), FFP3-Maske bzw. PA, doppelte Schutzhandschuhe & Gesichtsschutz';
  } else if (isToxic && (entry.cls === '2' || isHighPackingGroup || isCorrosive)) {
    ppe = 'Chemikalienschutzanzug (CSA Typ 1a gasdicht) + umluftunabhängiger Atemschutz (PA) + Mehrgasmessgerät';
  } else if (isToxic || isCorrosive) {
    ppe = 'Umluftunabhängiger Atemschutz (PA) + Chemikalienschutzanzug (CSA Typ 1a oder säure-/chemikalienfester Schutzanzug nach Lage)';
  } else if (isCryogenic) {
    ppe = 'Feuerschutzkleidung + PA, Kälteschutzhandschuhe, Gesichtsschutz und O₂-Messgerät';
  } else if (isFlammable) {
    ppe = 'Vollständige Feuerschutzkleidung + PA, Ex-Warnmessgerät und funkenarmes Werkzeug';
  } else if (isBattery || isHot) {
    ppe = 'Vollständige Feuerschutzkleidung + PA + Wärmebildkamera zur Temperaturüberwachung';
  }

  // --- SAFETY RADIUS ---
  let safetyRadius = 'Mind. 50 m Gefahrenbereich absperren (mit dem Wind annähern)';
  if (entry.cls === '1') {
    safetyRadius = 'Mind. 100 m – 300 m großräumig absperren und deckungsreiche Aufstellung wählen (bei Brand sofort räumen)';
  } else if (entry.cls === '2' && isToxic) {
    safetyRadius = 'Mind. 100 m (in Windrichtung deutlich weiter ausdehnen, Bevölkerung warnen & Fenster schließen lassen)';
  } else if (entry.cls === '2' || isToxic || isHighPackingGroup || waterReactive || entry.cls === '5.2') {
    safetyRadius = 'Mind. 50 m – 100 m absperren, mit dem Wind annähern und angrenzende Bereiche laufend freimessen';
  } else if (entry.cls === '7') {
    safetyRadius = 'Mind. 50 m absperren · 3A-Regel beachten (Abstand halten, Aufenthaltszeit minimieren, Abschirmung nutzen)';
  } else if (entry.cls === '9' && !isBattery && !isHot) {
    safetyRadius = 'Mind. 30 m – 50 m absperren, Gewässerschutz und Kanalisationssicherung einleiten';
  }

  // --- FIREFIGHTING ---
  const firefighting: string[] = [];
  if (waterReactive) {
    firefighting.push('KEIN WASSER und KEINEN SCHAUM einsetzen! Nur Metallbrandpulver (Brandklasse D), trockenen Sand oder trockenes Löschpulver verwenden.');
    firefighting.push('Benachbarte Objekte nur dann vorsichtig schützen, wenn kein Löschwasser an den Stoff gelangen kann.');
  } else if (entry.cls === '1') {
    firefighting.push('Bei brennender Ladung der Klasse 1 keinen direkten Löschangriff im Nahbereich durchführen – sofortigen Rückzug in Deckung anordnen.');
    firefighting.push('Nur bei Entstehungsbrand im Umfeld (z. B. Fahrzeugreifen) frühzeitig aus sicherer Deckung mit viel Wasser kühlen.');
  } else if (entry.cls === '2') {
    firefighting.push('Ausströmendes brennendes Gas NICHT ablöschen, solange die Leckage nicht sicher abgeschiebert werden kann (Explosionsgefahr unverbrannter Gaswolken).');
    firefighting.push('Druckbehälter aus sicherer Deckung intensiv mit Wasser (Sprühstrahl / Werfer) kühlen.');
  } else if (entry.cls === '3') {
    firefighting.push('Löschmittel: Alkoholbeständiger Schaum (AFFF-AR), Löschpulver oder CO₂ (keinen Vollstrahl in brennende Flüssigkeiten).');
    firefighting.push('Gefährdete Tanks und Behälter aus Deckung kühlen und Löschwasser-Rückhaltung sicherstellen.');
  } else if (isOxidizer) {
    firefighting.push('Mit großen Mengen Wasser (Sprühstrahl) aus sicherer Deckung kühlen und ablöschen – CO₂/Pulver sind bei starken Oxidationsmitteln oft unwirksam.');
    firefighting.push('Kontakt mit brennbaren Flüssigkeiten, Ölen oder Holz unbedingt verhindern.');
  } else if (isBattery) {
    firefighting.push('Mit großen Mengen Wasser nachhaltig kühlen und Temperatur per Wärmebildkamera kontrollieren.');
    firefighting.push('Beschädigte Akkus ggf. in geeigneten Quarantäne-/Löschwasserbehälter überführen und Rückzündungsgefahr beachten.');
  } else if (isHot) {
    firefighting.push('Schaum, Löschpulver oder CO₂ verwenden; KEINEN Wasser-Vollstrahl auf heiße Massen richten (Siedeverzug!).');
  } else if (entry.cls === '7') {
    firefighting.push('Umgebungsbrände mit geeigneten Mitteln (Wassernebel, Pulver, CO₂) unter konsequentem Atemschutz bekämpfen; Löschwasser auffangen.');
  } else {
    firefighting.push('Löschmittel auf den Umgebungsbrand abstimmen (Sprühstrahl, Schaum, Pulver oder CO₂) und Löschwasser zurückhalten.');
    firefighting.push('Gefährdete Gebinde aus sicherer Distanz kühlen und Rauchgase strikt meiden.');
  }
  firefighting.push('Kontaminiertes Löschwasser eindämmen und nicht in Kanalisation oder Gewässer gelangen lassen.');

  // --- LEAKAGE ACTIONS ---
  const leakageActions: string[] = [];
  if (isFlammable) {
    leakageActions.push('Alle Zündquellen sofort beseitigen, nicht rauchen, Motoren abstellen und Ex-Bereich kontinuierlich überwachen.');
  }
  if (waterReactive) {
    leakageActions.push('Ausgetretenen Stoff strikt trocken halten (vor Regen/Nässe abdecken) und nur mit trockenem Sand/Spezialbindemittel abdecken.');
  } else if (entry.cls === '2') {
    leakageActions.push('Mit dem Wind annähern, tiefliegende Bereiche (Keller, Schächte, Senken) räumen und Gasausbreitung messtechnisch überwachen.');
    if (isToxic || isCorrosive) {
      leakageActions.push('Gas- bzw. Dampfwolke ggf. gezielt mit Wassersprühstrahl/Hydroschild niederschlagen (Niederschlagswasser auffangen).');
    }
  } else if (entry.cls === '7') {
    leakageActions.push('Unbeschädigte Abschirmbehälter nicht öffnen, Gefahrenbereich kennzeichnen und sofort Strahlenschutz-Fachkräfte / ABC-Zug hinzuziehen.');
  } else {
    leakageActions.push('Kanalisation, Gullys und Oberflächengewässer unverzüglich mit Dichtkissen oder Bindemittel-Wällen schützen.');
    leakageActions.push('Ausgetretenes Material mit geeignetem Chemikalien-/Universalbindemittel eindämmen und in beständige Auffangbehälter sichern.');
  }
  leakageActions.push('Ladepapiere / Beförderungspapier sichern, Fachberater Chemie (TUIS) bzw. ABC-Zug bei größeren Mengen frühzeitig nachfordern.');

  // --- FIRST AID ---
  const firstAid: string[] = [
    'Eigenschutz vor Fremdschutz: Betroffene nur mit geeigneter Schutzausrüstung aus dem Gefahrenbereich retten.',
  ];
  if (waterReactive) {
    firstAid.push('Bei Hautkontakt mit wasserreaktiven Feststoffen Substanz ZUERST trocken abbürsten, danach erst reichlich mit Wasser spülen.');
  } else if (isCorrosive) {
    firstAid.push('Kontaminierte Kleidung sofort entfernen und betroffene Haut-/Augenpartien mindestens 15 Minuten mit reichlich klarem Wasser spülen.');
  } else if (isCryogenic) {
    firstAid.push('Bei Kälteverbrennungen festgefrorene Kleidung nicht abreißen, betroffene Stellen vorsichtig steril abdecken und klinisch behandeln.');
  } else if (isHot) {
    firstAid.push('Bei Verbrennungen anhaftende heiße Massen nicht abziehen, mit kühlem Wasser kühlen und steril abdecken.');
  } else {
    firstAid.push('Betroffene an die frische Luft bringen, kontaminierte Kleidung ablegen und bei Bedarf Sauerstoffgabe durch den Rettungsdienst einleiten.');
  }
  firstAid.push(
    `Rettungsdienst & Notarzt unter Angabe von UN ${entry.un} (${formatReadableBamName(entry.name)}) informieren; ggf. Giftinformationszentrum einbinden.`
  );

  // --- DECON ---
  let decon = 'Dekon-Stufe I (Not-Dekontamination / Hygiene an der Einsatzstelle) einrichten, kontaminierte PSA getrennt verpacken.';
  if (isToxic || isCorrosive || isInfectious || entry.cls === '7') {
    decon = 'Dekon-Platz nach FwDV 500 (Stufe II / III mit Schwarz-Weiß-Trennung) zwingend vor dem Vorgehen aufbauen; Waschwasser vollständig auffangen.';
  } else if (waterReactive) {
    decon = 'Trocken-Dekontamination durchführen (abbürsten/absaugen) – KEIN Wasser auf anhaftende Stoffreste an CSA/PSA bringen!';
  }

  const displayName = formatReadableBamName(entry.name);
  const synonyms = Array.from(
    new Set(
      [
        entry.name,
        ...entry.alts,
        entry.cc ? `Code ${entry.cc}` : '',
        entry.tunnel ? `Tunnel ${entry.tunnel}` : '',
      ]
        .map((s) => s.trim())
        .filter((s) => s && s.toLowerCase() !== displayName.toLowerCase())
    )
  ).slice(0, 8);

  return {
    unNumber: entry.un,
    kemlerCode: kem || '—',
    adrClass: primaryClass,
    adrClassExact: entry.cls || primaryClass,
    classificationCode: entry.cc || '—',
    packingGroup: entry.pg || '—',
    name: displayName,
    synonyms,
    state: inferState(entry),
    waterReactive,
    hazards,
    ppe,
    safetyRadius,
    firefighting,
    leakageActions,
    firstAid,
    decon,
    allKemlerCodes: entry.allKems && entry.allKems.length > 0 ? entry.allKems : kem ? [kem] : [],
    hazardLabels: labels,
    limitedQuantity: entry.lq || undefined,
    exceptedQuantity: entry.eq || undefined,
    transportCategory: entry.cat || undefined,
    tunnelCode: entry.tunnel || undefined,
    tankVehicle: entry.tankVeh || undefined,
    tankCode: entry.tankCode || undefined,
    variants: entry.variants,
    bamSearchUrl: buildBamSearchUrl(entry.un),
    isCuratedDetailed: false,
    fromBamDataset: true,
  };
}

export function mergeBamDatasetWithCurated(bamEntries: BamAdrEntry[]): EnrichedHazmatSubstance[] {
  const merged: EnrichedHazmatSubstance[] = [];
  const seenUns = new Set<string>();

  for (const bam of bamEntries) {
    const un = bam.un.padStart(4, '0');
    seenUns.add(un);
    const curated = CURATED_BY_UN.get(un);

    if (curated) {
      const mergedSynonyms = Array.from(
        new Set([
          ...curated.synonyms,
          bam.name,
          ...bam.alts,
        ].filter((s) => s && s.toLowerCase() !== curated.name.toLowerCase()))
      );
      const allKems = Array.from(
        new Set([
          curated.kemlerCode,
          ...(bam.allKems || []),
          bam.kem,
        ].filter((k) => k && k !== '—'))
      );

      merged.push({
        ...curated,
        adrClassExact: bam.cls || curated.adrClass,
        classificationCode: bam.cc || curated.classificationCode,
        packingGroup: bam.pg && bam.pg !== '—' ? bam.pg : curated.packingGroup,
        synonyms: mergedSynonyms,
        allKemlerCodes: allKems,
        hazardLabels: bam.labels || [],
        limitedQuantity: bam.lq || undefined,
        exceptedQuantity: bam.eq || undefined,
        transportCategory: bam.cat || undefined,
        tunnelCode: bam.tunnel || undefined,
        tankVehicle: bam.tankVeh || undefined,
        tankCode: bam.tankCode || undefined,
        variants: bam.variants,
        bamSearchUrl: buildBamSearchUrl(un),
        isCuratedDetailed: true,
        fromBamDataset: true,
      });
    } else {
      merged.push(buildDefensiveProfileForBamEntry(bam));
    }
  }

  // Ensure any curated item not found in BAM file still appears
  for (const curated of HAZMAT_SUBSTANCES) {
    const un = curated.unNumber.padStart(4, '0');
    if (seenUns.has(un)) continue;
    merged.push({
      ...curated,
      adrClassExact: curated.adrClass,
      allKemlerCodes: curated.kemlerCode && curated.kemlerCode !== '—' ? [curated.kemlerCode] : [],
      hazardLabels: [curated.adrClass],
      bamSearchUrl: buildBamSearchUrl(un),
      isCuratedDetailed: true,
      fromBamDataset: false,
    });
  }

  return merged;
}

export function getFallbackCuratedSubstances(): EnrichedHazmatSubstance[] {
  return HAZMAT_SUBSTANCES.map((curated) => ({
    ...curated,
    adrClassExact: curated.adrClass,
    allKemlerCodes: curated.kemlerCode && curated.kemlerCode !== '—' ? [curated.kemlerCode] : [],
    hazardLabels: [curated.adrClass],
    bamSearchUrl: buildBamSearchUrl(curated.unNumber),
    isCuratedDetailed: true,
    fromBamDataset: false,
  }));
}
