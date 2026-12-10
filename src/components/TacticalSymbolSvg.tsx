import React from 'react';
import type { TacticalSymbolIconKind } from '../types/tacticalMap';

interface TacticalSymbolSvgProps {
  icon: TacticalSymbolIconKind;
  shortCode: string;
  count?: number;
  className?: string;
}

/**
 * Authentische Taktische Zeichen nach deutscher DV 102 / FwDV 100 / mSTaRT
 * optimiert für hohen Kontrast auf weißer Lagekarten-Unterlage.
 */
export const TacticalSymbolSvg: React.FC<TacticalSymbolSvgProps> = ({
  icon,
  shortCode,
  count,
  className = 'w-16 h-12',
}) => {
  const code = (shortCode || '').slice(0, 9);

  // 1. Fahrzeuge (DV 102 Fahrzeug-Grundzeichen: Rechteck mit 2 Rädern unten)
  if (icon === 'veh_fw' || icon === 'veh_rd' || icon === 'veh_fued') {
    const isFw = icon === 'veh_fw';
    const isFued = icon === 'veh_fued';
    const fill = isFw ? '#DC2626' : isFued ? '#F59E0B' : '#FFFFFF';
    const stroke = isFw ? '#7F1D1D' : isFued ? '#78350F' : '#DC2626';
    const textColor = isFw ? '#FFFFFF' : '#0F172A';
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        {/* Fahrzeugkörper nach DV 102 */}
        <path
          d="M 8 10 L 80 10 L 80 42 Q 44 37 8 42 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Rotes Kreuz für RD-Fahrzeuge */}
        {icon === 'veh_rd' && (
          <g>
            <rect x="13" y="19" width="12" height="4" fill="#DC2626" rx="0.5" />
            <rect x="17" y="15" width="4" height="12" fill="#DC2626" rx="0.5" />
          </g>
        )}
        {/* Führungslinie für FüD/ELW */}
        {isFued && <line x1="8" y1="16" x2="80" y2="16" stroke="#78350F" strokeWidth="2.4" />}
        {/* Räder */}
        <circle cx="22" cy="48" r="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.8" />
        <circle cx="66" cy="48" r="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.8" />
        <text
          x={icon === 'veh_rd' ? '53' : '44'}
          y="30"
          textAnchor="middle"
          fill={textColor}
          fontSize={code.length > 6 ? '11' : '13'}
          fontWeight="800"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // Rettungshubschrauber (RTH)
  if (icon === 'veh_rth') {
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        <line x1="16" y1="10" x2="72" y2="10" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
        <line x1="44" y1="10" x2="44" y2="18" stroke="#0F172A" strokeWidth="2.8" />
        <rect x="12" y="18" width="64" height="28" rx="8" fill="#FFFFFF" stroke="#DC2626" strokeWidth="2.8" />
        <rect x="18" y="29" width="12" height="4" fill="#DC2626" />
        <rect x="22" y="25" width="4" height="12" fill="#DC2626" />
        <text
          x="52"
          y="36"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="13"
          fontWeight="800"
          fontFamily="ui-monospace, monospace"
        >
          {code || 'RTH'}
        </text>
        <line x1="20" y1="52" x2="68" y2="52" stroke="#0F172A" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    );
  }

  // 2. Triage / Sichtung (mSTaRT SK I-IV & EX)
  if (
    icon === 'triage_sk1' ||
    icon === 'triage_sk2' ||
    icon === 'triage_sk3' ||
    icon === 'triage_sk4' ||
    icon === 'triage_ex'
  ) {
    const palette: Record<
      typeof icon,
      { bg: string; border: string; text: string; badgeBg: string; badgeText: string; tag: string }
    > = {
      triage_sk1: {
        bg: '#DC2626',
        border: '#7F1D1D',
        text: '#FFFFFF',
        badgeBg: '#FFFFFF',
        badgeText: '#B91C1C',
        tag: 'SK I',
      },
      triage_sk2: {
        bg: '#FACC15',
        border: '#854D0E',
        text: '#0F172A',
        badgeBg: '#0F172A',
        badgeText: '#FEF08A',
        tag: 'SK II',
      },
      triage_sk3: {
        bg: '#16A34A',
        border: '#14532D',
        text: '#FFFFFF',
        badgeBg: '#FFFFFF',
        badgeText: '#15803D',
        tag: 'SK III',
      },
      triage_sk4: {
        bg: '#2563EB',
        border: '#1E3A8A',
        text: '#FFFFFF',
        badgeBg: '#FFFFFF',
        badgeText: '#1D4ED8',
        tag: 'SK IV',
      },
      triage_ex: {
        bg: '#0F172A',
        border: '#020617',
        text: '#FFFFFF',
        badgeBg: '#FFFFFF',
        badgeText: '#0F172A',
        tag: 'EX',
      },
    };
    const p = palette[icon];
    const displayCount = typeof count === 'number' && count > 0 ? count : 1;
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        {/* Triage-Karte (Anhängekarte mit abgeschrägter Ecke) */}
        <path
          d="M 8 10 L 72 10 L 80 18 L 80 50 L 8 50 Z"
          fill={p.bg}
          stroke={p.border}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="71" cy="18" r="2.5" fill="#FFFFFF" stroke={p.border} strokeWidth="1.2" />
        <text
          x="33"
          y="29"
          textAnchor="middle"
          fill={p.text}
          fontSize="13"
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {p.tag}
        </text>
        <text
          x="33"
          y="43"
          textAnchor="middle"
          fill={p.text}
          fontSize="9"
          fontWeight="700"
          opacity="0.92"
        >
          TRIAGE
        </text>
        {/* Patientenanzahl-Zähler */}
        <rect x="54" y="24" width="22" height="20" rx="4" fill={p.badgeBg} />
        <text
          x="65"
          y="38"
          textAnchor="middle"
          fill={p.badgeText}
          fontSize="12"
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {displayCount}x
        </text>
      </svg>
    );
  }

  // 3. Feuerwehr Führung (EL, AL, EAL, FüSt, AS-SP, BR, SP)
  if (
    icon === 'fw_el' ||
    icon === 'fw_al' ||
    icon === 'fw_eal' ||
    icon === 'fw_elw_point' ||
    icon === 'fw_as_sp' ||
    icon === 'fw_br' ||
    icon === 'fw_sp'
  ) {
    const isPlace = icon === 'fw_as_sp' || icon === 'fw_br' || icon === 'fw_sp';
    if (isPlace) {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <circle
            cx="44"
            cy="30"
            r="23"
            fill={icon === 'fw_as_sp' ? '#FEF3C7' : '#FFFFFF'}
            stroke="#DC2626"
            strokeWidth="3"
          />
          <text
            x="44"
            y="34"
            textAnchor="middle"
            fill="#991B1B"
            fontSize={code.length > 4 ? '11' : '14'}
            fontWeight="900"
            fontFamily="ui-monospace, monospace"
          >
            {code}
          </text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        {/* DV 102 Führungseinrichtung: gelbes Rechteck mit Flaggenmast / Balken */}
        <line x1="12" y1="54" x2="12" y2="10" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="12" y="10" width="66" height="34" fill="#FACC15" stroke="#0F172A" strokeWidth="2.8" />
        <rect x="12" y="10" width="66" height="8" fill="#DC2626" />
        <text
          x="45"
          y="36"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="14"
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // 4. Feuerwehr Einheiten & Trupps (DV 102 Taktische Einheiten mit Punkten oben)
  if (
    icon === 'fw_trupp' ||
    icon === 'fw_staffel' ||
    icon === 'fw_gruppe' ||
    icon === 'fw_zug' ||
    icon === 'fw_angriffstrupp' ||
    icon === 'fw_wassertrupp' ||
    icon === 'fw_schlauchtrupp' ||
    icon === 'fw_sicherungstrupp' ||
    icon === 'fw_dlk_unit'
  ) {
    const dots =
      icon === 'fw_zug' ? 3 : icon === 'fw_gruppe' ? 2 : icon === 'fw_staffel' ? 1 : 0;
    const isTrupp =
      icon === 'fw_trupp' ||
      icon === 'fw_angriffstrupp' ||
      icon === 'fw_wassertrupp' ||
      icon === 'fw_schlauchtrupp' ||
      icon === 'fw_sicherungstrupp';
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        {/* Taktische Größenordnung oben nach DV 102 */}
        {isTrupp && <circle cx="44" cy="9" r="3.2" fill="#0F172A" />}
        {dots === 1 && <circle cx="44" cy="9" r="3.6" fill="#DC2626" stroke="#0F172A" strokeWidth="1.2" />}
        {dots === 2 && (
          <>
            <circle cx="37" cy="9" r="3.5" fill="#0F172A" />
            <circle cx="51" cy="9" r="3.5" fill="#0F172A" />
          </>
        )}
        {dots === 3 && (
          <>
            <circle cx="31" cy="9" r="3.5" fill="#0F172A" />
            <circle cx="44" cy="9" r="3.5" fill="#0F172A" />
            <circle cx="57" cy="9" r="3.5" fill="#0F172A" />
          </>
        )}
        <rect
          x="10"
          y="16"
          width="68"
          height="36"
          rx="2"
          fill="#DC2626"
          stroke="#7F1D1D"
          strokeWidth="2.8"
        />
        {/* Feuerwehr-Dreieck / Schlauchsymbol links dezent */}
        {icon === 'fw_dlk_unit' && (
          <line x1="16" y1="44" x2="32" y2="24" stroke="#FEF08A" strokeWidth="2.6" strokeLinecap="round" />
        )}
        <text
          x="44"
          y="39"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={code.length > 4 ? '12' : '15'}
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // 5. Gefahren & Schadenslage
  if (
    icon === 'hazard_fire' ||
    icon === 'hazard_spread' ||
    icon === 'hazard_abc' ||
    icon === 'hazard_ex' ||
    icon === 'hazard_collapse' ||
    icon === 'hazard_person' ||
    icon === 'hazard_smoke'
  ) {
    if (icon === 'hazard_fire') {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <path
            d="M 44 6 C 54 18, 66 25, 62 40 C 60 49, 53 54, 44 54 C 35 54, 26 48, 26 38 C 26 27, 34 21, 36 14 C 38 19, 41 21, 41 21 C 41 15, 42 10, 44 6 Z"
            fill="#DC2626"
            stroke="#7F1D1D"
            strokeWidth="2.4"
          />
          <path
            d="M 44 26 C 50 33, 53 39, 50 46 C 48 50, 40 50, 38 45 C 36 40, 40 34, 44 26 Z"
            fill="#FACC15"
          />
        </svg>
      );
    }
    if (icon === 'hazard_smoke') {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <path
            d="M 22 44 C 14 44, 12 34, 19 30 C 19 21, 29 16, 38 20 C 44 13, 58 14, 62 23 C 71 24, 74 34, 68 41 C 65 44, 61 44, 57 44 Z"
            fill="#64748B"
            stroke="#1E293B"
            strokeWidth="2.5"
          />
          <text x="44" y="36" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">
            RAUCH
          </text>
        </svg>
      );
    }
    if (icon === 'hazard_person') {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <polygon points="44,6 76,52 12,52" fill="#FEF2F2" stroke="#DC2626" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="44" cy="24" r="5" fill="#DC2626" />
          <path d="M 35 45 C 35 36, 53 36, 53 45" fill="none" stroke="#DC2626" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    }
    const bg = icon === 'hazard_abc' ? '#F59E0B' : icon === 'hazard_ex' ? '#FEF08A' : '#FEE2E2';
    const stroke = icon === 'hazard_abc' ? '#78350F' : '#DC2626';
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        <polygon points="44,6 78,52 10,52" fill={bg} stroke={stroke} strokeWidth="3" strokeLinejoin="round" />
        <text
          x="44"
          y="44"
          textAnchor="middle"
          fill="#0F172A"
          fontSize={code.length > 4 ? '10' : '13'}
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // 6. Wasser & Technik (Blau nach DV 102)
  if (
    icon === 'water_hydrant_u' ||
    icon === 'water_hydrant_o' ||
    icon === 'water_open' ||
    icon === 'water_pump' ||
    icon === 'water_c_rohr' ||
    icon === 'water_b_rohr' ||
    icon === 'water_foam' ||
    icon === 'water_riegel' ||
    icon === 'tech_light'
  ) {
    if (icon === 'water_hydrant_u' || icon === 'water_hydrant_o') {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <circle cx="44" cy="30" r="22" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="3" />
          <text
            x="44"
            y="29"
            textAnchor="middle"
            fill="#1D4ED8"
            fontSize="16"
            fontWeight="900"
            fontFamily="ui-monospace, monospace"
          >
            H
          </text>
          <text
            x="44"
            y="43"
            textAnchor="middle"
            fill="#1E3A8A"
            fontSize="10"
            fontWeight="800"
          >
            {icon === 'water_hydrant_u' ? 'UNTERFL.' : 'ÜBERFL.'}
          </text>
        </svg>
      );
    }
    if (icon === 'water_open') {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <rect x="10" y="12" width="68" height="36" rx="6" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2.8" />
          <path
            d="M 18 33 Q 26 26, 34 33 T 50 33 T 66 33"
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M 18 41 Q 26 34, 34 41 T 50 41 T 66 41"
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <text x="44" y="23" textAnchor="middle" fill="#1E3A8A" fontSize="9.5" fontWeight="800">
            SAUGSTELLE
          </text>
        </svg>
      );
    }
    if (icon === 'water_c_rohr' || icon === 'water_b_rohr' || icon === 'water_foam') {
      return (
        <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
          <line x1="12" y1="30" x2="64" y2="30" stroke="#1D4ED8" strokeWidth="4" strokeLinecap="round" />
          <polygon points="78,30 58,18 58,42" fill={icon === 'water_foam' ? '#F59E0B' : '#2563EB'} />
          <text
            x="38"
            y="20"
            textAnchor="middle"
            fill="#0F172A"
            fontSize="11"
            fontWeight="900"
            fontFamily="ui-monospace, monospace"
          >
            {code}
          </text>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        <rect
          x="10"
          y="12"
          width="68"
          height="36"
          rx="4"
          fill={icon === 'tech_light' ? '#FEF9C3' : '#EFF6FF'}
          stroke={icon === 'tech_light' ? '#CA8A04' : '#1D4ED8'}
          strokeWidth="2.8"
        />
        <text
          x="44"
          y="35"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="12"
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // 7. Rettungsdienst Führung, MANV & Infrastruktur (Weiß/Rot/Gelb nach DV 102)
  if (icon === 'rd_rth_pad') {
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        <circle cx="44" cy="30" r="23" fill="#FEF08A" stroke="#0F172A" strokeWidth="3" />
        <text
          x="44"
          y="39"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="26"
          fontWeight="900"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          H
        </text>
      </svg>
    );
  }

  if (icon === 'rd_lna' || icon === 'rd_orgl' || icon === 'rd_el' || icon === 'rd_al') {
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        <line x1="12" y1="54" x2="12" y2="10" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="12" y="10" width="66" height="34" fill="#FFFFFF" stroke="#0F172A" strokeWidth="2.8" />
        <rect x="12" y="10" width="66" height="8" fill={icon === 'rd_lna' ? '#DC2626' : '#F59E0B'} />
        <rect x="17" y="27" width="12" height="4" fill="#DC2626" />
        <rect x="21" y="23" width="4" height="12" fill="#DC2626" />
        <text
          x="52"
          y="35"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="13"
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // RD Einrichtungen & SEG (PA, BHP, VSS, RMHP, Sichtung, Betreuung, PSNV, Dekon-V, SEG)
  const isFacility =
    icon === 'rd_pa' ||
    icon === 'rd_bhp' ||
    icon === 'rd_vss' ||
    icon === 'rd_rmhp' ||
    icon === 'rd_sichtung' ||
    icon === 'rd_betreuung' ||
    icon === 'rd_psnv' ||
    icon === 'rd_dekon_v' ||
    icon === 'rd_transport';

  if (isFacility) {
    const stroke = icon === 'rd_dekon_v' ? '#B45309' : icon === 'rd_psnv' ? '#7C3AED' : '#DC2626';
    const fill =
      icon === 'rd_dekon_v' ? '#FEF3C7' : icon === 'rd_psnv' ? '#F5F3FF' : '#FFFFFF';
    return (
      <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
        {/* DV 102 Einrichtung: Rechteck mit schrägem Dach / Rahmen */}
        <path
          d="M 10 18 L 44 7 L 78 18 L 78 50 L 10 50 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <rect x="16" y="29" width="11" height="3.5" fill={stroke} />
        <rect x="19.75" y="25.25" width="3.5" height="11" fill={stroke} />
        <text
          x="50"
          y="37"
          textAnchor="middle"
          fill="#0F172A"
          fontSize={code.length > 5 ? '10.5' : '12.5'}
          fontWeight="900"
          fontFamily="ui-monospace, monospace"
        >
          {code}
        </text>
      </svg>
    );
  }

  // Fallback SEG / RD Einheit
  return (
    <svg viewBox="0 0 88 60" className={className} aria-hidden="true">
      <rect x="10" y="12" width="68" height="36" rx="2" fill="#FFFFFF" stroke="#DC2626" strokeWidth="2.8" />
      <rect x="15" y="28" width="12" height="4" fill="#DC2626" />
      <rect x="19" y="24" width="4" height="12" fill="#DC2626" />
      <text
        x="52"
        y="35"
        textAnchor="middle"
        fill="#0F172A"
        fontSize={code.length > 5 ? '10.5' : '13'}
        fontWeight="900"
        fontFamily="ui-monospace, monospace"
      >
        {code}
      </text>
    </svg>
  );
};
