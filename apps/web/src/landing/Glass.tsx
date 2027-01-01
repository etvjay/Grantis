import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { canRefract, refractionMap } from "./refraction";

interface GlassProps extends HTMLAttributes<HTMLDivElement> {
  radius?: number;
  /** Width of the curved rim, in pixels. */
  depth?: number;
  /** How far the rim bends what is behind it, in pixels. */
  bend?: number;
  blur?: number;
  children?: ReactNode;
}

interface Lens {
  w: number;
  h: number;
  src: string;
}

/**
 * Liquid glass. Chromium bends the real backdrop through a displacement map; Safari and Firefox
 * can't draw that, so they get the same tint, frost and moving rim light without the bend.
 */
export function Glass({
  radius = 24,
  depth = 22,
  bend = 46,
  blur = 5,
  className = "",
  style,
  children,
  ...rest
}: GlassProps) {
  const ref = useRef<HTMLDivElement>(null);
  const id = `lg-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [lens, setLens] = useState<Lens | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !canRefract()) return;
    let timer = 0;
    const measure = () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (w < 8 || h < 8) return;
      setLens((prev) =>
        prev && prev.w === w && prev.h === h
          ? prev
          : { w, h, src: refractionMap(w, h, radius, depth) },
      );
    };
    measure();
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(measure, 90);
    });
    observer.observe(el);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [radius, depth]);

  const vars = {
    "--lg-radius": `${radius}px`,
    ...(lens
      ? { "--lg-backdrop": `blur(${blur}px) url(#${id}) saturate(1.45) brightness(1.06)` }
      : {}),
    ...style,
  } as CSSProperties;

  return (
    <div {...rest} ref={ref} className={`lg-glass ${className}`} style={vars} data-rim>
      {lens && (
        <svg className="lg-defs" width="0" height="0" aria-hidden="true">
          <filter
            id={id}
            x="0"
            y="0"
            width={lens.w}
            height={lens.h}
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={lens.src}
              x="0"
              y="0"
              width={lens.w}
              height={lens.h}
              preserveAspectRatio="none"
              result="map"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="map"
              scale={bend}
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </svg>
      )}
      {children}
    </div>
  );
}
