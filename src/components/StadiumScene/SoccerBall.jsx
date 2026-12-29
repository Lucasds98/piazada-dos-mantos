import { useId } from "react";

/** Bola de futebol decorativa (mesmo desenho da página de manutenção). */
export default function SoccerBall({ className = "" }) {
  // Ids próprios: mais de uma bola na tela não disputa o mesmo gradiente
  const id = useId().replace(/:/g, "");

  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      focusable="false"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${id}-luz`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.65" stopColor="#e5e7eb" />
          <stop offset="1" stopColor="#9aa3b2" />
        </radialGradient>
        <clipPath id={`${id}-corte`}>
          <circle cx="50" cy="50" r="46" />
        </clipPath>
      </defs>
      <circle cx="50" cy="50" r="46" fill={`url(#${id}-luz)`} />
      <g clipPath={`url(#${id}-corte)`}>
        <g fill="#111827">
          <polygon points="50,35 64.3,45.4 58.8,62.1 41.2,62.1 35.7,45.4" />
          <polygon points="50,19 37.6,10 42.4,-4.5 57.6,-4.5 62.4,10" />
          <polygon points="79.5,40.4 84.2,25.9 99.5,25.9 104.2,40.4 91.8,49.4" />
          <polygon points="68.2,75.1 83.5,75.1 88.2,89.6 75.9,98.6 63.5,89.6" />
          <polygon points="31.8,75.1 36.5,89.6 24.1,98.6 11.8,89.6 16.5,75.1" />
          <polygon points="20.5,40.4 8.2,49.4 -4.2,40.4 0.5,25.9 15.8,25.9" />
        </g>
        <path
          d="M50 35L50 19M64.3 45.4L79.5 40.4M58.8 62.1L68.2 75.1M41.2 62.1L31.8 75.1M35.7 45.4L20.5 40.4M62.4 10L84.2 25.9M91.8 49.4L83.5 75.1M63.5 89.6L36.5 89.6M16.5 75.1L8.2 49.4M15.8 25.9L37.6 10"
          fill="none"
          stroke="#111827"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
