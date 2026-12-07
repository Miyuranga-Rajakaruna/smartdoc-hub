import type { ToolId } from '../lib/types'

interface ToolCardArtworkProps {
  toolId: ToolId
}

function MiniDoc({
  x,
  y,
  w = 54,
  h = 68,
  topColor,
  bottomColor,
  badge,
  badgeColor = '#ffffff',
  badgeText,
  rotate = 0,
}: {
  x: number
  y: number
  w?: number
  h?: number
  topColor: string
  bottomColor: string
  badge?: string
  badgeColor?: string
  badgeText?: string
  rotate?: number
}) {
  const cx = x + w / 2
  const cy = y + h / 2
  const gradId = `md-${badge ?? 'd'}-${x}-${y}`
  return (
    <g transform={rotate ? `rotate(${rotate} ${cx} ${cy})` : undefined}>
      <defs>
        <linearGradient id={gradId} x1={x} y1={y} x2={x + w} y2={y + h} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={topColor} />
          <stop offset="100%" stopColor={bottomColor} />
        </linearGradient>
      </defs>
      <rect x={x} y={y} width={w} height={h} rx="8" fill={`url(#${gradId})`} />
      <rect x={x + 8} y={y + 12} width={w * 0.55} height="4" rx="2" fill="#ffffff" opacity="0.7" />
      <rect x={x + 8} y={y + 20} width={w * 0.7} height="4" rx="2" fill="#ffffff" opacity="0.45" />
      <rect x={x + 8} y={y + 28} width={w * 0.48} height="4" rx="2" fill="#ffffff" opacity="0.45" />
      {badge && (
        <>
          <rect
            x={x + 8}
            y={y + h - 22}
            width={w - 16}
            height="14"
            rx="4"
            fill={badgeColor}
            opacity="0.95"
          />
          <text
            x={x + w / 2}
            y={y + h - 12}
            textAnchor="middle"
            fill={badgeText ?? bottomColor}
            fontSize="8.5"
            fontWeight="800"
            fontFamily="Inter, -apple-system, sans-serif"
          >
            {badge}
          </text>
        </>
      )}
    </g>
  )
}

function renderArtworkScene(toolId: ToolId) {
  switch (toolId) {
    case 'batch-studio':
      return (
        <>
          <MiniDoc x={22} y={24} w={44} h={56} topColor="#fb923c" bottomColor="#ea580c" badge="PPTX" rotate={-8} />
          <MiniDoc x={50} y={18} w={44} h={56} topColor="#60a5fa" bottomColor="#2563eb" badge="DOCX" rotate={-2} />
          <MiniDoc x={78} y={24} w={44} h={56} topColor="#4ade80" bottomColor="#16a34a" badge="XLSX" rotate={6} />
          <path d="M132 52H154M148 46L155 52L148 58" stroke="#ec4899" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={164} y={18} w={52} h={66} topColor="#f472b6" bottomColor="#db2777" badge="ZIP" />
        </>
      )
    case 'merge':
      return (
        <>
          <MiniDoc x={26} y={22} w={46} h={58} topColor="#fb7185" bottomColor="#e11d48" badge="P1" rotate={-6} />
          <MiniDoc x={62} y={22} w={46} h={58} topColor="#f97316" bottomColor="#ea580c" badge="P2" rotate={5} />
          <path d="M120 52H144M138 46L145 52L138 58" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={156} y={16} w={54} h={70} topColor="#ff6b6b" bottomColor="#dc2626" badge="MERGED" />
        </>
      )
    case 'split':
      return (
        <>
          <MiniDoc x={30} y={18} w={52} h={66} topColor="#fb923c" bottomColor="#ea580c" badge="PDF" />
          <line x1="106" y1="14" x2="106" y2="88" stroke="#f97316" strokeWidth="2.5" strokeDasharray="5 4" />
          <circle cx="106" cy="51" r="12" fill="#ffffff" stroke="#f97316" strokeWidth="2" />
          <path d="M101 47L111 55M111 47L101 55" stroke="#f97316" strokeWidth="2" strokeLinecap="round" />
          <MiniDoc x={132} y={18} w={38} h={48} topColor="#fdba74" bottomColor="#f97316" badge="1" />
          <MiniDoc x={176} y={28} w={38} h={48} topColor="#fdba74" bottomColor="#ea580c" badge="2" />
        </>
      )
    case 'compress':
      return (
        <>
          <MiniDoc x={28} y={14} w={58} h={74} topColor="#6ee7b7" bottomColor="#059669" badge="24 MB" />
          <path d="M98 51H116M110 45L117 51L110 57" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M142 51H124M130 45L123 51L130 57" stroke="#10b981" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={154} y={26} w={46} h={52} topColor="#34d399" bottomColor="#047857" badge="1.8 MB" />
        </>
      )
    case 'sign':
      return (
        <>
          <rect x={54} y={14} width={92} height={76} rx="10" fill="#ffffff" stroke="#8b5cf6" strokeWidth="2" />
          <rect x={68} y={26} width={52} height="5" rx="2.5" fill="#cbd5e1" />
          <rect x={68} y={36} width={64} height="5" rx="2.5" fill="#e2e8f0" />
          <path
            d="M70 68C78 55 86 73 94 61C101 51 107 70 116 62C122 57 127 65 133 63"
            stroke="#7c3aed"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path d="M152 24L184 56L172 68L140 36L152 24Z" fill="#8b5cf6" />
          <path d="M140 36L134 46L146 42L140 36Z" fill="#4c1d95" />
        </>
      )
    case 'pdf-to-image':
      return (
        <>
          <MiniDoc x={28} y={18} w={50} h={64} topColor="#ff6b6b" bottomColor="#dc2626" badge="PDF" />
          <path d="M92 50H116M110 44L117 50L110 56" stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <g transform="rotate(4 166 50)">
            <rect x="130" y="20" width="76" height="58" rx="10" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
            <circle cx="150" cy="37" r="7" fill="#f59e0b" />
            <path d="M136 70L156 48L170 62L182 52L200 70Z" fill="#d97706" />
          </g>
        </>
      )
    case 'image-to-pdf':
      return (
        <>
          <g transform="rotate(-4 66 50)">
            <rect x="28" y="20" width="74" height="58" rx="10" fill="#fef9c3" stroke="#eab308" strokeWidth="2" />
            <circle cx="48" cy="36" r="7" fill="#eab308" />
            <path d="M34 70L54 48L68 62L80 52L96 70Z" fill="#ca8a04" />
          </g>
          <path d="M114 50H138M132 44L139 50L132 56" stroke="#eab308" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={152} y={16} w={54} h={68} topColor="#ff6b6b" bottomColor="#dc2626" badge="PDF" />
        </>
      )
    case 'pptx-to-pdf':
      return (
        <>
          <rect x={24} y={20} width={82} height="58" rx="9" fill="#ea580c" />
          <rect x={32} y={28} width="36" height="5" rx="2.5" fill="#ffffff" opacity="0.85" />
          <rect x={34} y={48} width="10" height="20" rx="2" fill="#fed7aa" />
          <rect x={48} y={40} width="10" height="28" rx="2" fill="#ffffff" />
          <rect x={62} y={44} width="10" height="24" rx="2" fill="#fed7aa" />
          <text x="86" y="38" fill="#ffffff" fontSize="9" fontWeight="800" fontFamily="Inter, sans-serif">PPTX</text>
          <path d="M116 50H140M134 44L141 50L134 56" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={154} y={16} w={54} h={68} topColor="#ff6b6b" bottomColor="#dc2626" badge="PDF" />
        </>
      )
    case 'doc-to-pdf':
      return (
        <>
          <MiniDoc x={32} y={16} w={54} h={68} topColor="#60a5fa" bottomColor="#2563eb" badge="DOCX" />
          <path d="M102 50H132M126 44L133 50L126 56" stroke="#2563eb" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={148} y={16} w={54} h={68} topColor="#ff6b6b" bottomColor="#dc2626" badge="PDF" />
        </>
      )
    case 'excel-studio':
      return (
        <>
          <rect x={24} y={18} width={78} height="64" rx="9" fill="#16a34a" />
          <rect x={32} y={26} width="62" height="10" rx="3" fill="#bbf7d0" />
          <rect x={32} y={40} width="29" height="10" rx="2" fill="#ffffff" opacity="0.85" />
          <rect x={65} y={40} width="29" height="10" rx="2" fill="#ffffff" opacity="0.65" />
          <rect x={32} y={54} width="29" height="10" rx="2" fill="#ffffff" opacity="0.65" />
          <rect x={65} y={54} width="29" height="10" rx="2" fill="#ffffff" opacity="0.85" />
          <path d="M112 50H136M130 44L137 50L130 56" stroke="#16a34a" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={146} y={20} w={36} h={52} topColor="#60a5fa" bottomColor="#2563eb" badge="DOC" />
          <MiniDoc x={186} y={20} w={36} h={52} topColor="#ff6b6b" bottomColor="#dc2626" badge="PDF" />
        </>
      )
    case 'pdf-to-text':
      return (
        <>
          <MiniDoc x={28} y={16} w={52} h={68} topColor="#ff6b6b" bottomColor="#dc2626" badge="PDF" />
          <path d="M92 50H116M110 44L117 50L110 56" stroke="#0891b2" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <MiniDoc x={128} y={20} w={42} h={58} topColor="#22d3ee" bottomColor="#0891b2" badge="TXT" />
          <MiniDoc x={174} y={20} w={42} h={58} topColor="#4ade80" bottomColor="#16a34a" badge="XLSX" />
        </>
      )
    case 'handout-pdf':
      return (
        <>
          <rect x={46} y={14} width={148} height="74" rx="10" fill="#ffffff" stroke="#7c3aed" strokeWidth="2" />
          <rect x={58} y={24} width="56" height="24" rx="4" fill="#ddd6fe" stroke="#7c3aed" strokeWidth="1.2" />
          <rect x={126} y={24} width="56" height="24" rx="4" fill="#ddd6fe" stroke="#7c3aed" strokeWidth="1.2" />
          <rect x={58} y={54} width="56" height="24" rx="4" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.2" />
          <rect x={126} y={54} width="56" height="24" rx="4" fill="#ede9fe" stroke="#7c3aed" strokeWidth="1.2" />
        </>
      )
    case 'organize':
      return (
        <>
          <MiniDoc x={30} y={20} w={44} h={58} topColor="#818cf8" bottomColor="#4f46e5" badge="1" />
          <MiniDoc x={98} y={14} w={44} h={58} topColor="#a5b4fc" bottomColor="#6366f1" badge="2" />
          <MiniDoc x={166} y={20} w={44} h={58} topColor="#818cf8" bottomColor="#4f46e5" badge="3" />
          <path d="M78 78C98 92 142 92 162 78" stroke="#6366f1" strokeWidth="3" strokeLinecap="round" fill="none" />
        </>
      )
    case 'rotate':
      return (
        <>
          <MiniDoc x={42} y={24} w={50} h={42} topColor="#93c5fd" bottomColor="#3b82f6" badge="90°" rotate={-90} />
          <path
            d="M110 34C122 20 142 24 146 40M140 38L147 43L151 35"
            stroke="#3b82f6"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <MiniDoc x={156} y={16} w={48} h={64} topColor="#60a5fa" bottomColor="#2563eb" badge="OK" />
        </>
      )
    case 'watermark':
      return (
        <>
          <rect x={68} y={12} width={104} height="78" rx="10" fill="#ffffff" stroke="#a855f7" strokeWidth="2" />
          <rect x={82} y={24} width="64" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x={82} y={34} width="76" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x={82} y={64} width="54" height="5" rx="2.5" fill="#e2e8f0" />
          <g transform="rotate(-18 120 51)">
            <rect x="74" y="42" width="92" height="18" rx="4" fill="#a855f7" opacity="0.22" stroke="#9333ea" strokeWidth="1.5" />
            <text x="120" y="54" textAnchor="middle" fill="#7e22ce" fontSize="9" fontWeight="800" fontFamily="Inter, sans-serif">
              CONFIDENTIAL
            </text>
          </g>
        </>
      )
    case 'page-numbers':
      return (
        <>
          <rect x={68} y={12} width={104} height="78" rx="10" fill="#ffffff" stroke="#0ea5e9" strokeWidth="2" />
          <rect x={82} y={24} width="68" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x={82} y={35} width="76" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x={82} y={46} width="56" height="5" rx="2.5" fill="#e2e8f0" />
          <rect x={92} y={66} width="56" height="16" rx="6" fill="#0ea5e9" />
          <text x="120" y="77" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800" fontFamily="Inter, sans-serif">
            1 / 10
          </text>
        </>
      )
    case 'crop':
      return (
        <>
          <rect x={68} y={12} width={104} height="78" rx="10" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1.5" />
          <rect x={84} y={24} width="72" height="52" rx="4" fill="#ffffff" stroke="#06b6d4" strokeWidth="2.5" strokeDasharray="5 3" />
          <circle cx="84" cy="24" r="4" fill="#06b6d4" />
          <circle cx="156" cy="24" r="4" fill="#06b6d4" />
          <circle cx="84" cy="76" r="4" fill="#06b6d4" />
          <circle cx="156" cy="76" r="4" fill="#06b6d4" />
        </>
      )
    case 'flatten-pdf':
      return (
        <>
          <rect x={68} y={12} width={104} height="78" rx="10" fill="#ffffff" stroke="#059669" strokeWidth="2" />
          <rect x={82} y={24} width="76" height="14" rx="4" fill="#d1fae5" />
          <rect x={82} y={44} width="76" height="14" rx="4" fill="#ecfdf5" />
          <circle cx="156" cy="72" r="14" fill="#059669" />
          <path d="M150 72L154 76L163 67" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )
    case 'metadata':
      return (
        <>
          <MiniDoc x={54} y={14} w={58} h={72} topColor="#2dd4bf" bottomColor="#0d9488" badge="EXIF" />
          <circle cx="142" cy="48" r="20" fill="#ccfbf1" stroke="#14b8a6" strokeWidth="3" />
          <line x1="156" y1="62" x2="174" y2="80" stroke="#0f766e" strokeWidth="5" strokeLinecap="round" />
          <path d="M134 48L140 54L151 42" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )
    case 'redact':
      return (
        <>
          <rect x={68} y={12} width={104} height="78" rx="10" fill="#ffffff" stroke="#e11d48" strokeWidth="2" />
          <rect x={82} y={24} width="54" height="5" rx="2.5" fill="#cbd5e1" />
          <rect x={82} y={34} width="76" height="10" rx="3" fill="#0f172a" />
          <rect x={82} y={49} width="64" height="5" rx="2.5" fill="#cbd5e1" />
          <rect x={82} y={59} width="70" height="10" rx="3" fill="#0f172a" />
          <circle cx="164" cy="74" r="12" fill="#e11d48" />
          <path d="M160 74H168" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
        </>
      )
    case 'edit-pdf':
      return (
        <>
          <rect x={58} y={14} width={96} height="76" rx="10" fill="#ffffff" stroke="#a855f7" strokeWidth="2" />
          <rect x={72} y={26} width="56" height="11" rx="3" fill="#fde047" opacity="0.7" />
          <text x="76" y="34" fill="#0f172a" fontSize="8" fontWeight="700" fontFamily="Inter, sans-serif">
            Note: Approved
          </text>
          <rect x={72} y={44} width="64" height="5" rx="2.5" fill="#cbd5e1" />
          <path d="M72 64C84 54 96 72 112 60" stroke="#ec4899" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M156 22L184 50L172 62L144 34L156 22Z" fill="#a855f7" />
        </>
      )
    case 'pdf-forms':
      return (
        <>
          <rect x={60} y={12} width={120} height="78" rx="10" fill="#ffffff" stroke="#7c3aed" strokeWidth="2" />
          <rect x={74} y={24} width="92" height="14" rx="4" fill="#ede9fe" stroke="#8b5cf6" strokeWidth="1.2" />
          <rect x={74} y={45} width="14" height="14" rx="3" fill="#7c3aed" />
          <path d="M77 52L80 55L85 49" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x={96} y={49} width="64" height="5" rx="2.5" fill="#cbd5e1" />
          <rect x={74} y={66} width="14" height="14" rx="3" fill="#ffffff" stroke="#8b5cf6" strokeWidth="1.5" />
          <rect x={96} y={70} width="52" height="5" rx="2.5" fill="#cbd5e1" />
        </>
      )
    case 'compare-pdf':
      return (
        <>
          <MiniDoc x={32} y={16} w={52} h={68} topColor="#60a5fa" bottomColor="#2563eb" badge="DOC A" />
          <circle cx="120" cy="50" r="14" fill="#fce7f3" stroke="#ec4899" strokeWidth="2" />
          <path d="M113 46H127M113 54H127" stroke="#db2777" strokeWidth="2.5" strokeLinecap="round" />
          <MiniDoc x={156} y={16} w={52} h={68} topColor="#fb7185" bottomColor="#e11d48" badge="DOC B" />
        </>
      )
    case 'repair-pdf':
      return (
        <>
          <MiniDoc x={58} y={14} w={60} h={72} topColor="#34d399" bottomColor="#059669" badge="FIX" />
          <circle cx="152" cy="56" r="20" fill="#d1fae5" stroke="#10b981" strokeWidth="2.5" />
          <path d="M144 64L160 48M156 44L164 52" stroke="#047857" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )
    case 'unlock-pdf':
      return (
        <>
          <MiniDoc x={56} y={14} w={58} h={72} topColor="#60a5fa" bottomColor="#2563eb" badge="OPEN" />
          <rect x="134" y="46" width="44" height="34" rx="8" fill="#0284c7" />
          <path d="M144 46V38C144 31 150 26 156 26C162 26 167 30 168 35" stroke="#38bdf8" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="156" cy="63" r="4.5" fill="#ffffff" />
        </>
      )
    case 'lock-files':
      return (
        <>
          <MiniDoc x={56} y={14} w={58} h={72} topColor="#fb7185" bottomColor="#e11d48" badge="LOCK" />
          <rect x="134" y="46" width="44" height="34" rx="8" fill="#e11d48" />
          <path d="M144 46V36C144 29 149 24 156 24C163 24 168 29 168 36V46" stroke="#fda4af" strokeWidth="4.5" strokeLinecap="round" fill="none" />
          <circle cx="156" cy="63" r="4.5" fill="#ffffff" />
        </>
      )
  }
}

export function ToolCardArtwork({ toolId }: ToolCardArtworkProps) {
  return (
    <div className="tool-card__artwork" aria-hidden="true">
      <svg
        viewBox="0 0 240 100"
        className="tool-card__svg"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {renderArtworkScene(toolId)}
      </svg>
    </div>
  )
}
