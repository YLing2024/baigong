/** 8 号方案：徽章 · 匠籍。双环 + 四方刻线 + 「百工」竖排。 */
export function Logo({ size = 38 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      role="img"
      aria-label="百工 Baigong"
    >
      <rect width="200" height="200" rx="44" fill="#171A21" />
      <circle cx="100" cy="100" r="72" fill="none" stroke="#F5F0E6" strokeOpacity="0.28" strokeWidth="2" />
      <circle cx="100" cy="100" r="60" fill="none" stroke="#C08A3E" strokeWidth="4" />
      <g stroke="#F5F0E6" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round">
        <path d="M100 22v12" />
        <path d="M100 166v12" />
        <path d="M22 100h12" />
        <path d="M166 100h12" />
      </g>
      <text
        x="100"
        y="96"
        textAnchor="middle"
        fontFamily="'Noto Serif CJK SC','Songti SC',serif"
        fontSize="44"
        fontWeight="600"
        fill="#F5F0E6"
      >
        百
      </text>
      <text
        x="100"
        y="146"
        textAnchor="middle"
        fontFamily="'Noto Serif CJK SC','Songti SC',serif"
        fontSize="44"
        fontWeight="600"
        fill="#F5F0E6"
      >
        工
      </text>
    </svg>
  );
}
