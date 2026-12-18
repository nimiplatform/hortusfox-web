import type { BotanicalIllustrationId } from '../hortus/types';

export interface BotanicalIllustrationProps {
  readonly kind: BotanicalIllustrationId;
  readonly className?: string;
  readonly label?: string;
}

const BACKDROP_PALETTE: Record<BotanicalIllustrationId, [string, string]> = {
  monstera: ['#e3f2e8', '#cde6d5'],
  calathea: ['#e3f0ee', '#c8e3df'],
  'fiddle-leaf': ['#eaf2e3', '#d4e5c8'],
  pothos: ['#eff3df', '#dce8bf'],
  rosemary: ['#e6f0ec', '#cfe2db'],
  'peace-lily': ['#e7f2ef', '#d0e6df'],
  fern: ['#e4f3e6', '#c8e6cd'],
  succulent: ['#eaf2eb', '#d2e4d5'],
  orchid: ['#f3ebf2', '#e4d5e3'],
  herb: ['#e7f4e4', '#cde7c7'],
  generic: ['#e6f2e8', '#cee4d3'],
};

export function BotanicalIllustration({
  kind,
  className = 'w-full h-full',
  label,
}: BotanicalIllustrationProps) {
  const [bgStart, bgEnd] = BACKDROP_PALETTE[kind] ?? BACKDROP_PALETTE.generic;
  const gradId = `hf-bg-${kind}`;

  return (
    <svg
      viewBox="0 0 240 168"
      role="img"
      aria-label={label ?? `${kind} botanical illustration`}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={bgStart} />
          <stop offset="100%" stopColor={bgEnd} />
        </linearGradient>
      </defs>

      <rect width="240" height="168" fill={`url(#${gradId})`} />
      {/* Subtle botanical floor shadow */}
      <ellipse cx="120" cy="147" rx="44" ry="7" fill="#1e3c2a" opacity="0.14" />

      {kind === 'monstera' && (
        <g>
          {/* Stems */}
          <path d="M120 116 C115 95 96 76 80 62" stroke="#2d6e47" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M120 116 C125 90 144 72 162 56" stroke="#235a38" strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M120 116 C120 88 122 60 120 34" stroke="#317b4e" strokeWidth="4" fill="none" strokeLinecap="round" />
          {/* Left fenestrated leaf */}
          <path
            d="M84 68 C58 58 54 34 78 28 C96 24 106 42 102 64 C98 72 90 72 84 68 Z"
            fill="#2f8551"
          />
          <path d="M66 47 L78 49 M70 36 L82 41 M94 42 L86 48" stroke={bgStart} strokeWidth="3.2" strokeLinecap="round" />
          {/* Right fenestrated leaf */}
          <path
            d="M154 64 C180 56 186 30 162 24 C144 20 132 38 136 60 C140 68 148 68 154 64 Z"
            fill="#256d42"
          />
          <path d="M174 44 L161 46 M170 33 L157 38 M145 40 L153 45" stroke={bgEnd} strokeWidth="3.2" strokeLinecap="round" />
          {/* Top center crown leaf */}
          <path
            d="M120 14 C142 18 148 44 134 62 C126 70 114 70 106 62 C92 44 98 18 120 14 Z"
            fill="#38985d"
          />
          <path d="M120 20 L120 64" stroke="#7fd19d" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M103 37 L113 40 M137 37 L127 40 M105 50 L114 51 M135 50 L126 51" stroke={bgStart} strokeWidth="3" strokeLinecap="round" />
          {/* Terracotta pot */}
          <path d="M88 112 H152 L144 146 H96 Z" fill="#c26f47" />
          <rect x="83" y="106" width="74" height="10" rx="4" fill="#d48057" />
        </g>
      )}

      {kind === 'calathea' && (
        <g>
          {/* Broad orbifolia stems */}
          <path d="M120 116 C105 94 86 78 72 64" stroke="#3c7d63" strokeWidth="3.5" fill="none" />
          <path d="M120 116 C135 94 156 78 168 62" stroke="#2f6b53" strokeWidth="3.5" fill="none" />
          <path d="M120 116 L120 50" stroke="#3d876a" strokeWidth="3.5" fill="none" />
          {/* Round silvery-striped leaves */}
          <ellipse cx="76" cy="58" rx="28" ry="22" transform="rotate(-18 76 58)" fill="#469676" />
          <path d="M56 54 Q76 48 96 62 M58 62 Q76 58 92 69 M62 46 Q78 42 94 53" stroke="#cdeae0" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <ellipse cx="164" cy="58" rx="28" ry="22" transform="rotate(18 164 58)" fill="#367f63" />
          <path d="M144 62 Q164 48 184 54 M148 69 Q164 58 182 62 M146 53 Q162 42 178 46" stroke="#c3e5da" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <ellipse cx="120" cy="40" rx="31" ry="24" fill="#52a987" />
          <path d="M96 36 Q120 26 144 36 M94 46 Q120 36 146 46 M102 27 Q120 20 138 27" stroke="#daf2ea" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          {/* Cream ceramic pot */}
          <path d="M89 112 H151 L145 146 H95 Z" fill="#f3eee6" stroke="#c9bfb2" strokeWidth="2" />
          <path d="M92 128 H148" stroke="#629c84" strokeWidth="3" opacity="0.55" />
        </g>
      )}

      {kind === 'fiddle-leaf' && (
        <g>
          {/* Woody trunk */}
          <path d="M120 114 L120 38" stroke="#7a563c" strokeWidth="6" strokeLinecap="round" />
          {/* Sculptural violin-shaped leaves */}
          <path d="M120 82 C102 82 82 70 84 54 C86 44 102 44 114 58 Z" fill="#2c7544" />
          <path d="M120 74 C138 74 158 62 156 46 C154 36 138 36 126 50 Z" fill="#26683b" />
          <path d="M119 56 C98 54 84 36 90 22 C96 12 114 18 120 38 Z" fill="#378c52" />
          <path d="M121 52 C142 48 156 32 148 18 C142 10 126 16 120 36 Z" fill="#3da05d" />
          {/* Veins */}
          <path d="M92 56 L114 68 M148 48 L126 60 M98 26 L116 44 M142 24 L124 42" stroke="#85d29c" strokeWidth="1.6" strokeLinecap="round" />
          {/* Woven planter */}
          <path d="M89 112 H151 L143 146 H97 Z" fill="#b48a5a" />
          <path d="M93 122 H147 M95 132 H145 M97 141 H143" stroke="#8f6a3f" strokeWidth="2" />
        </g>
      )}

      {kind === 'pothos' && (
        <g>
          {/* Trailing vines */}
          <path d="M96 108 C76 112 68 128 76 146" stroke="#367a3e" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M144 108 C164 112 174 130 166 148" stroke="#2d6b35" strokeWidth="3" fill="none" strokeLinecap="round" />
          {/* Upright lush crown */}
          <path d="M120 106 C100 84 82 72 86 52 C90 36 112 42 120 64 C128 42 150 36 154 52 C158 72 140 84 120 106 Z" fill="#3c9648" />
          {/* Golden variegated heart leaves */}
          <path d="M98 50 C88 46 86 60 98 66 C108 60 108 46 98 50 Z" fill="#d7e472" opacity="0.72" />
          <path d="M142 52 C132 48 132 62 142 68 C152 62 152 48 142 52 Z" fill="#e2eb86" opacity="0.68" />
          <path d="M74 126 C64 124 62 138 74 142 C82 136 82 126 74 126 Z" fill="#4aa654" />
          <path d="M166 128 C158 126 156 138 166 144 C176 138 174 126 166 128 Z" fill="#3a8c45" />
          <path d="M120 34 C110 24 98 34 106 48 C114 56 126 56 134 48 C142 34 130 24 120 34 Z" fill="#4eb35b" />
          {/* Sage ceramic pot */}
          <path d="M90 108 H150 L144 146 H96 Z" fill="#688c79" />
          <rect x="86" y="102" width="68" height="9" rx="4" fill="#7da18e" />
        </g>
      )}

      {kind === 'rosemary' && (
        <g>
          {/* Woody upright herb stems */}
          <path d="M120 112 L102 42 M120 112 L120 26 M120 112 L138 42 M120 112 L88 64 M120 112 L152 64" stroke="#6d5846" strokeWidth="3" strokeLinecap="round" />
          {/* Pine-like aromatic needles */}
          {[42, 54, 66, 78, 90].map((y) => (
            <g key={y} stroke="#2f7d58" strokeWidth="3.2" strokeLinecap="round">
              <line x1="120" y1={y} x2="108" y2={y - 10} />
              <line x1="120" y1={y} x2="132" y2={y - 10} />
            </g>
          ))}
          {[52, 66, 80].map((y) => (
            <g key={`side-${y}`} stroke="#3e916a" strokeWidth="2.8" strokeLinecap="round">
              <line x1="103" y1={y} x2="91" y2={y - 8} />
              <line x1="106" y1={y} x2="114" y2={y - 9} />
              <line x1="137" y1={y} x2="149" y2={y - 8} />
              <line x1="134" y1={y} x2="126" y2={y - 9} />
            </g>
          ))}
          {/* Tiny rosemary blossoms */}
          <circle cx="112" cy="36" r="3" fill="#9eaef0" />
          <circle cx="129" cy="40" r="2.8" fill="#9eaef0" />
          <circle cx="96" cy="54" r="2.6" fill="#aebdf5" />
          {/* Sun-baked clay pot */}
          <path d="M88 112 H152 L144 146 H96 Z" fill="#bf6942" />
          <rect x="84" y="106" width="72" height="10" rx="3" fill="#d37c53" />
        </g>
      )}

      {kind === 'peace-lily' && (
        <g>
          {/* Glossy dark lance leaves */}
          <path d="M120 112 C94 94 74 70 76 46 C94 52 110 74 120 112 Z" fill="#1f6942" />
          <path d="M120 112 C146 94 166 70 164 46 C146 52 130 74 120 112 Z" fill="#23754a" />
          <path d="M120 112 C102 82 96 52 108 28 C122 44 126 76 120 112 Z" fill="#2b8756" />
          <path d="M120 112 C138 82 144 52 132 28 C118 44 114 76 120 112 Z" fill="#267d4f" />
          {/* White peace lily spathes */}
          <path d="M100 108 L94 42" stroke="#369362" strokeWidth="2.5" />
          <path d="M94 20 C106 26 106 44 94 48 C82 44 82 26 94 20 Z" fill="#ffffff" stroke="#d5e6dc" strokeWidth="1.5" />
          <line x1="94" y1="29" x2="94" y2="43" stroke="#e4cf6c" strokeWidth="3.2" strokeLinecap="round" />

          <path d="M138 108 L144 48" stroke="#369362" strokeWidth="2.5" />
          <path d="M144 26 C155 32 155 48 144 52 C133 48 133 32 144 26 Z" fill="#ffffff" stroke="#d5e6dc" strokeWidth="1.5" />
          <line x1="144" y1="35" x2="144" y2="47" stroke="#e4cf6c" strokeWidth="3" strokeLinecap="round" />

          {/* Charcoal matte planter */}
          <path d="M90 112 H150 L144 146 H96 Z" fill="#3a4a42" />
          <rect x="86" y="106" width="68" height="9" rx="4" fill="#4a5d54" />
        </g>
      )}

      {kind === 'fern' && (
        <g>
          <path d="M120 110 C96 86 72 64 56 54" stroke="#2f854d" strokeWidth="3" fill="none" />
          <path d="M120 110 C144 86 168 64 184 54" stroke="#2f854d" strokeWidth="3" fill="none" />
          <path d="M120 110 C108 76 96 48 88 26" stroke="#399b5b" strokeWidth="3" fill="none" />
          <path d="M120 110 C132 76 144 48 152 26" stroke="#399b5b" strokeWidth="3" fill="none" />
          <path d="M120 110 L120 22" stroke="#45b06a" strokeWidth="3" fill="none" />
          {[36, 52, 68, 84].map((y) => (
            <g key={y} fill="#3aa15d">
              <ellipse cx="110" cy={y} rx="10" ry="4" transform={`rotate(-18 110 ${y})`} />
              <ellipse cx="130" cy={y} rx="10" ry="4" transform={`rotate(18 130 ${y})`} />
            </g>
          ))}
          <ellipse cx="78" cy="68" rx="14" ry="5" transform="rotate(-32 78 68)" fill="#2d834b" />
          <ellipse cx="162" cy="68" rx="14" ry="5" transform="rotate(32 162 68)" fill="#2d834b" />
          <path d="M90 112 H150 L144 146 H96 Z" fill="#c77b52" />
        </g>
      )}

      {kind === 'succulent' && (
        <g>
          {/* Geometric rosette */}
          <ellipse cx="120" cy="84" rx="42" ry="20" fill="#4f9b76" />
          <ellipse cx="96" cy="76" rx="22" ry="13" transform="rotate(-24 96 76)" fill="#5eb089" />
          <ellipse cx="144" cy="76" rx="22" ry="13" transform="rotate(24 144 76)" fill="#5eb089" />
          <ellipse cx="120" cy="68" rx="26" ry="15" fill="#70c29b" />
          <ellipse cx="120" cy="64" rx="13" ry="9" fill="#92d8b6" />
          <circle cx="120" cy="63" r="4" fill="#d78791" opacity="0.65" />
          {/* Minimal shallow clay bowl */}
          <path d="M80 104 H160 C158 134 142 146 120 146 C98 146 82 134 80 104 Z" fill="#d0835c" />
        </g>
      )}

      {kind === 'orchid' && (
        <g>
          <path d="M120 110 C96 102 80 86 78 74 C98 76 112 90 120 110 Z" fill="#2c7548" />
          <path d="M120 110 C144 102 160 86 162 74 C142 76 128 90 120 110 Z" fill="#25673e" />
          <path d="M120 108 C118 70 126 36 148 28" stroke="#3c7d54" strokeWidth="3" fill="none" />
          {/* Orchid blossoms */}
          {[
            [132, 42],
            [146, 30],
            [124, 58],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <circle cx={cx! - 7} cy={cy} r="6.5" fill="#f7e7f4" stroke="#d5a6cc" strokeWidth="1" />
              <circle cx={cx! + 7} cy={cy} r="6.5" fill="#f7e7f4" stroke="#d5a6cc" strokeWidth="1" />
              <circle cx={cx} cy={cy! - 6} r="6" fill="#ffffff" stroke="#d5a6cc" strokeWidth="1" />
              <circle cx={cx} cy={cy! + 1} r="3.5" fill="#c95b9c" />
            </g>
          ))}
          <path d="M92 112 H148 L142 146 H98 Z" fill="#ece8e1" stroke="#c8c2b7" strokeWidth="1.5" />
        </g>
      )}

      {kind === 'herb' && (
        <g>
          <path d="M120 110 L102 58 M120 110 L120 44 M120 110 L138 58" stroke="#327545" strokeWidth="3" />
          <ellipse cx="96" cy="64" rx="16" ry="11" transform="rotate(-24 96 64)" fill="#3b9956" />
          <ellipse cx="144" cy="64" rx="16" ry="11" transform="rotate(24 144 64)" fill="#32884b" />
          <ellipse cx="108" cy="48" rx="15" ry="10" transform="rotate(-14 108 48)" fill="#49ad65" />
          <ellipse cx="132" cy="48" rx="15" ry="10" transform="rotate(14 132 48)" fill="#42a25d" />
          <ellipse cx="120" cy="36" rx="14" ry="10" fill="#57be74" />
          <path d="M90 112 H150 L144 146 H96 Z" fill="#c16c46" />
          <rect x="86" y="106" width="68" height="9" rx="3" fill="#d48058" />
        </g>
      )}

      {kind === 'generic' && (
        <g>
          <path d="M120 112 C104 88 86 72 82 50 C102 52 114 74 120 112 Z" fill="#2e8350" />
          <path d="M120 112 C136 88 154 72 158 50 C138 52 126 74 120 112 Z" fill="#267345" />
          <path d="M120 112 C110 78 108 46 120 24 C132 46 130 78 120 112 Z" fill="#3ca063" />
          <path d="M90 112 H150 L144 146 H96 Z" fill="#b86c47" />
          <rect x="86" y="106" width="68" height="9" rx="4" fill="#cc7f59" />
        </g>
      )}
    </svg>
  );
}
