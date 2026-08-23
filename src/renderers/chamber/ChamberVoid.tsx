import { useEffect, useRef } from 'react';
import { startPhoenixWorld } from './phoenixWorld';
import styles from './ChamberVoid.module.css';

interface ChamberVoidProps {
  logoUrl: string | null;
  brandName: string;
  mediaUrl?: string | null;
  mediaKind?: 'image' | 'video' | null;
  compact?: boolean;
  immersive?: boolean;
  environmentUrl?: string | null;
  still?: boolean;
}

export default function ChamberVoid({
  compact = false,
  immersive = false,
  environmentUrl = null,
  still = false,
}: ChamberVoidProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return undefined;
    return startPhoenixWorld(node, compact, immersive, environmentUrl, { still });
  }, [compact, immersive, environmentUrl, still]);

  return (
    <div
      ref={hostRef}
      className={`${styles.void} ${compact ? styles.compact : ''}`}
      aria-hidden="true"
    />
  );
}
