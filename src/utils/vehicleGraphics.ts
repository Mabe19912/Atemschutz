export interface VehicleGraphicMatch {
  src: string;
  label: string;
}

const VEHICLE_GRAPHIC_ASSETS = {
  chefBergrettung: {
    src: '/assets/aistudio/CHEF_sein_AUTO_ed722470.png',
    label: 'Bergrettung / Chef-Fahrzeug',
  },
  kdowLeitung: {
    src: '/assets/aistudio/KDOW_Leitung_897ac899.png',
    label: 'KdoW Feuerwehr Leitung',
  },
  elw1: {
    src: '/assets/aistudio/Einsatzleitwagen_1_f1f2c64f.png',
    label: 'Einsatzleitwagen 1 (ELW 1)',
  },
  dlk: {
    src: '/assets/aistudio/Drehleiter_59f5e46d.png',
    label: 'Drehleiter (DLK)',
  },
  tlf3000: {
    src: '/assets/aistudio/TLF3000_4ad3ad44.png',
    label: 'Tanklöschfahrzeug (TLF 3000)',
  },
  gwl: {
    src: '/assets/aistudio/GWL_337b9df4.png',
    label: 'Gerätewagen Logistik (GW-L)',
  },
  hlf20: {
    src: '/assets/aistudio/HLF20_f4a687ec.png',
    label: 'Hilfeleistungslöschgruppenfahrzeug (HLF)',
  },
  lf: {
    src: '/assets/aistudio/L_schgruppenfahrzeug_19dfb157.png',
    label: 'Löschgruppenfahrzeug (LF)',
  },
} as const;

/**
 * Ordnet einem Fahrzeug anhand von Funkrufname und Fahrzeugtyp die passende
 * Feuerwehr-Köln-Fahrzeuggrafik zu. Nicht übereinstimmende Fahrzeuge bleiben
 * bewusst frei (null).
 */
export function getVehicleGraphic(vehicle: {
  callsign?: string;
  vehicleType?: string;
}): VehicleGraphicMatch | null {
  const combined = `${vehicle.callsign || ''} ${vehicle.vehicleType || ''}`
    .replace(/\s+/g, ' ')
    .trim();

  if (!combined) return null;

  // 1. Bergrettung / Chef-Pickup (Amarok)
  if (
    /\b(bergrettung|bergwacht|gw[\s-]*berg|amarok|pick[\s-]*up|chef[\s-]*auto|chef|direktor|amtsleiter)\b/i.test(
      combined
    )
  ) {
    return VEHICLE_GRAPHIC_ASSETS.chefBergrettung;
  }

  // 2. KdoW Feuerwehr Leitung (nicht LNA/OrgL RD)
  if (
    !/\b(lna|orgl)\b/i.test(combined) &&
    (/\b(kdow|kommandowagen|kdo[\s-]*w|fw[\s-]*leitung|feuerwehr[\s-]*leitung|amtsleitung|direktionsdienst|a[\s-]*dienst|b[\s-]*dienst|c[\s-]*dienst)\b/i.test(
      combined
    ) ||
      (/\bleitung\b/i.test(combined) && !/\b(einsatzleit|elw)\b/i.test(combined)))
  ) {
    return VEHICLE_GRAPHIC_ASSETS.kdowLeitung;
  }

  // 3. Einsatzleitwagen 1 (strikt ELW 1 – nicht ELW 2)
  if (
    /\b(elw[\s.-]*1(?:\b|[.\s/-]\d)|elw1\b|einsatzleitwagen[\s.-]*1(?:\b|[.\s/-]\d))/i.test(
      combined
    )
  ) {
    return VEHICLE_GRAPHIC_ASSETS.elw1;
  }

  // 4. Drehleiter (DLK / DLAK)
  if (/\b(dlk|dlak|dla\(?k\)?|drehleiter)\b/i.test(combined)) {
    return VEHICLE_GRAPHIC_ASSETS.dlk;
  }

  // 5. Tanklöschfahrzeug (TLF / TLF 3000)
  if (/\b(tlf[\s-]*\d*|tankl[öo]schfahrzeug)\b/i.test(combined)) {
    return VEHICLE_GRAPHIC_ASSETS.tlf3000;
  }

  // 6. Gerätewagen Logistik (GW-L / GWL)
  if (
    /\b(gw[\s-]*l[\s-]*\d*|gwl[\s-]*\d*|gw[\s-]*logistik|ger[äa]tewagen[\s-]*logistik)\b/i.test(
      combined
    )
  ) {
    return VEHICLE_GRAPHIC_ASSETS.gwl;
  }

  // 7. Hilfeleistungslöschgruppenfahrzeug (HLF / HLF 20)
  if (
    /\b(hlf[\s-]*\d*|hilfeleistungsl[öo]schgruppenfahrzeug|hilfeleistungsl[öo]schfahrzeug)\b/i.test(
      combined
    )
  ) {
    return VEHICLE_GRAPHIC_ASSETS.hlf20;
  }

  // 8. Löschgruppenfahrzeug (LF – nur echtes LF, kein HLF/TLF/WLF/MLF/KLF)
  if (/\b(lf[\s-]*\d*|lf[\s-]*kats|l[öo]schgruppenfahrzeug)\b/i.test(combined)) {
    return VEHICLE_GRAPHIC_ASSETS.lf;
  }

  return null;
}
