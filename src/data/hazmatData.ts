export interface AdrClassInfo {
  id: string;
  label: string;
  shortTitle: string;
  description: string;
  badgeBg: string;
  badgeText: string;
  defaultPpe: string;
  defaultRadius: string;
}

export interface HazmatSubstance {
  unNumber: string;
  kemlerCode: string;
  adrClass: string;
  classificationCode: string;
  packingGroup: string;
  name: string;
  synonyms: string[];
  state: string;
  waterReactive?: boolean;
  hazards: string[];
  ppe: string;
  safetyRadius: string;
  firefighting: string[];
  leakageActions: string[];
  firstAid: string[];
  decon: string;
}

export interface DecodedKemlerResult {
  raw: string;
  normalized: string;
  waterReactive: boolean;
  primaryClass: string;
  summary: string;
  details: string[];
  recommendedPpe: string;
  recommendedRadius: string;
}

export const ADR_CLASSES: AdrClassInfo[] = [
  {
    id: '1',
    label: 'Klasse 1',
    shortTitle: 'Explosive Stoffe & Gegenstände',
    description: 'Pyrotechnische Gegenstände, Airbags, Gurtstraffer, Munition im gewerblichen Transport.',
    badgeBg: 'bg-orange-500/20 border-orange-500/50',
    badgeText: 'text-orange-300',
    defaultPpe: 'Vollständige Feuerschutzkleidung + PA, maximale Deckung nutzen',
    defaultRadius: 'Mind. 100 m – 300 m (bei Brandgefahr großräumig evakuieren)',
  },
  {
    id: '2',
    label: 'Klasse 2',
    shortTitle: 'Gase',
    description: 'Entzündbare (2.1), nicht entzündbare/nicht giftige (2.2) sowie giftige Gase (2.3) und Druckgasbehälter.',
    badgeBg: 'bg-emerald-500/20 border-emerald-500/50',
    badgeText: 'text-emerald-300',
    defaultPpe: 'Einsatzschutzkleidung + umluftunabhängiger Atemschutz (PA), Mehrgasmessgerät; bei giftigen Gasen CSA Typ 1a',
    defaultRadius: 'Mind. 50 m – 100 m (mit dem Wind annähern, Zündquellen entfernen)',
  },
  {
    id: '3',
    label: 'Klasse 3',
    shortTitle: 'Entzündbare flüssige Stoffe',
    description: 'Kraftstoffe (Diesel, Benzin, Kerosin), Alkohole, Lösungsmittel, Lacke und Harze.',
    badgeBg: 'bg-red-500/20 border-red-500/50',
    badgeText: 'text-red-300',
    defaultPpe: 'Feuerschutzkleidung + PA, Ex-Warnmessgerät, funkenarmes Werkzeug',
    defaultRadius: 'Mind. 50 m (Dämpfe sind meist schwerer als Luft – Kanalisation/Senken sichern)',
  },
  {
    id: '4',
    label: 'Klasse 4',
    shortTitle: 'Entzündbare feste / selbstentzündliche Stoffe',
    description: 'Entzündbare Feststoffe (4.1), selbstentzündliche Stoffe (4.2) und Stoffe mit gefährlicher Wasserreaktion (4.3).',
    badgeBg: 'bg-rose-500/20 border-rose-500/50',
    badgeText: 'text-rose-300',
    defaultPpe: 'Feuerschutzkleidung + PA; bei 4.3 strikt trocken arbeiten',
    defaultRadius: 'Mind. 50 m – 100 m (mit dem Wind arbeiten)',
  },
  {
    id: '5',
    label: 'Klasse 5',
    shortTitle: 'Entzündend (oxidierend) wirkende Stoffe',
    description: 'Oxidationsmittel (5.1) und organische Peroxide (5.2), die Brände stark anfachen können.',
    badgeBg: 'bg-amber-500/20 border-amber-500/50',
    badgeText: 'text-amber-300',
    defaultPpe: 'Feuerschutzkleidung + PA, ggf. Chemikalienschutzanzug bei flüssigen Oxidationsmitteln',
    defaultRadius: 'Mind. 50 m – 100 m (Kontakt mit brennbaren Stoffen/Ölen verhindern)',
  },
  {
    id: '6',
    label: 'Klasse 6',
    shortTitle: 'Giftige & ansteckungsgefährliche Stoffe',
    description: 'Gesundheitsschädliche/giftige Industriechemikalien (6.1) sowie klinische/medizinische Abfälle (6.2).',
    badgeBg: 'bg-purple-500/20 border-purple-500/50',
    badgeText: 'text-purple-300',
    defaultPpe: 'Umluftunabhängiger Atemschutz (PA) + Chemikalienschutzanzug (CSA) bzw. Infektionsschutz nach FwDV 500',
    defaultRadius: 'Mind. 50 m – 100 m, strikte Schwarz-Weiß-Trennung & Dekon-Platz einrichten',
  },
  {
    id: '7',
    label: 'Klasse 7',
    shortTitle: 'Radioaktive Stoffe',
    description: 'Medizinische oder messtechnische Strahler in geschlossenen Transportbehältern.',
    badgeBg: 'bg-yellow-500/20 border-yellow-500/50',
    badgeText: 'text-yellow-300',
    defaultPpe: 'Feuerschutzkleidung + PA (Inkorporationsschutz), Dosisleistungsmessgerät & ABC-Erkunder anfordern',
    defaultRadius: 'Mind. 50 m, Abstand halten, Aufenthaltszeit minimieren, Abschirmung nutzen (3A-Regel)',
  },
  {
    id: '8',
    label: 'Klasse 8',
    shortTitle: 'Ätzende Stoffe',
    description: 'Säuren und Laugen (z. B. Salzsäure, Schwefelsäure, Natronlauge, Batteriesäure).',
    badgeBg: 'bg-slate-200/15 border-slate-400/50',
    badgeText: 'text-slate-200',
    defaultPpe: 'Umluftunabhängiger Atemschutz (PA) + Chemikalienschutzanzug (CSA Typ 1a) bzw. säurefeste Schutzkleidung',
    defaultRadius: 'Mind. 50 m (Dämpfe/Nebel beachten, Kanalisation abdichten, Dekon-Stufe II/III)',
  },
  {
    id: '9',
    label: 'Klasse 9',
    shortTitle: 'Verschiedene gefährliche Stoffe & Gegenstände',
    description: 'Lithium-Ionen-Batterien, Trockeneis, heißes Bitumen, umweltgefährdende Transportgüter.',
    badgeBg: 'bg-sky-500/20 border-sky-500/50',
    badgeText: 'text-sky-300',
    defaultPpe: 'Feuerschutzkleidung + PA, Wärmebildkamera (besonders bei Akkus/heißen Stoffen)',
    defaultRadius: 'Mind. 30 m – 50 m (Umwelt- & Gewässerschutz sicherstellen)',
  },
];

const KEMLER_PRIMARY_MEANING: Record<string, string> = {
  '2': 'Entweichen von Gas durch Druck oder chemische Reaktion',
  '3': 'Entzündbarkeit flüssiger Stoffe (Dämpfe) und Gase oder selbsterhitzungsfähiger flüssiger Stoff',
  '4': 'Entzündbarkeit fester Stoffe oder selbsterhitzungsfähiger fester Stoff',
  '5': 'Oxidierende (brandfördernde) Wirkung',
  '6': 'Giftigkeit oder Ansteckungsgefahr',
  '7': 'Radioaktivität',
  '8': 'Ätzwirkung',
  '9': 'Gefahr einer spontanen heftigen Reaktion / sonstige Gefahr (Umwelt, Hitze, Batterien)',
};

const KEMLER_SECONDARY_MEANING: Record<string, string> = {
  '0': 'Keine besondere Zusatzgefahr',
  '2': 'Entweichen von Gas',
  '3': 'Entzündbarkeit',
  '5': 'Oxidierende (brandfördernde) Wirkung',
  '6': 'Giftigkeit',
  '8': 'Ätzwirkung',
  '9': 'Gefahr einer spontanen heftigen Reaktion',
};

const KEMLER_SPECIAL_CODES: Record<string, string> = {
  '20': 'Erstickendes Gas oder Gas ohne Zusatzgefahr',
  '22': 'Tiefgekühlt verflüssigtes Gas, erstickend (Erfrierungs- & Erstickungsgefahr)',
  '223': 'Tiefgekühlt verflüssigtes Gas, entzündbar',
  '225': 'Tiefgekühlt verflüssigtes Gas, oxidierend (brandfördernd)',
  '23': 'Entzündbares Gas (Explosionsgefahr mit Luft)',
  '239': 'Entzündbares Gas, kann spontan zu einer heftigen Reaktion führen',
  '25': 'Oxidierendes (brandförderndes) Gas',
  '26': 'Giftiges Gas',
  '263': 'Giftiges Gas, entzündbar',
  '265': 'Giftiges Gas, oxidierend',
  '268': 'Giftiges Gas, ätzend',
  '30': 'Entzündbarer flüssiger Stoff (Flammpunkt 23 °C bis 60 °C) oder erwärmter brennbarer Stoff',
  '33': 'Leicht entzündbarer flüssiger Stoff (Flammpunkt unter 23 °C)',
  '333': 'Pyrophorer (selbstentzündlicher) flüssiger Stoff',
  'X333': 'Pyrophorer flüssiger Stoff, reagiert gefährlich mit Wasser – KEIN WASSER!',
  '336': 'Leicht entzündbarer flüssiger Stoff, giftig',
  '338': 'Leicht entzündbarer flüssiger Stoff, ätzend',
  'X338': 'Leicht entzündbarer, ätzender Stoff, reagiert gefährlich mit Wasser – KEIN WASSER!',
  '36': 'Entzündbarer flüssiger Stoff, schwach giftig',
  '38': 'Entzündbarer flüssiger Stoff, schwach ätzend',
  '40': 'Entzündbarer fester Stoff oder selbsterhitzungsfähiger Stoff',
  '423': 'Fester Stoff, der mit Wasser entzündbare Gase bildet',
  'X423': 'Fester Stoff, der gefährlich mit Wasser reagiert und entzündbare Gase bildet – KEIN WASSER!',
  '44': 'Entzündbarer fester Stoff in geschmolzenem Zustand bei erhöhter Temperatur',
  '50': 'Oxidierender (brandfördernder) Stoff',
  '539': 'Entzündbares organisches Peroxid',
  '55': 'Stark oxidierender (brandfördernder) Stoff',
  '58': 'Oxidierender Stoff, ätzend',
  '60': 'Giftiger oder schwach giftiger Stoff',
  '606': 'Ansteckungsgefährlicher Stoff',
  '63': 'Giftiger Stoff, entzündbar',
  '66': 'Sehr giftiger Stoff',
  '68': 'Giftiger Stoff, ätzend',
  '70': 'Radioaktiver Stoff',
  '80': 'Ätzender oder schwach ätzender Stoff',
  'X80': 'Ätzender Stoff, reagiert gefährlich mit Wasser – KEIN WASSER!',
  '83': 'Ätzender Stoff, entzündbar',
  '85': 'Ätzender Stoff, oxidierend',
  '86': 'Ätzender Stoff, giftig',
  '88': 'Stark ätzender Stoff',
  'X88': 'Stark ätzender Stoff, reagiert gefährlich mit Wasser – KEIN WASSER!',
  '90': 'Umweltgefährdender Stoff oder verschiedene gefährliche Stoffe',
  '99': 'Verschiedene gefährliche Stoffe in erwärmtem Zustand (Verbrennungsgefahr!)',
};

export function decodeAdrKemlerCode(input: string): DecodedKemlerResult | null {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (!/^X?[2-9][0-9]{1,2}$/.test(cleaned)) return null;

  const waterReactive = cleaned.startsWith('X');
  const digits = waterReactive ? cleaned.slice(1) : cleaned;
  const first = digits[0];
  const rest = digits.slice(1);
  const details: string[] = [];

  if (waterReactive) {
    details.push('X vorangestellt: Stoff reagiert gefährlich mit Wasser! Löschwasser / Wasserzutritt strikt vermeiden.');
  }

  if (KEMLER_SPECIAL_CODES[cleaned]) {
    details.push(`Bedeutung nach ADR: ${KEMLER_SPECIAL_CODES[cleaned]}`);
  } else {
    if (KEMLER_PRIMARY_MEANING[first]) {
      details.push(`1. Ziffer (${first}): ${KEMLER_PRIMARY_MEANING[first]}`);
    }
    if (digits.length >= 2 && digits[0] === digits[1]) {
      details.push(`Doppelziffer (${digits[0]}${digits[1]}): Erhöhte / verstärkte Hauptgefahr!`);
      if (digits[2] && KEMLER_SECONDARY_MEANING[digits[2]]) {
        details.push(`3. Ziffer (${digits[2]}): ${KEMLER_SECONDARY_MEANING[digits[2]]}`);
      }
    } else {
      for (let i = 0; i < rest.length; i += 1) {
        const d = rest[i];
        if (KEMLER_SECONDARY_MEANING[d]) {
          details.push(`${i + 2}. Ziffer (${d}): ${KEMLER_SECONDARY_MEANING[d]}`);
        }
      }
    }
  }

  const classInfo = ADR_CLASSES.find((c) => c.id === first);
  const needsCsa = first === '6' || first === '8' || rest.includes('6') || rest.includes('8');

  return {
    raw: input.trim(),
    normalized: cleaned,
    waterReactive,
    primaryClass: first,
    summary: KEMLER_SPECIAL_CODES[cleaned] || KEMLER_PRIMARY_MEANING[first] || 'Gefahrgut nach ADR',
    details,
    recommendedPpe: needsCsa
      ? 'Umluftunabhängiger Atemschutz (PA) + Chemikalienschutzanzug (CSA Typ 1a), Dekon-Platz einrichten'
      : classInfo?.defaultPpe || 'Vollständige Feuerschutzkleidung + umluftunabhängiger Atemschutz (PA)',
    recommendedRadius: classInfo?.defaultRadius || 'Mind. 50 m absperren, mit dem Wind annähern',
  };
}

export const HAZMAT_SUBSTANCES: HazmatSubstance[] = [
  // --- KLASSE 3: KRAFTSTOFFE & ENTZÜNDBARE FLÜSSIGKEITEN ---
  {
    unNumber: '1202',
    kemlerCode: '30',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'III',
    name: 'Dieselkraftstoff / Heizöl leicht',
    synonyms: ['Diesel', 'Heizöl', 'Gasöl', 'DK', 'HEL'],
    state: 'Flüssig',
    hazards: [
      'Entzündbare Flüssigkeit (Flammpunkt > 55 °C), bei Erwärmung Bildung zündfähiger Dämpfe.',
      'Stark wassergefährdend (WGK 2) – hohe Gefahr für Kanalisation, Erdreich und Grundwasser.',
      'Rutschgefahr auf Fahrbahnen durch ausgelaufenen Kraftstoff.',
    ],
    ppe: 'Einsatzschutzkleidung, bei Brand/Nebel umluftunabhängiger Atemschutz (PA), flüssigkeitsdichte Schutzhandschuhe.',
    safetyRadius: 'Mind. 30 m – 50 m absperren, Zündquellen im Gefahrenbereich beseitigen.',
    firefighting: [
      'Mit Schaum (Mittelschaum/Schwerschaum), Löschpulver oder CO₂ löschen.',
      'Keinen Vollstrahl verwenden (Ausbreitungs- und Fettexplosionsgefahr).',
      'Gefährdete Tanks und Behälter mit Sprühstrahl aus geschützter Stellung kühlen.',
    ],
    leakageActions: [
      'Gullys, Einläufe und Kanalisation sofort mit Dichtkissen oder Bindemittel-Wällen abdichten.',
      'Austretenden Kraftstoff mit Ölbindemittel abstreuen oder in geeigneten Behältern auffangen.',
      'Bei größeren Mengen Untere Wasserbehörde / Umweltamt und Fachfirma verständigen.',
    ],
    firstAid: [
      'Kontaminierte Kleidung ausziehen, betroffene Haut gründlich mit Wasser und Seife reinigen.',
      'Bei Einatmen von Dämpfen an die frische Luft bringen; bei Verschlucken KEIN Erbrechen auslösen (Aspirationsgefahr) -> Notarzt.',
    ],
    decon: 'Einsatzkleidung und Geräte grob reinigen, verunreinigtes Bindemittel fachgerecht in Sonderabfall-Behältern entsorgen.',
  },
  {
    unNumber: '1203',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'II',
    name: 'Benzin / Ottokraftstoff',
    synonyms: ['Super', 'E10', 'E5', 'Vergaserkraftstoff', 'Ottokraftstoff', 'Motorbenzin'],
    state: 'Flüssig',
    hazards: [
      'Extrem leicht entzündbar (Flammpunkt < -20 °C)!',
      'Bildet bereits bei Raumtemperatur explosionsfähige Dampf-Luft-Gemische, die schwerer als Luft sind und in Senken/Kanäle kriechen.',
      'Starke Umwelt- und Gewässerverunreinigung (WGK 3); Dämpfe wirken betäubend.',
    ],
    ppe: 'Vollständige Feuerschutzkleidung + umluftunabhängiger Atemschutz (PA), Ex-Messgerät zwingend mitführen.',
    safetyRadius: 'Mind. 50 m – 100 m absperren, alle Zündquellen (Motoren, Funken, Handy im Nahbereich) strikt ausschließen!',
    firefighting: [
      'Dreifachen Brandschutz (Wasser/Schaum/Pulver) sofort aufbauen.',
      'Lachenbrände mit alkoholbeständigem Schaum oder Schwerschaum abdecken; niemals mit Wasser-Vollstrahl angreifen.',
      'Aufheizende Tankfahrzeuge massiv aus Deckung kühlen (BLEVE-/Berstgefahr).',
    ],
    leakageActions: [
      'Ausgelaufenes Benzin sofort mit Schaumteppich abdecken, um Ausgasung und Zündung zu verhindern.',
      'Kanalisation unverzüglich abdichten; falls Benzin in die Kanalisation gelangt ist, Explosionsmessungen an Schächten durchführen und Entwässerungsbetriebe alarmieren.',
      'Nur funkenfreies Werkzeug und Ex-geschützte Pumpen (Umfüllpumpe) einsetzen.',
    ],
    firstAid: [
      'Betroffene sofort aus der Gefahrenzone an die frische Luft retten (Eigenschutz!).',
      'Benetzte Kleidung entfernen, Haut mit viel Wasser spülen; bei Atemnot Sauerstoffgabe und Notarzt.',
    ],
    decon: 'Kontaminierte Einsatzkleidung außerhalb von Aufenthaltsräumen auslüften/waschen (Entzündungsgefahr durch anhaftende Dämpfe!).',
  },
  {
    unNumber: '1223',
    kemlerCode: '30',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'III',
    name: 'Kerosin / Flugturbinenkraftstoff',
    synonyms: ['Jet A-1', 'Flugbenzin', 'Petroleum', 'Turbinenkraftstoff'],
    state: 'Flüssig',
    hazards: [
      'Entzündbare Flüssigkeit (Flammpunkt ca. 38 °C), bei Zerstäubung oder Erwärmung explosionsfähige Nebel.',
      'Wassergefährdend (WGK 2); Dämpfe sind schwerer als Luft.',
    ],
    ppe: 'Feuerschutzkleidung + umluftunabhängiger Atemschutz (PA), Ex-Warnmessgerät.',
    safetyRadius: 'Mind. 50 m absperren, Windrichtung beachten.',
    firefighting: [
      'Löschen mit Schaum, Löschpulver oder CO₂.',
      'Wasser nur zum Kühlen umliegender Tanks oder als Sprühstrahl einsetzen.',
    ],
    leakageActions: [
      'Ausbreitung eindämmen, Kanalisation abdichten und mit geeignetem Bindemittel aufnehmen.',
      'Bei größeren Mengen Schaumteppich zur Dampfunterdrückung aufbringen.',
    ],
    firstAid: [
      'Frischluft zuführen, Haut mit Wasser und Seife reinigen; bei Verschlucken kein Erbrechen herbeiführen.',
    ],
    decon: 'Kontaminierte Kleidung wechseln, Bindemittel als Sonderabfall sichern.',
  },
  {
    unNumber: '1170',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'II',
    name: 'Ethanol / Ethylalkohol (Lösung)',
    synonyms: ['Alkohol', 'Spiritus', 'Desinfektionsmittel', 'Weingeist', 'Bioethanol'],
    state: 'Flüssig',
    hazards: [
      'Leicht entzündbare Flüssigkeit – brennt mit kaum sichtbarer, schwach bläulicher Flamme!',
      'Dämpfe bilden mit Luft explosionsfähige Gemische und sammeln sich am Boden.',
      'Mit Wasser mischbar (normaler Schaum wird zerstört!).',
    ],
    ppe: 'Feuerschutzkleidung + PA, Wärmebildkamera (Flamme oft kaum sichtbar!), Ex-Messgerät.',
    safetyRadius: 'Mind. 50 m absperren, Zündquellen entfernen.',
    firefighting: [
      'Zwingend alkoholbeständigen Schaum (AFFF-AR) oder viel Sprühwasser (Verdünnungseffekt) verwenden!',
      'Normaler Mehrbereichsschaum zerfällt auf Alkohol sofort.',
      'Wärmebildkamera nutzen, um unsichtbare Flammen zu erkennen.',
    ],
    leakageActions: [
      'Geringe Mengen mit reichlich Wasser verdünnen (nur wenn kein Gewässereintrag droht) oder auffangen.',
      'Kanalisation vor explosiven Dämpfen schützen und freimessen.',
    ],
    firstAid: [
      'Betroffene an frische Luft bringen, Augen 15 Minuten mit Wasser spülen.',
    ],
    decon: 'Einsatzkleidung und Geräte mit Wasser abspülen.',
  },
  {
    unNumber: '1090',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'II',
    name: 'Aceton',
    synonyms: ['Propanon', 'Lösungsmittel', 'Nagellackentferner-Industrie'],
    state: 'Flüssig',
    hazards: [
      'Hoch entzündbare Flüssigkeit (Flammpunkt -18 °C), sehr hohe Verdunstungsrate.',
      'Schwere, explosionsfähige Dämpfe können sich weit vom Leck entfernt entzünden (Rückzündungsgefahr).',
      'Reizt Augen und Atemwege, wirkt in hoher Konzentration narkotisierend.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät, bei direktem Flüssigkeitskontakt lösemittelbeständige Handschuhe.',
    safetyRadius: 'Mind. 50 m – 100 m absperren.',
    firefighting: [
      'Alkoholbeständigen Schaum, Löschpulver oder CO₂ einsetzen.',
      'Behälter aus Deckung mit Sprühstrahl kühlen.',
    ],
    leakageActions: [
      'Zündquellen ausschalten, Kanalisation sichern, Dämpfe mit Sprühstrahl niederschlagen.',
      'Auffangen mit Ex-geschütztem Gerät oder nicht brennbarem Bindemittel.',
    ],
    firstAid: [
      'Frischluft, Augen sofort gründlich spülen, bei Bewusstseinstrübung stabile Seitenlage & Notarzt.',
    ],
    decon: 'Geräte und Kleidung gut belüften und abspülen.',
  },
  {
    unNumber: '1230',
    kemlerCode: '336',
    adrClass: '3',
    classificationCode: 'FT1',
    packingGroup: 'II',
    name: 'Methanol',
    synonyms: ['Methylalkohol', 'Holzgeist', 'Brennstoffzelle'],
    state: 'Flüssig',
    hazards: [
      'Leicht entzündbar UND giftig (Aufnahme über Atemwege, Haut und Verschlucken)!',
      'Brennt mit nahezu unsichtbarer Flamme (Wärmebildkamera zwingend!).',
      'Kann schwere Organschäden und Erblindung verursachen.',
    ],
    ppe: 'Umluftunabhängiger Atemschutz (PA) + Chemikalienschutzanzug (CSA) bei Leckage; Wärmebildkamera & Ex-Messgerät.',
    safetyRadius: 'Mind. 50 m – 100 m, Dekon-Platz einrichten.',
    firefighting: [
      'Nur mit alkoholbeständigem Schaum (AFFF-AR) oder Löschpulver bekämpfen.',
      'Vorsicht vor unsichtbaren Flammen – Wärmebildkamera nutzen!',
    ],
    leakageActions: [
      'Hautkontakt unbedingt vermeiden! Kanalisation abdichten und Flüssigkeit auffangen.',
      'Messen auf Explosions- und Toxizitätsgrenzen.',
    ],
    firstAid: [
      'Notarzt mit Stichwort „Methanol-Intoxikation“ sofort nachfordern! Kontaminierte Kleidung sofort entfernen, Haut/Augen gründlich spülen.',
    ],
    decon: 'Gründliche Dekontamination (Dekon-Stufe II/III) von Personal und Gerät.',
  },
  {
    unNumber: '1219',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'II',
    name: 'Isopropanol (Isopropylalkohol)',
    synonyms: ['2-Propanol', 'Desinfektionsalkohol', 'IPA'],
    state: 'Flüssig',
    hazards: [
      'Leicht entzündbare Flüssigkeit (Flammpunkt 12 °C) mit explosiven Dämpfen.',
      'Mit Wasser mischbar – normaler Schaum wird zerstört.',
      'Dämpfe wirken reizend und benommenheitsfördernd.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Warnmessgerät.',
    safetyRadius: 'Mind. 50 m absperren.',
    firefighting: [
      'Alkoholbeständigen Schaum, CO₂ oder Löschpulver verwenden.',
      'Umliegende Fässer/IBCs mit Sprühwasser kühlen.',
    ],
    leakageActions: [
      'Kanalisation abdichten, Zündquellen entfernen, mit Bindemittel aufnehmen.',
    ],
    firstAid: [
      'Frische Luft, Augen 15 Min. spülen, bei Symptomen ärztliche Vorstellung.',
    ],
    decon: 'Mit Wasser abspülen und Kleidung auslüften.',
  },
  {
    unNumber: '1263',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'II / III',
    name: 'Farbe / Lacke / Verdünnung (entzündbar)',
    synonyms: ['Farbmaterial', 'Kunstharzlack', 'Nitroverdünnung', 'Grundierung'],
    state: 'Flüssig',
    hazards: [
      'Entzündbare Flüssigkeiten mit teils starker Rauchentwicklung im Brandfall.',
      'Lösungsmitteldämpfe sind schwerer als Luft und bilden explosive Gemische.',
      'Gewässergefährdend – darf nicht in die Kanalisation gelangen.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät.',
    safetyRadius: 'Mind. 50 m absperren.',
    firefighting: [
      'Schaum, Löschpulver oder CO₂ einsetzen; bei größeren Gebinden kühlen.',
      'Löschwasser unbedingt zurückhalten (starke Umweltbelastung).',
    ],
    leakageActions: [
      'Gullys abdecken, auslaufende Farbe mit Sand/Bindemittel eindämmen und in Fässer schaufeln.',
    ],
    firstAid: [
      'Frischluft zuführen, Haut mit geeignetem Reinigungsmittel/Wasser säubern.',
    ],
    decon: 'Stark verschmutzte Kleidung ablegen, Sondermüllentsorgung sicherstellen.',
  },
  {
    unNumber: '1294',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'II',
    name: 'Toluol',
    synonyms: ['Methylbenzol', 'Lösungsmittel', 'Verdünner'],
    state: 'Flüssig',
    hazards: [
      'Leicht entzündbar (Flammpunkt 4 °C), sehr starke Rußentwicklung beim Brand.',
      'Gesundheitsschädlich beim Einatmen (betäubend) und gewässergefährdend (WGK 2).',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät; bei größeren Leckagen CSA erwägen.',
    safetyRadius: 'Mind. 50 m – 100 m absperren.',
    firefighting: [
      'Mit Schaum, Pulver oder CO₂ löschen; kein Wasser-Vollstrahl.',
      'Löschwasser auffangen.',
    ],
    leakageActions: [
      'Kanalisation abdichten, mit Schaum abdecken oder mit Ölbindemittel aufnehmen.',
    ],
    firstAid: [
      'An die frische Luft bringen, kontaminierte Kleidung entfernen, Notarzt bei Schwindel/Übelkeit.',
    ],
    decon: 'Kontaminierte Kleidung verpacken und reinigen lassen.',
  },
  {
    unNumber: '1993',
    kemlerCode: '33',
    adrClass: '3',
    classificationCode: 'F1',
    packingGroup: 'I / II / III',
    name: 'Entzündbarer flüssiger Stoff, n.a.g.',
    synonyms: ['Sammelbezeichnung Klasse 3', 'Lösungsmittelgemisch', 'Kraftstoffgemisch'],
    state: 'Flüssig',
    hazards: [
      'Allgemeine Sammelposition für brennbare Flüssigkeiten – genaue Begleitpapiere (Beförderungspapier) prüfen!',
      'Bildet zünd- und explosionsfähige Dampf-Luft-Gemische.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät; bis zur Stoffidentifikation erhöhte Vorsicht (ggf. CSA).',
    safetyRadius: 'Mind. 50 m – 100 m absperren.',
    firefighting: [
      'Alkoholbeständigen Schaum bevorzugen (da polare Lösungsmittel enthalten sein können).',
      'Behälter kühlen, Löschwasser zurückhalten.',
    ],
    leakageActions: [
      'Beförderungspapiere sichern (Stoffname hinter „n.a.g.“ ablesen!), Kanalisation abdichten, Fachberater Chemie hinzuziehen.',
    ],
    firstAid: [
      'Frischluft, Haut/Augen spülen, Stoffname aus Papieren an den Rettungsdienst übergeben.',
    ],
    decon: 'Standard-Dekon am Gefahrenbereichsrand.',
  },

  // --- KLASSE 2: GASE ---
  {
    unNumber: '1965',
    kemlerCode: '23',
    adrClass: '2',
    classificationCode: '2F',
    packingGroup: '—',
    name: 'Flüssiggas / Kohlenwasserstoffgas, Gemisch (LPG / Autogas)',
    synonyms: ['LPG', 'Autogas', 'Propan/Butan', 'Campinggas', 'Flüssiggas'],
    state: 'Verflüssigtes Gas',
    hazards: [
      'Extrem entzündbares Gas – schwerer als Luft! Sammelt sich in Kellern, Gruben, Schächten und Senken.',
      'Bei Brandeinwirkung auf Druckbehälter besteht akute BLEVE-Gefahr (Zerknall mit Feuerball)!',
      'Austretendes flüssiges Gas verursacht sofort schwere Kälteverbrennungen (Erfrierungen).',
    ],
    ppe: 'Vollständige Feuerschutzkleidung + PA, Ex-Warnmessgerät, Wärmebildkamera.',
    safetyRadius: 'Mind. 100 m (bei erhitztem Tankfahrzeug sofort auf 300 m – 500 m evakuieren!).',
    firefighting: [
      'Gasflammen NICHT ausblasen, solange die Gaszufuhr nicht abgeschiebert werden kann (sonst Explosionsgefahr durch weiter ausströmendes Gas!).',
      'Beflammte Tanks sofort massiv aus sicherer Deckung mit Wasserwerfern kühlen.',
      'Nach erfolgreicher Absperrung Restbrände mit Pulver oder CO₂ ablöschen.',
    ],
    leakageActions: [
      'Zündquellen weiträumig ausschalten, tiefliegende Räume/Kanäle kontrollieren und freimessen.',
      'Gaswolke mit Sprühstrahl (Hydroschild) niederschlagen bzw. ablenken – niemals direkt auf das Leck spritzen (Vereisung!).',
      'Absperrarmaturen nur unter vollem Atemschutz und Feuerschutz schließen.',
    ],
    firstAid: [
      'Bei Erfrierungen Kleidung nicht gewaltsam abreißen, betroffene Stellen vorsichtig lauwarm erwärmen -> Klinik.',
      'Bei Einatmen großer Mengen Sauerstoffgabe und RD-Überwachung.',
    ],
    decon: 'Keine spezielle Dekon erforderlich; Kleidung auf Gasreste auslüften.',
  },
  {
    unNumber: '1978',
    kemlerCode: '23',
    adrClass: '2',
    classificationCode: '2F',
    packingGroup: '—',
    name: 'Propan',
    synonyms: ['Propangas', 'Gasflasche', 'Heizgas', 'Treibgas'],
    state: 'Verflüssigtes Gas',
    hazards: [
      'Hochentzündliches Gas, schwerer als Luft – kriecht am Boden entlang.',
      'Massive Zerknall- und BLEVE-Gefahr bei Erwärmung von Flaschen oder Tanks.',
      'Kälteverbrennungen bei Austritt der Flüssigphase.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät, Wärmebildkamera.',
    safetyRadius: 'Mind. 50 m – 100 m (bei brennendem/beflammtem Großtank 300 m+).',
    firefighting: [
      'Ausströmende brennende Gasflamme nur löschen, wenn Leck anschließend sofort geschlossen werden kann.',
      'Flaschen/Tanks intensiv aus Deckung kühlen und Temperatur per Wärmebildkamera überwachen.',
    ],
    leakageActions: [
      'Ventil schließen, falls gefahrlos möglich; sonst Gefahrenbereich räumen, belüften und freimessen.',
      'Alle Zündquellen im Umkreis eliminieren.',
    ],
    firstAid: [
      'Frischluft, bei Kälteverbrennungen steril abdecken und Rettungsdienst übergeben.',
    ],
    decon: 'Keine Dekon nötig; Messkontrolle vor Rückkehr in Fahrzeuge.',
  },
  {
    unNumber: '1971',
    kemlerCode: '23',
    adrClass: '2',
    classificationCode: '1F',
    packingGroup: '—',
    name: 'Erdgas / Methan (verdichtet, CNG)',
    synonyms: ['Methan', 'CNG', 'Biogas', 'Stadtgas'],
    state: 'Gasförmig',
    hazards: [
      'Hochentzündliches Gas, leichter als Luft – steigt nach oben und sammelt sich unter Dächern/Decken.',
      'Explosionsgefahr in geschlossenen Räumen und Fahrzeuggaragen.',
      'Erstickungsgefahr durch Sauerstoffverdrängung in engen Räumen.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät (Messung auch in Deckenhöhe!).',
    safetyRadius: 'Mind. 50 m – 100 m (Gebäude über Leckage räumen).',
    firefighting: [
      'Gaszufuhr absperren (Schieber/Netzbetreiber); brennende Fackel kontrolliert brennen lassen und Umgebung kühlen.',
    ],
    leakageActions: [
      'Energieversorger (RheinEnergie / Gasnetzbetreiber) sofort alarmieren.',
      'Natürliche Querlüftung schaffen, keine elektrischen Schalter betätigen, Ex-Messungen unter Decken durchführen.',
    ],
    firstAid: [
      'Betroffene an die frische Luft bringen, bei Atemnot Sauerstoff geben.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1001',
    kemlerCode: '239',
    adrClass: '2',
    classificationCode: '4F',
    packingGroup: '—',
    name: 'Acetylen, gelöst',
    synonyms: ['Schweißgas', 'Ethin', 'Acetylenflasche'],
    state: 'Gasförmig (in Flaschen gelöst)',
    hazards: [
      'Extrem weiter Explosionsbereich (2,3 – 82 Vol.-%) – zündet schon an minimalsten Funken!',
      'ACHTUNG: Selbst bei gelöschtem Brand kann in einer erwärmten Acetylenflasche eine innere Zersetzung weiterlaufen und die Flasche Stunden später zerreißen!',
    ],
    ppe: 'Vollständige Feuerschutzkleidung + PA, Wärmebildkamera, maximale Deckung.',
    safetyRadius: 'Bei erwärmter/beflammter Acetylenflasche SOFORT 300 m Sicherheitsradius räumen!',
    firefighting: [
      'Flasche sofort aus fester Deckung (hinter Mauer/Fahrzeug) massiv mit Wasser kühlen.',
      'Nach dem Löschen: Temperaturkontrolle (Benetzungsprobe / WBK). Erwärmt sich die Flasche erneut -> Zersetzung aktiv -> 24 Stunden aus Deckung kühlen und Polizei/Spezialkräfte hinzuziehen!',
      'Niemals eine verdächtige Acetylenflasche einfach wegtragen oder ins Fahrzeug legen!',
    ],
    leakageActions: [
      'Alle Zündquellen sofort beseitigen, großräumig absperren und belüften.',
    ],
    firstAid: [
      'Frischluft, bei Explosions-/Hitzeverletzungen sofortige Traumaversorgung.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1049',
    kemlerCode: '23',
    adrClass: '2',
    classificationCode: '1F',
    packingGroup: '—',
    name: 'Wasserstoff, verdichtet',
    synonyms: ['H2', 'Brennstoffzellen-Bus', 'Wasserstoff-PKW', 'Hydrogen'],
    state: 'Gasförmig',
    hazards: [
      'Sehr leichtes, extrem entzündbares Gas (steigt blitzschnell nach oben).',
      'Brennt mit nahezu UNSICHTBARER, extrem heißer Stichflamme!',
      'Hoher Speicherdruck (350–700 bar in Fahrzeugtanks).',
    ],
    ppe: 'Feuerschutzkleidung + PA, Wärmebildkamera zwingend (Flamme bei Tageslicht unsichtbar!).',
    safetyRadius: 'Mind. 50 m – 100 m, Bereich über dem Fahrzeug/Tank freihalten.',
    firefighting: [
      'Aus der Sicherheitsventileinrichtung (TPRD) kontrolliert abbrennende Stichflamme NICHT löschen – Umgebung schützen!',
      'Stets mit Wärmebildkamera prüfen, ob noch eine Flamme brennt.',
    ],
    leakageActions: [
      'Fahrzeugsicherung nach Rettungskarte, gute Belüftung nach oben ermöglichen (Tiefgaragen sofort räumen!).',
    ],
    firstAid: [
      'Bei Verbrennungen durch unsichtbare Flamme oder Hochdruck-Gasstrahl sofortige Notarztversorgung.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1072',
    kemlerCode: '25',
    adrClass: '2',
    classificationCode: '1O',
    packingGroup: '—',
    name: 'Sauerstoff, verdichtet',
    synonyms: ['O2', 'Medizinischer Sauerstoff', 'Sauerstoffflasche', 'Krankenhaus-O2'],
    state: 'Gasförmig',
    hazards: [
      'Stark brandfördernd (oxidierend)! Selbst schwer entflammbare Materialien und Kleidung brennen in sauerstoffangereicherter Luft explosionsartig!',
      'Öle und Fette können sich bei Kontakt mit reinem Sauerstoff spontan selbst entzünden!',
    ],
    ppe: 'Saubere, öl- und fettfreie Einsatzkleidung + PA, O₂-Messgerät.',
    safetyRadius: 'Mind. 30 m – 50 m, striktes Rauch- und Feuerverbot.',
    firefighting: [
      'Sauerstoffzufuhr abstellen! Brände in der Umgebung mit viel Wasser bekämpfen.',
      'Keine öligen/fettigen Handschuhe an Sauerstoffarmaturen verwenden!',
    ],
    leakageActions: [
      'Räume intensiv belüften, bis O₂-Konzentration wieder bei ~21 % liegt.',
      'Einsatzkräfte nach Aufenthalt in sauerstoffreicher Atmosphäre mind. 15 Min. im Freien auslüften lassen (Kleidung sonst extrem brennbar!).',
    ],
    firstAid: [
      'Keine direkte Giftigkeit; bei Brandverletzungen Standard-Verbrennungsversorgung.',
    ],
    decon: 'Kleidung im Freien gut auslüften, kein offenes Feuer/Rauchen.',
  },
  {
    unNumber: '1073',
    kemlerCode: '225',
    adrClass: '2',
    classificationCode: '3O',
    packingGroup: '—',
    name: 'Sauerstoff, tiefgekühlt, flüssig',
    synonyms: ['Flüssigsauerstoff', 'LOX', 'Kliniktank Sauerstoff'],
    state: 'Tiefkalt verflüssigt (-183 °C)',
    hazards: [
      'Extrem kalt (-183 °C) -> sofortige schwerste Erfrierungen und Sprödbruch von Metall/Asphalt.',
      'Extrem brandfördernd: mit Asphalt, Öl oder brennbaren Stoffen getränkter Flüssigsauerstoff ist schlagempfindlich und explosionsgefährlich!',
    ],
    ppe: 'Feuerschutzkleidung (fettfrei!), PA, Kälteschutzhandschuhe, Gesichtsschutz.',
    safetyRadius: 'Mind. 100 m, Zündquellen und brennbare Materialien fernhalten.',
    firefighting: [
      'Keinen Wasserstrahl direkt in flüssigen Sauerstoff richten (heftige Verdampfung!).',
      'Umgebungsbrände mit viel Wasser kühlen, Tank isoliert lassen.',
    ],
    leakageActions: [
      'Dampfwolke nicht betreten, Asphaltflächen nach Kontamination nicht begehen oder befahren, bis der Sauerstoff vollständig verdampft ist.',
      'Fachfirma / Gaselieferant hinzuziehen.',
    ],
    firstAid: [
      'Bei Kälteverbrennungen steril abdecken, nicht reiben, sofort Klinik.',
    ],
    decon: 'Kleidung ausgiebig im Freien lüften (Sauerstoffanreicherung in Fasern!).',
  },
  {
    unNumber: '1013',
    kemlerCode: '20',
    adrClass: '2',
    classificationCode: '2A',
    packingGroup: '—',
    name: 'Kohlendioxid (CO₂)',
    synonyms: ['CO2', 'Kohlensäure', 'Schankanlage', 'Löschanlage'],
    state: 'Verflüssigtes Gas',
    hazards: [
      'Unsichtbares, geruchloses Gas – schwerer als Luft! Sammelt sich in Kellern, Gruben und Schächten.',
      'Hohe Erstickungs- und Vergiftungsgefahr (bereits ab 8–10 Vol.-% rasche Bewusstlosigkeit und Atemstillstand!).',
      'Austretendes flüssiges CO₂ bildet Trockeneis-Schnee (-78 °C) -> Erfrierungsgefahr.',
    ],
    ppe: 'Zwingend umluftunabhängiger Atemschutz (PA) – Filtergeräte sind WIRKUNGSLOS! Mehrgasmessgerät (O₂/CO₂).',
    safetyRadius: 'Betroffene Keller/Räume sofort räumen, mind. 30 m absperren.',
    firefighting: [
      'Stoff selbst nicht brennbar; Druckbehälter im Brandfall kühlen (Berstgefahr).',
    ],
    leakageActions: [
      'Räume niemals ohne PA betreten! (Auch nicht zur schnellen Rettung!).',
      'Nach Absperren der Quelle tiefgelegene Bereiche mit Hochleistungslüfter zwangsbelüften und freimessen.',
    ],
    firstAid: [
      'Unter PA retten, sofort an die frische Luft bringen, hochdosiert Sauerstoff geben, ggf. Reanimation einleiten.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1977',
    kemlerCode: '22',
    adrClass: '2',
    classificationCode: '3A',
    packingGroup: '—',
    name: 'Stickstoff, tiefgekühlt, flüssig',
    synonyms: ['Flüssigstickstoff', 'LN2', 'Kryogas', 'N2'],
    state: 'Tiefkalt verflüssigt (-196 °C)',
    hazards: [
      'Extrem kalt (-196 °C) – verursacht augenblicklich schwerste Kälteverbrennungen.',
      '1 Liter flüssiger Stickstoff ergibt ca. 700 Liter Gas -> massive Erstickungsgefahr durch Sauerstoffverdrängung (geruchlos, unsichtbar)!',
      'Sichtbare weiße Nebelwolke zeigt nur kondensierte Luftfeuchtigkeit, nicht die wahre Gasausbreitung!',
    ],
    ppe: 'PA + O₂-Messgerät, kälteisolierende Handschuhe und Gesichtsschutz.',
    safetyRadius: 'Mind. 50 m (in geschlossenen Räumen sofort evakuieren).',
    firefighting: [
      'Nicht brennbar; Behälter bei Umgebungsbrand kühlen, Druckentlastungsventile freihalten.',
    ],
    leakageActions: [
      'Nicht durch Nebelwolken oder Pfützen laufen, tiefgelegene Bereiche sichern, intensiv belüften und O₂-Gehalt messen.',
    ],
    firstAid: [
      'Unter PA aus Gefahrenzone retten, Sauerstoffgabe; bei Erfrierungen steril versorgen.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1002',
    kemlerCode: '20',
    adrClass: '2',
    classificationCode: '1A',
    packingGroup: '—',
    name: 'Druckluft, verdichtet',
    synonyms: ['Pressluft', 'Atemluftflasche', 'Druckluftbehälter'],
    state: 'Gasförmig',
    hazards: [
      'Hoher Behälterdruck (bis 300 bar) -> Berst- und Wegschleudergefahr bei mechanischer Beschädigung oder Brandeinwirkung.',
      'Keine Gift- oder Brandgefahr durch das Gas selbst.',
    ],
    ppe: 'Einsatzschutzkleidung, bei Brand PA.',
    safetyRadius: 'Mind. 30 m bei Brandgefahr.',
    firefighting: [
      'Behälter im Brandfall kühlen und aus Gefahrenbereich entfernen, sofern gefahrlos möglich.',
    ],
    leakageActions: [
      'Flasche gegen Wegfliegen/Umschlagen sichern, kontrolliert abströmen lassen.',
    ],
    firstAid: [
      'Bei Druckverletzungen oder Fremdkörpern durch Gasstrahl ärztlich abklären.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1006',
    kemlerCode: '20',
    adrClass: '2',
    classificationCode: '1A',
    packingGroup: '—',
    name: 'Argon, verdichtet',
    synonyms: ['Schutzgas', 'Schweiß-Schutzgas', 'Ar'],
    state: 'Gasförmig',
    hazards: [
      'Schwerer als Luft, farb- und geruchlos -> lautlose Erstickungsgefahr in Gruben und Kellern.',
      'Hoher Flaschendruck (Berstgefahr im Brandfall).',
    ],
    ppe: 'In geschlossenen Räumen zwingend PA und O₂-Messgerät.',
    safetyRadius: 'Mind. 30 m; betroffene Räume räumen.',
    firefighting: [
      'Nicht brennbar; Druckflaschen kühlen.',
    ],
    leakageActions: [
      'Ventil schließen, Räume belüften und mit O₂-Messgerät freimessen.',
    ],
    firstAid: [
      'Betroffene unter PA retten, Sauerstoff verabreichen.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1046',
    kemlerCode: '20',
    adrClass: '2',
    classificationCode: '1A',
    packingGroup: '—',
    name: 'Helium, verdichtet',
    synonyms: ['Ballongas', 'MRT-Kühlgas', 'He'],
    state: 'Gasförmig',
    hazards: [
      'Leichter als Luft; verdrängt Sauerstoff in geschlossenen Räumen (Erstickungsgefahr).',
      'Hoher Behälterdruck.',
    ],
    ppe: 'In Innenräumen PA + O₂-Messgerät.',
    safetyRadius: 'Mind. 25 m – 30 m.',
    firefighting: [
      'Nicht brennbar; Druckflaschen kühlen.',
    ],
    leakageActions: [
      'Gut nach oben belüften, Flaschenventil schließen.',
    ],
    firstAid: [
      'Frischluft und Sauerstoff bei Bewusstseinstrübung.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '1005',
    kemlerCode: '268',
    adrClass: '2',
    classificationCode: '2TC',
    packingGroup: '—',
    name: 'Ammoniak, wasserfrei',
    synonyms: ['NH3', 'Kältemittel R717', 'Eishallen-Kälteanlage', 'Kühlhaus-Ammoniak'],
    state: 'Verflüssigtes Gas',
    hazards: [
      'GIFTIG und STARK ÄTZEND! Stechender, unerträglicher Geruch – schwere Verätzungen an Augen, Haut und Atemwegen.',
      'In hohen Konzentrationen (15–28 Vol.-%) in geschlossenen Räumen auch entzündbar/explosionsfähig.',
      'Stark gewässergefährdend (Fischgift!).',
    ],
    ppe: 'ZWINGEND umluftunabhängiger Atemschutz (PA) + gasdichter Chemikalienschutzanzug (CSA Typ 1a)!',
    safetyRadius: 'Mind. 100 m – 300 m in Windrichtung absperren, Bevölkerung warnen (Fenster/Türen schließen!).',
    firefighting: [
      'Behälter aus sicherer Entfernung kühlen, nicht unnötig in flüssiges Ammoniak spritzen.',
      'Lösch- und Niederschlagswasser ist stark alkalisch (Salmiakgeist) -> zwingend auffangen!',
    ],
    leakageActions: [
      'Nur mit CSA-Trupp vorgehen! Gasaustritt abschiebern (Not-Aus der Kälteanlage!).',
      'Gaswolke mit feinem Sprühstrahl niederschlagen – kontaminiertes Wasser NICHT in Gewässer/Kanalisation lassen!',
      'Mess- und ABC-Komponente nachfordern, Dekon-Platz Stufe III aufbauen.',
    ],
    firstAid: [
      'Sofort aus Gefahrenbereich retten, Kleidung abstreifen, Haut und besonders Augen mind. 15–20 Min. spülen! Notarzt + Klinik (Gefahr Lungenödem!).',
    ],
    decon: 'Vollständige Dekontamination Stufe III (CSA-Dekon) inklusive Sammlung des Dekon-Wassers.',
  },
  {
    unNumber: '3159',
    kemlerCode: '20',
    adrClass: '2',
    classificationCode: '2A',
    packingGroup: '—',
    name: 'Kältemittel R134a (1,1,1,2-Tetrafluorethan)',
    synonyms: ['R134a', 'Klimaanlagen-Gas', 'Kältemittel'],
    state: 'Verflüssigtes Gas',
    hazards: [
      'Schwerer als Luft -> Erstickungsgefahr in Gruben und geschlossenen Räumen.',
      'Achtung bei Brand/Hitze: thermische Zersetzung bildet stark ätzende und giftige Rauchgase!',
      'Kälteverbrennungen bei Kontakt mit Flüssigphase.',
    ],
    ppe: 'Bei Brand oder Leckage in Innenräumen zwingend PA.',
    safetyRadius: 'Mind. 30 m – 50 m.',
    firefighting: [
      'Nicht brennbar; Druckbehälter im Brandfall kühlen, Abstand zu heißen Flächen halten.',
    ],
    leakageActions: [
      'Räume gründlich belüften, Gruben freimessen, Zünd-/Hitzequellen abschalten.',
    ],
    firstAid: [
      'Frischluft, bei Einatmen von Brand-/Zersetzungsgasen sofort Notarzt.',
    ],
    decon: 'Bei normalem Gasaustritt nicht nötig; nach Brandeinwirkung Standard-Hygiene.',
  },

  // --- KLASSE 8: ÄTZENDE STOFFE (SÄUREN & LAUGEN) ---
  {
    unNumber: '1789',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C1',
    packingGroup: 'II / III',
    name: 'Salzsäure (Chlorwasserstoffsäure)',
    synonyms: ['HCl', 'Chlorwasserstofflösung', 'Industriesäure'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzend auf Haut, Augen und Atemwege – bildet stechende, schwere Säurenebel!',
      'Greift viele Metalle an (dabei kann entzündbares Wasserstoffgas entstehen).',
      'Nicht brennbar, aber starke Gefahr durch ätzende Dämpfe.',
    ],
    ppe: 'PA + Chemikalienschutzanzug (CSA Typ 1a) im Gefahrenbereich; Dekon-Platz zwingend!',
    safetyRadius: 'Mind. 50 m – 100 m (mit dem Wind vorgehen).',
    firefighting: [
      'Stoff brennt nicht; Umgebungsbrände mit Sprühwasser bekämpfen, Gebinde kühlen.',
      'Lösch- und Säurewasser unbedingt zurückhalten.',
    ],
    leakageActions: [
      'Kanalisation sofort abdichten! Auslaufende Säure eindämmen und mit geeignetem Chemikalienbinder aufnehmen oder abpumpen (säurefeste Pumpe!).',
      'Säuredämpfe mit feinem Sprühstrahl niederschlagen (Wasser auffangen).',
      'Keine unkontrollierte Neutralisation mit starken Laugen (heftige Hitzeentwicklung!).',
    ],
    firstAid: [
      'Kontaminierte Kleidung sofort entfernen, Haut und Augen mind. 15 Min. mit reichlich Wasser spülen! Bei Einatmen von Nebeln Notarzt (Lungenödem-Gefahr).',
    ],
    decon: 'Dekontamination Stufe III (mit viel Wasser abspülen, pH-Kontrolle, Waschwasser auffangen).',
  },
  {
    unNumber: '1830',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C1',
    packingGroup: 'II',
    name: 'Schwefelsäure (> 51 %)',
    synonyms: ['H2SO4', 'Konzentrierte Schwefelsäure', 'Akkusäure-Konzentrat'],
    state: 'Flüssig',
    hazards: [
      'Extrem ätzend! Verursacht tiefgehende, sofortige Verätzungen.',
      'HEFTIGE EXOTHERME REAKTION MIT WASSER (Spritz- und Siedeverzugsgefahr beim Einbringen kleiner Wassermengen!).',
      'Verkohlt organische Materialien (Holz, Papier, Kleidung) -> Brandgefahr!',
    ],
    ppe: 'ZWINGEND PA + Chemikalienschutzanzug (CSA Typ 1a)!',
    safetyRadius: 'Mind. 50 m – 100 m, Dekon-Platz einrichten.',
    firefighting: [
      'Stoff selbst nicht brennbar; Umgebungsbrände vorzugsweise mit Pulver oder CO₂ löschen – KEIN Wasser direkt in konzentrierte Schwefelsäure spritzen!',
    ],
    leakageActions: [
      'Niemals unkontrolliert mit Wasser verdünnen (heftiges Aufkochen/Verspritzen!).',
      'Mit trockenem Chemikalienbinder / Sand eindämmen, Kanalisation abdichten, säurefest abpumpen.',
    ],
    firstAid: [
      'Säure rasch abtupfen/Kleidung entfernen, dann mit SEHR VIEL Wasser sofort und anhaltend spülen (so wird die Reaktionswärme abgeführt!). Notarzt!',
    ],
    decon: 'Dekon-Stufe III mit sehr viel Wasser (Säure vorher grob abwischen), pH-Test.',
  },
  {
    unNumber: '2796',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C1',
    packingGroup: 'II',
    name: 'Batterieflüssigkeit, sauer (Schwefelsäure ≤ 51 %)',
    synonyms: ['Batteriesäure', 'Starterbatterie', 'Akkusäure', 'Bleiakku-Säure'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzend auf Haut und Augen; bei Batterieladung/Kurzschluss Bildung von explosivem Knallgas (Wasserstoff).',
      'Gewässergefährdend – darf nicht in Gullys gelangen.',
    ],
    ppe: 'PA + säurefeste Schutzkleidung / CSA bei größeren Mengen, Gesichtsschutz.',
    safetyRadius: 'Mind. 30 m – 50 m, Zündquellen fernhalten.',
    firefighting: [
      'Mit CO₂ oder Pulver löschen; beschädigte Batterien nicht kurzschließen.',
    ],
    leakageActions: [
      'Ausgelaufene Säure mit Chemikalienbinder aufnehmen, Kanalisation abdichten.',
    ],
    firstAid: [
      'Sofort mit viel Wasser spülen (Augen 15 Min.), Rettungsdienst hinzuziehen.',
    ],
    decon: 'Mit viel Wasser abspülen, pH-Wert kontrollieren.',
  },
  {
    unNumber: '1824',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C5',
    packingGroup: 'II / III',
    name: 'Natriumhydroxidlösung (Natronlauge)',
    synonyms: ['Natronlauge', 'NaOH', 'Ätznatron-Lösung', 'Industriereiniger'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzende Lauge – führt besonders am Auge extrem schnell zu irreversiblen Schäden (Kolliquationsnekrose)!',
      'Ausgelaufene Lauge ist extrem rutschig (Seifeneffekt).',
      'Reagiert heftig mit Säuren und greift Aluminium/Zink an (Wasserstoffbildung).',
    ],
    ppe: 'PA + Chemikalienschutzanzug (CSA Typ 1a) bei Leckage, rutschfestes Schuhwerk.',
    safetyRadius: 'Mind. 50 m, Dekon-Platz einrichten.',
    firefighting: [
      'Nicht brennbar; Umgebungsbrand normal bekämpfen, Löschwasser zurückhalten.',
    ],
    leakageActions: [
      'Kanalisation abdichten (starke Gewässerschädigung durch pH-Anstieg!).',
      'Mit geeignetem Chemikalienbinder eindämmen oder abpumpen (keine Aluminium-Werkzeuge!).',
    ],
    firstAid: [
      'Augen und Haut SOFORT und ausdauernd (mind. 20 Min.) mit viel Wasser spülen! Dringend Notarzt/Augenklinik.',
    ],
    decon: 'Ausgiebig mit Wasser abspülen (seifiges Gefühl muss komplett verschwunden sein), Dekon-Wasser auffangen.',
  },
  {
    unNumber: '1814',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C5',
    packingGroup: 'II / III',
    name: 'Kaliumhydroxidlösung (Kalilauge)',
    synonyms: ['Kalilauge', 'KOH', 'Ätzkali-Lösung'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzende Lauge, schwerste Augen- und Hautschäden.',
      'Rutschgefahr; reagiert mit Leichtmetallen (Aluminium) unter Wasserstoffbildung.',
    ],
    ppe: 'PA + CSA Typ 1a bei größeren Austritten.',
    safetyRadius: 'Mind. 50 m.',
    firefighting: [
      'Nicht brennbar; Behälter kühlen, Löschwasser zurückhalten.',
    ],
    leakageActions: [
      'Kanalisation abdichten, mit Chemikalienbinder aufnehmen, Aluminiumkontakt meiden.',
    ],
    firstAid: [
      'Sofortige Dauer-Spülung mit viel Wasser (mind. 20 Min.), Notarzt.',
    ],
    decon: 'Dekon-Stufe III mit pH-Kontrolle.',
  },
  {
    unNumber: '1791',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C9',
    packingGroup: 'II / III',
    name: 'Hypochloritlösung (Chlorbleichlauge)',
    synonyms: ['Chlorbleichlauge', 'Schwimmbadchlor', 'Natriumhypochlorit', 'Javelwasser'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzend und umweltgefährdend.',
      'ACHTUNG: Bei Kontakt mit SÄUREN (z. B. pH-Minus im Schwimmbad!) entsteht sofort giftiges Chlorgas!',
    ],
    ppe: 'PA + CSA Typ 1a bei Leckage oder Verwechslungsunfall im Technikraum; Gaswarngerät.',
    safetyRadius: 'Mind. 50 m – 100 m (bei Säurekontakt/Gasentwicklung sofort 200 m räumen!).',
    firefighting: [
      'Nicht brennbar; Behälter kühlen (bei Erhitzung Zersetzung mit Gasentwicklung).',
    ],
    leakageActions: [
      'STRIKTE Trennung von Säuren sicherstellen! Kanalisation abdichten, Flüssigkeit auffangen.',
      'Bei Gasentwicklung Technikraum nur unter CSA betreten, Gase ggf. vorsichtig niederschlagen.',
    ],
    firstAid: [
      'Betroffene an frische Luft bringen, Augen/Haut lange spülen, bei Husten/Atemnot Notarzt (Lungenödem!).',
    ],
    decon: 'Dekon-Stufe III mit viel Wasser.',
  },
  {
    unNumber: '1805',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C1',
    packingGroup: 'III',
    name: 'Phosphorsäure, Lösung',
    synonyms: ['H3PO4', 'Rostumwandler-Industrie', 'Lebensmittelsäure-Konzentrat'],
    state: 'Flüssig',
    hazards: [
      'Ätzend auf Haut und Augen; greift unedle Metalle an.',
      'In größeren Mengen gewässergefährdend.',
    ],
    ppe: 'PA + säurefeste Schutzkleidung / CSA.',
    safetyRadius: 'Mind. 30 m – 50 m.',
    firefighting: [
      'Nicht brennbar; Umgebungsbrände normal löschen, Löschwasser zurückhalten.',
    ],
    leakageActions: [
      'Eindämmen, Kanalisation sichern, mit Chemikalienbinder aufnehmen.',
    ],
    firstAid: [
      'Mit viel Wasser spülen, kontaminierte Kleidung ablegen.',
    ],
    decon: 'Mit Wasser abspülen, pH prüfen.',
  },
  {
    unNumber: '2031',
    kemlerCode: '85',
    adrClass: '8',
    classificationCode: 'CO1',
    packingGroup: 'I / II',
    name: 'Salpetersäure',
    synonyms: ['HNO3', 'Scheidewasser', 'Industriesäure'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzend UND stark oxidierend (brandfördernd)!',
      'Bildet rotbraune, hochgiftige nitrose Gase (verzögertes toxisches Lungenödem!).',
      'Kann brennbare Materialien (Holz, Stroh, Lappen, Ölbindemittel auf organischer Basis) spontan entzünden!',
    ],
    ppe: 'ZWINGEND PA + CSA Typ 1a! Niemals organische Bindemittel (Sägespäne) verwenden!',
    safetyRadius: 'Mind. 100 m (mit dem Wind arbeiten, Bevölkerung bei brauner Rauchwolke warnen).',
    firefighting: [
      'Umgebungsbrände mit viel Wasser bekämpfen, Behälter kühlen, Löschwasser zurückhalten.',
    ],
    leakageActions: [
      'Nur anorganisches, nicht brennbares Bindemittel (Sand, Vermiculit) verwenden! Kein Sägemehl!',
      'Kanalisation abdichten, nitrose Gase mit Sprühstrahl niederschlagen.',
    ],
    firstAid: [
      'Nach JEDEM Verdacht auf Einatmen nitroser Gase: absolute Ruhe, Sauerstoff, zwingend stationäre Überwachung in Klinik (Symptome oft erst Stunden später!).',
    ],
    decon: 'Vollständige Dekon-Stufe III.',
  },
  {
    unNumber: '2789',
    kemlerCode: '83',
    adrClass: '8',
    classificationCode: 'CF1',
    packingGroup: 'II',
    name: 'Essigsäure, Eisessig (> 80 %)',
    synonyms: ['Eisessig', 'Essigsäure-Konzentrat', 'CH3COOH'],
    state: 'Flüssig',
    hazards: [
      'Stark ätzend UND entzündbar (Flammpunkt ~40 °C)!',
      'Stechend riechende, stark reizende Dämpfe; kristallisiert unter 16 °C aus.',
    ],
    ppe: 'PA + CSA Typ 1a, Ex-Messgerät bei Erwärmung.',
    safetyRadius: 'Mind. 50 m absperren.',
    firefighting: [
      'Alkoholbeständigen Schaum, Sprühwasser oder Pulver verwenden.',
    ],
    leakageActions: [
      'Kanalisation abdichten, mit Chemikalienbinder aufnehmen, Zündquellen entfernen.',
    ],
    firstAid: [
      'Mit viel Wasser spülen, Frischluft, Rettungsdienst hinzuziehen.',
    ],
    decon: 'Gründliches Abspülen mit Wasser.',
  },
  {
    unNumber: '2582',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C1',
    packingGroup: 'III',
    name: 'Eisen(III)-chlorid, Lösung',
    synonyms: ['Fällungsmittel', 'Kläranlagen-Chemikalie', 'FeCl3'],
    state: 'Flüssig',
    hazards: [
      'Ätzend auf Haut, Augen und Metalle; stark färbend (braun-gelb).',
      'Häufiger Transport zu Klärwerken und Wasserwerken.',
    ],
    ppe: 'PA + säurefeste Schutzkleidung / CSA.',
    safetyRadius: 'Mind. 30 m – 50 m.',
    firefighting: [
      'Nicht brennbar; Behälter kühlen.',
    ],
    leakageActions: [
      'Kanalisation abdichten, mit Bindemittel eindämmen und abpumpen.',
    ],
    firstAid: [
      'Gründlich mit Wasser spülen, bei Augenkontakt sofort Notarzt.',
    ],
    decon: 'Mit Wasser abspülen, pH-Wert prüfen.',
  },
  {
    unNumber: '1760',
    kemlerCode: '80',
    adrClass: '8',
    classificationCode: 'C9',
    packingGroup: 'I / II / III',
    name: 'Ätzender flüssiger Stoff, n.a.g.',
    synonyms: ['Sammelbezeichnung Klasse 8', 'Reiniger-Konzentrat', 'Säure/Lauge unbekannt'],
    state: 'Flüssig',
    hazards: [
      'Sammelposition für ätzende Flüssigkeiten – genaue Bezeichnung im Beförderungspapier prüfen!',
      'Gefahr schwerer Haut-, Augen- und Atemwegsverätzungen.',
    ],
    ppe: 'PA + CSA Typ 1a bis zur eindeutigen Stoffbestimmung!',
    safetyRadius: 'Mind. 50 m – 100 m.',
    firefighting: [
      'Meist nicht brennbar; Löschwasser zurückhalten, Fachberater Chemie anfordern.',
    ],
    leakageActions: [
      'pH-Wert mit Indikatorpapier (unter CSA) prüfen, Kanalisation abdichten, nicht mischen.',
    ],
    firstAid: [
      'Sofort mit reichlich Wasser spülen, Beförderungspapiere an RD weitergeben.',
    ],
    decon: 'Dekon-Stufe III.',
  },

  // --- KLASSE 5: OXIDATIONSMITTEL ---
  {
    unNumber: '2014',
    kemlerCode: '58',
    adrClass: '5',
    classificationCode: 'OC1',
    packingGroup: 'II',
    name: 'Wasserstoffperoxid, wässrige Lösung (20 % – 60 %)',
    synonyms: ['H2O2', 'Bleichmittel', 'Peroxid', 'Desinfektionskonzentrat'],
    state: 'Flüssig',
    hazards: [
      'Stark oxidierend UND ätzend! Verursacht bei Hautkontakt typische schmerzhafte Weißfärbung.',
      'Kann sich bei Verunreinigung oder Hitze unter starker Sauerstoff- und Wärmeentwicklung zersetzen (Behälter-Berstgefahr!).',
      'Entzündet brennbare Materialien (Holz, Papier, Kleidung) bei Kontakt oder Trocknung!',
    ],
    ppe: 'PA + CSA Typ 1a! Keine organischen Bindemittel verwenden!',
    safetyRadius: 'Mind. 50 m – 100 m.',
    firefighting: [
      'Mit SEHR VIEL Wasser kühlen und verdünnen! Keine Schaum- oder Pulverlöscher auf Peroxid-Zersetzung.',
    ],
    leakageActions: [
      'Niemals Sägespäne/Ölbindemittel organischer Art nutzen (Brandgefahr!).',
      'Ausgelaufenes Peroxid großzügig mit Wasser verdünnen (wenn gewässerschonend auffangbar) oder mit sauberem Sand eindämmen.',
    ],
    firstAid: [
      'Kleidung sofort entfernen (kann sich beim Trocknen entzünden!), Haut/Augen sofort lange mit Wasser spülen.',
    ],
    decon: 'Kleidung und CSA gründlich mit viel Wasser abspülen!',
  },

  // --- KLASSE 4: ENTZÜNDBARE / WASSERREAKTIVE FESTSTOFFE ---
  {
    unNumber: '1325',
    kemlerCode: '40',
    adrClass: '4',
    classificationCode: 'F1',
    packingGroup: 'II / III',
    name: 'Entzündbarer organischer fester Stoff, n.a.g.',
    synonyms: ['Grillanzünder-Großtransport', 'Feste Brennstoffe', 'Kunststoffgranulat brennbar'],
    state: 'Fest',
    hazards: [
      'Leicht entzündbare Feststoffe; starke Hitze- und Rauchentwicklung.',
      'Staub kann explosionsfähige Gemische bilden.',
    ],
    ppe: 'Feuerschutzkleidung + PA.',
    safetyRadius: 'Mind. 50 m.',
    firefighting: [
      'Mit Sprühwasser oder Schaum ablöschen, Aufwirbeln von Stäuben (Vollstrahl!) vermeiden.',
    ],
    leakageActions: [
      'Zündquellen entfernen, verschüttetes Material trocken zusammenkehren und sichern.',
    ],
    firstAid: [
      'Bei Rauchgasinhalation Frischluft und RD-Abklärung.',
    ],
    decon: 'Standard-Einsatzstellenhygiene.',
  },
  {
    unNumber: '1402',
    kemlerCode: 'X423',
    adrClass: '4',
    classificationCode: 'W2',
    packingGroup: 'I / II',
    name: 'Calciumcarbid',
    synonyms: ['Karbid', 'CaC2', 'Wasserreaktiver Stoff'],
    state: 'Fest',
    waterReactive: true,
    hazards: [
      'GEFAHRNUMMER MIT „X“: Reagiert heftig mit Wasser und Luftfeuchtigkeit unter Bildung von hochentzündlichem Acetylengas!',
      'Hohe Explosionsgefahr bei Löschwassereinsatz!',
    ],
    ppe: 'Feuerschutzkleidung + PA, Ex-Messgerät.',
    safetyRadius: 'Mind. 100 m absperren, alle Zündquellen entfernen.',
    firefighting: [
      'KEIN WASSER UND KEINEN SCHAUM EINSETZEN!',
      'Nur mit Metallbrandpulver (Klasse D), trockenem Sand oder Zement abdecken/löschen.',
    ],
    leakageActions: [
      'Vor Regen und Nässe schützen (Plane!), trocken in luftdichte Metallfässer aufnehmen.',
    ],
    firstAid: [
      'Staub trocken abklopfen, danach Haut/Augen gründlich spülen (bildet alkalische Kalkmilch).',
    ],
    decon: 'Vor dem Waschen Staub trocken abbürsten!',
  },

  // --- KLASSE 6: GIFTIGE / MEDIZINISCHE STOFFE ---
  {
    unNumber: '3291',
    kemlerCode: '606',
    adrClass: '6',
    classificationCode: 'I3',
    packingGroup: 'II',
    name: 'Klinischer Abfall, unspezifiziert (medizinischer Abfall)',
    synonyms: ['Krankenhausabfall', 'Infektiöser Abfall', 'Kliniktransport', 'UKK-Abfall'],
    state: 'Fest / Flüssig in Behältern',
    hazards: [
      'Ansteckungsgefahr (Klasse 6.2) sowie Stich- und Schnittgefahr durch Kanülen/Instrumente.',
      'Keine Explosions- oder unmittelbare Gasgefahr.',
    ],
    ppe: 'Infektionsschutzkleidung (Einmalschutzanzug Typ 4B/5B/6B), FFP3-Maske bzw. PA, durchstichfeste Handschuhe, Schutzbrille.',
    safetyRadius: 'Mind. 25 m – 30 m, unbefugten Zutritt verhindern.',
    firefighting: [
      'Im Brandfall unter PA mit Wasser/Schaum löschen, Löschwasser zurückhalten.',
    ],
    leakageActions: [
      'Beschädigte Behälter nicht mit bloßen Händen anfassen; mit Greifzangen in dichte Überfässer umladen.',
      'Gesundheitsamt / Fachunternehmen für Klinikentsorgung hinzuziehen.',
    ],
    firstAid: [
      'Bei Stich-/Schnittverletzung sofortige Desinfektion und Vorstellung in der Notaufnahme (UKK Köln) zur Postexpositionsprophylaxe.',
    ],
    decon: 'Desinfektion von Stiefeln und Werkzeugen, Einmalschutzanzüge als infektiösen Abfall verpacken.',
  },
  {
    unNumber: '2810',
    kemlerCode: '60',
    adrClass: '6',
    classificationCode: 'T1',
    packingGroup: 'I / II / III',
    name: 'Giftiger organischer flüssiger Stoff, n.a.g.',
    synonyms: ['Industriegift flüssig', 'Pflanzenschutzmittel-Konzentrat', 'Sammelbezeichnung 6.1'],
    state: 'Flüssig',
    hazards: [
      'Giftig beim Einatmen, Verschlucken oder über Hautkontakt – Beförderungspapier prüfen!',
      'Stark wasser- und umweltgefährdend.',
    ],
    ppe: 'ZWINGEND PA + Chemikalienschutzanzug (CSA Typ 1a), Dekon-Platz Stufe III!',
    safetyRadius: 'Mind. 100 m absperren, Windrichtung beachten.',
    firefighting: [
      'Nur aus Deckung unter PA bekämpfen, Löschwasser zwingend zurückhalten (Gefahr giftiger Brandgase!).',
    ],
    leakageActions: [
      'Kanalisation sofort abdichten, mit Bindemittel eindämmen, Stoffdaten über TUIS / Giftnotruf abrufen.',
    ],
    firstAid: [
      'Unter Eigenschutz retten, kontaminierte Kleidung komplett entfernen, Haut spülen, Giftnotruf + Notarzt mit Stoffnamen alarmieren.',
    ],
    decon: 'Gründliche Dekontamination Stufe III inklusive Auffangen des Waschwassers.',
  },

  // --- KLASSE 9: VERSCHIEDENE GEFÄHRLICHE STOFFE (BATTERIEN, TROCKENEIS, BITUMEN, UMWELT) ---
  {
    unNumber: '3480',
    kemlerCode: '90',
    adrClass: '9',
    classificationCode: 'M4',
    packingGroup: '—',
    name: 'Lithium-Ionen-Batterien (lose / Großspeicher / E-Auto-Akkus)',
    synonyms: ['Li-Ion', 'E-Auto Batterie', 'Akku', 'Hochvoltbatterie', 'E-Bike Akku'],
    state: 'Fest (Energiespeicher)',
    hazards: [
      'Gefahr des „Thermal Runaway“ (thermisches Durchgehen) – extrem schnelle, schlagartige Brandausbreitung mit Stichflammen!',
      'Wiederentzündungsgefahr auch noch Stunden oder Tage nach dem ersten Löschen!',
      'Hochgiftige, ätzende Brandgase (u. a. Flusssäure/HF-Spuren möglich) und Stromschlaggefahr bei Hochvoltsystemen.',
    ],
    ppe: 'Vollständige Feuerschutzkleidung + PA zwingend! Wärmebildkamera, Abstand bei Ausgasung.',
    safetyRadius: 'Mind. 30 m – 50 m (Rauchfahne unbedingt meiden!).',
    firefighting: [
      'MASSIV und anhaltend mit VIEL Wasser kühlen (nur Kühlung stoppt das thermische Durchgehen!).',
      'Temperatur dauerhaft per Wärmebildkamera überwachen.',
      'Nach dem Löschen: Quarantäne-Abstellplatz im Freien (mind. 5 m Abstand) oder Abrollbehälter-Wasserbad / Löschcontainer nutzen.',
    ],
    leakageActions: [
      'Beschädigte Akkus nicht öffnen oder mechanisch quetschen; kontaminiertes Löschwasser nach Möglichkeit zurückhalten.',
    ],
    firstAid: [
      'Nach Rauchgasinhalation sofortige notärztliche Untersuchung (Reizgas-Symptomatik!).',
    ],
    decon: 'Einsatzstellenhygiene (Schwarz-Weiß-Trennung), verrußte Kleidung direkt verpacken.',
  },
  {
    unNumber: '3481',
    kemlerCode: '90',
    adrClass: '9',
    classificationCode: 'M4',
    packingGroup: '—',
    name: 'Lithium-Ionen-Batterien in Ausrüstungen / verpackt',
    synonyms: ['E-Scooter', 'Pedelec', 'Werkzeugakkus', 'Elektroniktransport'],
    state: 'Fest',
    hazards: [
      'Gleiche thermische Durchgeh- und Rückzündungsgefahr wie bei UN 3480.',
      'Bei Lager- oder LKW-Bränden schlagartige Durchzündung der Ladung möglich.',
    ],
    ppe: 'Feuerschutzkleidung + PA, Wärmebildkamera.',
    safetyRadius: 'Mind. 30 m – 50 m.',
    firefighting: [
      'Mit viel Wasser intensiv kühlen; einzelne brennende Akkus ggf. in mit Wasser gefülltes Fass/Behältnis tauchen.',
    ],
    leakageActions: [
      'Beschädigte Geräte separieren und im Freien unter Beobachtung (WBK) lagern.',
    ],
    firstAid: [
      'Rauchgas-Patienten mit Sauerstoff versorgen und klinisch abklären.',
    ],
    decon: 'Gründliche Einsatzstellenhygiene.',
  },
  {
    unNumber: '1845',
    kemlerCode: '90',
    adrClass: '9',
    classificationCode: 'M11',
    packingGroup: '—',
    name: 'Trockeneis (Kohlendioxid, fest)',
    synonyms: ['Kühltransport', 'CO2 fest', 'Labor-Kühlung'],
    state: 'Fest (-78,5 °C)',
    hazards: [
      'Extrem kalt (-78,5 °C) -> schwere Kälteverbrennungen bei bloßem Hautkontakt.',
      'Sublimiert direkt zu schwerem, geruchlosem CO₂-Gas -> Erstickungsgefahr in geschlossenen Laderäumen und Kellern!',
      'Berstgefahr in gasdicht verschlossenen Behältern durch Druckaufbau.',
    ],
    ppe: 'Kälteschutzhandschuhe; in unbelüfteten Laderäumen PA + O₂-Messgerät.',
    safetyRadius: 'Laderäume öffnen und mind. 15 Min. belüften vor dem Betreten.',
    firefighting: [
      'Nicht brennbar.',
    ],
    leakageActions: [
      'Für gute Belüftung sorgen, Trockeneis kontrolliert im Freien sublimieren lassen; niemals in geschlossene Behälter füllen.',
    ],
    firstAid: [
      'Bei Erfrierungen steril abdecken; bei CO₂-Ohnmacht unter PA retten und Sauerstoff geben.',
    ],
    decon: 'Nicht erforderlich.',
  },
  {
    unNumber: '3257',
    kemlerCode: '99',
    adrClass: '9',
    classificationCode: 'M9',
    packingGroup: 'III',
    name: 'Erwärmter flüssiger Stoff, n.a.g. (z. B. heißes Bitumen / Teer)',
    synonyms: ['Bitumen', 'Heißbitumen', 'Asphalt-Tankzug', 'Flüssigwachs'],
    state: 'Heißflüssig (150 °C – 240 °C)',
    hazards: [
      'EXTREME VERBRENNUNGSGEFAHR (Temperaturen bis > 200 °C) – klebt bei Hautkontakt fest!',
      'ACHTUNG BEI WASSERKONTAKT: Wasser verdampft schlagartig im heißen Bitumen -> heftiges Überschäumen / Dampfexplosion!',
      'Bei sehr hohen Temperaturen entzündbare Dämpfe möglich.',
    ],
    ppe: 'Vollständige Feuerschutzkleidung, Gesichtsschutz/Visier, bei Rauch PA.',
    safetyRadius: 'Mind. 30 m – 50 m absperren.',
    firefighting: [
      'KEINEN Wasser-Vollstrahl direkt in den heißen Tank oder die heiße Lache richten (Überschäumgefahr!).',
      'Nur mit Schaum, Pulver, CO₂ oder vorsichtigem Sprühnebel aus Abstand arbeiten.',
    ],
    leakageActions: [
      'Heißes Bitumen erstarrt beim Abkühlen von selbst! Mit Sand/Erde eindämmen und Kanalisation schützen.',
    ],
    firstAid: [
      'Festgeklebtes Bitumen NIEMALS von der Haut abreißen! Sofort lange mit kaltem Wasser kühlen, steril abdecken -> Verbrennungszentrum.',
    ],
    decon: 'Erstarrte Rückstände mechanisch von Geräten entfernen.',
  },
  {
    unNumber: '3082',
    kemlerCode: '90',
    adrClass: '9',
    classificationCode: 'M6',
    packingGroup: 'III',
    name: 'Umweltgefährdender Stoff, flüssig, n.a.g.',
    synonyms: ['Umweltgefährdend flüssig', 'Öl-Gemisch', 'Industriechemikalie WGK 3'],
    state: 'Flüssig',
    hazards: [
      'Hohe Gefahr für Gewässer, Boden und Kläranlagen (Fisch- und Wasserorganismengift).',
      'Genaue Stoffbezeichnung im Beförderungspapier nachlesen!',
    ],
    ppe: 'Einsatzschutzkleidung, flüssigkeitsdichte Handschuhe; bei unbekanntem Stoff/Dämpfen PA.',
    safetyRadius: 'Mind. 30 m, Schwerpunkt Gewässerschutz.',
    firefighting: [
      'Meist schwer entzündbar; bei Brand Löschwasser zwingend auffangen!',
    ],
    leakageActions: [
      'Sofort Gullys und Einläufe abdichten, Ölsperren auf nahen Gewässern setzen, Flüssigkeit mit Bindemittel aufnehmen und Umweltbehörde verständigen.',
    ],
    firstAid: [
      'Haut mit Wasser und Seife reinigen, bei Augenkontakt spülen.',
    ],
    decon: 'Bindemittel und verschmutzte Materialien dicht verpacken.',
  },
  {
    unNumber: '3077',
    kemlerCode: '90',
    adrClass: '9',
    classificationCode: 'M7',
    packingGroup: 'III',
    name: 'Umweltgefährdender Stoff, fest, n.a.g.',
    synonyms: ['Umweltgefährdend fest', 'Granulat', 'Industriepulver'],
    state: 'Fest',
    hazards: [
      'Gewässer- und bodengefährdend – darf nicht ausgewaschen und in die Kanalisation gespült werden.',
      'Staubentwicklung vermeiden.',
    ],
    ppe: 'Einsatzschutzkleidung, Staubmaske (FFP3) oder PA bei starker Staubentwicklung.',
    safetyRadius: 'Mind. 25 m – 30 m.',
    firefighting: [
      'Sprühwasser sparsam einsetzen, Löschwasser unbedingt zurückhalten.',
    ],
    leakageActions: [
      'Trocken zusammenkehren, in dichte Fässer füllen, vor Regen abdecken.',
    ],
    firstAid: [
      'Staub abwaschen, Augen spülen.',
    ],
    decon: 'Staub trocken abbürsten, danach Hände und Ausrüstung reinigen.',
  },
  {
    unNumber: '3268',
    kemlerCode: '90',
    adrClass: '9',
    classificationCode: 'M5',
    packingGroup: '—',
    name: 'Sicherheitseinrichtungen, elektrisch ausgelöst (Airbags / Gurtstraffer)',
    synonyms: ['Airbag', 'Gurtstraffer', 'Pyrotechnische Kfz-Teile'],
    state: 'Gegenstand',
    hazards: [
      'Pyrotechnische Auslösung bei Hitze, Kurzschluss oder mechanischer Gewalt -> Verletzungsgefahr durch umherfliegende Teile.',
    ],
    ppe: 'Feuerschutzkleidung + PA bei Brand, Schutzbrille/Visier.',
    safetyRadius: 'Mind. 30 m bei Fahrzeug-/LKW-Brand.',
    firefighting: [
      'Aus geschützter Stellung mit viel Wasser löschen.',
    ],
    leakageActions: [
      'Unbeschädigte Kartons sichern, nicht an elektrischen Kontakten hantieren.',
    ],
    firstAid: [
      'Bei mechanischen Verletzungen oder Knalltrauma RD-Versorgung.',
    ],
    decon: 'Standard-Hygiene.',
  },
];

export const GAMS_RULE_STEPS = [
  {
    letter: 'G',
    title: 'Gefahr erkennen',
    color: 'text-amber-400 border-amber-500/40 bg-amber-500/10',
    points: [
      'Warntafeln (Kemler-Zahl / UN-Nummer), Gefahrzettel und Beförderungspapiere aus sicherer Entfernung (Fernglas!) ablesen.',
      'Windrichtung, Ausbreitung von Dämpfen/Nebel, Gerüche, Zischen oder Verfärbungen beachten.',
    ],
  },
  {
    letter: 'A',
    title: 'Absperren',
    color: 'text-red-400 border-red-500/40 bg-red-500/10',
    points: [
      'Gefahrenbereich sofort großräumig absperren (Standard mind. 50 m, bei Gasen/Reizstoffen 100 m+), mit dem Wind annähern.',
      'Absperrbereich (mind. 100 m) für unbeteiligte Personen sichern, Zündquellen beseitigen.',
    ],
  },
  {
    letter: 'M',
    title: 'Menschenrettung durchführen',
    color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10',
    points: [
      'Sofortrettung nur unter angemessenem Eigenschutz (mind. vollständige Schutzkleidung + PA, bei Kontaktgefahr CSA).',
      'Not-Dekontamination (Not-Dekon) für gerettete Personen und eingesetzte Trupps sofort sicherstellen!',
    ],
  },
  {
    letter: 'S',
    title: 'Spezialkräfte anfordern',
    color: 'text-sky-400 border-sky-500/40 bg-sky-500/10',
    points: [
      'Frühzeitig ABC-Zug / Gefahrstoffzug, Dekon-P/G, Messleitkomponente, Fachberater Chemie (TUIS) und Rettungsdienst (MANV/UKK) nachfordern.',
      'Bei Gewässereintrag sofort Untere Wasserbehörde / Umweltamt alarmieren.',
    ],
  },
];
