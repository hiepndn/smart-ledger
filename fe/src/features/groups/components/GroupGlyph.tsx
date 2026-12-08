import type { GroupSummary } from '../model/types'

const wrap: Record<GroupSummary['icon'], string> = {
  hotpot: 'bg-surface-variant text-primary',
  travel: 'bg-[#FFF1E4] text-secondary',
  sport: 'bg-surface-high text-on-surface-variant',
}

export function GroupGlyph({ icon }: { icon: GroupSummary['icon'] }) {
  return (
    <span
      className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${wrap[icon]}`}
      aria-hidden
    >
      {icon === 'hotpot' ? <HotpotIcon /> : icon === 'travel' ? <PlaneIcon /> : <PeopleIcon />}
    </span>
  )
}

function HotpotIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none">
      <path
        d="M6 10h12v2.5c0 3.3-2.7 6-6 6s-6-2.7-6-6V10Z"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path d="M8 10V8.5A4 4 0 0 1 12 4.5 4 4 0 0 1 16 8.5V10" stroke="currentColor" strokeWidth="1.7" />
      <path d="M5 19.5h14" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}

function PlaneIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none">
      <path
        d="M3.5 11.5 21 4.5 14 20.5l-2.2-6.2L3.5 11.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none">
      <circle cx="9" cy="8" r="2.4" stroke="currentColor" strokeWidth="1.7" />
      <path d="M4.5 18c.4-2.6 2.3-4 4.5-4s4.1 1.4 4.5 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="16.5" cy="9" r="2" stroke="currentColor" strokeWidth="1.7" />
      <path d="M15 14.2c1.7.3 3.2 1.4 3.6 3.8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  )
}
