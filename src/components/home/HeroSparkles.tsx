/**
 * Partikel kilau silver yang berkelip di latar hero, senada dengan
 * kilauan pada logo. Posisi dibuat deterministik (bukan Math.random)
 * agar hasil render selalu sama.
 */

interface Sparkle {
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
}

function pseudoRandom(index: number, salt: number): number {
  const x = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const round = (value: number) => Math.round(value * 100) / 100;

const sparkles: Sparkle[] = Array.from({ length: 34 }, (_, index) => ({
  left: round(pseudoRandom(index, 1) * 100),
  top: round(pseudoRandom(index, 2) * 100),
  size: round(1 + pseudoRandom(index, 3) * 2.5),
  delay: round(pseudoRandom(index, 4) * 6),
  duration: round(3 + pseudoRandom(index, 5) * 4),
}));

export default function HeroSparkles() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {sparkles.map((sparkle, index) => (
        <span
          key={index}
          className="absolute animate-twinkle rounded-full bg-white opacity-0 shadow-[0_0_6px_1px_rgba(255,255,255,0.7)]"
          style={{
            left: `${sparkle.left}%`,
            top: `${sparkle.top}%`,
            width: sparkle.size,
            height: sparkle.size,
            animationDelay: `${sparkle.delay}s`,
            animationDuration: `${sparkle.duration}s`,
          }}
        />
      ))}
    </div>
  );
}
