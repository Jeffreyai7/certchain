import { useMemo, type SVGProps } from "react";
import { HERO, bandPaths, familyPaths, type RosetteFamily } from "../lib/guilloche";

type RosetteProps = Omit<SVGProps<SVGSVGElement>, "strokeWidth"> & {
  families?: RosetteFamily[];
  strokeWidth?: number;
};

/**
 * A security rosette in a 200×200 viewBox. Each "family" draws the same curve
 * n times with a slowly growing offset, which gives the dense, ribbon-like line
 * work of real guilloché engraving.
 */
export function Rosette({ className, families = HERO, strokeWidth = 0.5, ...rest }: RosetteProps) {
  const paths = useMemo(() => familyPaths(families), [families]);
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true" {...rest}>
      {paths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

interface BandProps {
  width?: number;
  height?: number;
  lines?: number;
  waves?: number;
  stroke?: string;
  className?: string;
}

/** A horizontal band of interlaced sine waves, used as a document border. */
export function Band({ width = 1000, height = 28, lines = 7, waves = 26, stroke = "currentColor", className }: BandProps) {
  const paths = useMemo(() => bandPaths(width, height, lines, waves), [width, height, lines, waves]);
  return (
    <svg className={className} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      {paths.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={stroke} strokeWidth="0.7" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
