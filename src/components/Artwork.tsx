export function Runner({ size = 37 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none">
    <circle cx="34" cy="8" r="5.2" fill="currentColor"/>
    <g stroke="currentColor" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 19 19 13 29 15 34 23 41 20M28 16 20 27 30 32 24 43M20 27 12 36 3 35"/>
    </g><path d="M2 13h8M0 20h5M4 27h8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
  </svg>
}

export function ShoeArt() {
  return <svg className="shoe-art" viewBox="0 0 310 145" fill="none" aria-hidden="true">
    <g stroke="#191916" strokeWidth="2.5" strokeLinecap="round">
      <path d="m23 69 53-8M38 76l32-5m-7-25 27-4M10 91l42-6m17 19 30-4m-82-46 18-2"/>
    </g>
    <g transform="rotate(-13 177 76)" stroke="#171915" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      <path d="M88 34c-4 9-6 17-8 27l-7 25c-1 6 3 11 10 14l40 17 42 5 67-3 28-5c8-2 14-6 14-12l-3-9-22-6-33-13-29-20-19-33-11 1-1 20c-11 14-35 12-50 1L96 31Z" fill="#fffaf0"/>
      <path d="M80 59c8-3 20 2 28 12l17 28-18 10-27-12-6-10Z" fill="#ff883a"/>
      <path d="m96 32 15 18c10 10 29 12 45 1l10-13-6-12-5 18c-15 11-29 10-47-2l-7-12Z" fill="#292a23"/>
      <path d="m117 67 28-8 25-12 12 10-24 10-19 17-13 6Z" fill="#ff8137"/>
      <path d="m127 92 35-17 21-17 21 16-29 13-34 18Z" fill="#ff8137"/>
      <path d="m155 49 7-24c1-6 6-8 10-2l19 28 18 15-9 9-28-17Z" fill="#fffaf0"/>
      <path d="m174 37-12 7m19-1-14 8m21-2-15 8m22-1-14 8m22-2-15 8" strokeWidth="4"/>
      <path d="M205 78c-6 12-2 16 7 22l39 5 18-7-8-8-22-3Z" fill="#f5dcc3"/>
      <path d="M73 86c22 12 48 19 72 23 22 3 55 4 78 0l49-10c6 3 4 9-1 12l-37 12-57 3-34-2-37-9-29-13-6-7Z" fill="#fffaf0"/>
      <path d="m77 99 6 5 4-1 7 6 4-1 7 6 4-1 6 5 6-2 8 5 6-1 8 4 6-2 8 4 6-3 8 4 9-3 8 3 8-3 7 2 9-3 7 1 6-3 6 1 9-4 5 1 8-5 6 1 6-5 5-1 5-6-35 9-29 5-57-1-39-9-32-13Z" fill="#20221e" strokeWidth="1.6"/>
      <path d="m87 78 10 9m-7-17 12 12m45 15 18-7m48 0 4 2m3-5 4 2m3-5 4 2" strokeWidth="1.8"/>
      <path d="m116 62 15 3" strokeDasharray="2 4"/>
    </g>
    <path d="m265 22 4 9 9 2-8 5-1 9-5-8-9-2 8-6Z" fill="#ffe447" stroke="#181914" strokeWidth="2.5"/>
    <path d="m58 107 3 6 6 2-6 3-3 6-2-7-6-2 6-3Z" fill="#fff9df" stroke="#181914" strokeWidth="2"/>
  </svg>
}
