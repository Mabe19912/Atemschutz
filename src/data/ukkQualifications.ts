export interface UkkRdProfile {
  primaryQualification: string;
  qualifications: string[];
  rdTrainingValidUntil: string;
  lastRdTrainingDate: string;
}

export const UKK_PRIMARY_QUALIFICATIONS = [
  'Rettungshelfer (RH)',
  'Rettungssanitäter (RS)',
  'Notfallsanitäter (NotSan)',
  'Notarzt (NA)',
  'Leitender Notarzt (LNA)',
  'OrgL Rettungsdienst',
  'Praxisanleiter RD',
  'Disponent UKK / Leitstelle',
] as const;

export const UKK_TRAINING_CERTIFICATES = [
  'ITW-Qualifikation',
  'PHTLS / ITLS',
  'ACLS / ALS',
  'PALS / EPLS',
  'MANV / mSTaRT',
  'OrgL RD',
  'LNA',
  'UKK Todesfeststellung',
  'Disponent RD / FW',
  'Praxisanleiter RD',
  'RTH / Luftrettung',
  'Einsatzfahrtentraining',
] as const;

export const UKK_STATION_PRESETS = [
  'Unfallklinikum Köln (UKK)',
  'NEF-Standort UKK',
  'RTW-Wache UKK',
  'ITW-Standort UKK',
  'Notaufnahme / Schockraum',
  'Disponenten-Leitstand UKK',
  'Einsatzleitung RD',
] as const;

export const DEFAULT_UKK_TRAINING_VALID_UNTIL = '2027-12-31';

export function getDefaultLastRdTrainingDate(): string {
  return new Date().toISOString().slice(0, 10);
}
