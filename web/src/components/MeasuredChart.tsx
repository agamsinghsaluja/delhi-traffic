import { cloneElement, useLayoutEffect, useRef, useState, type ReactElement } from 'react';

// A chart is mounted only once its panel has a real size. Route changes and
// drawer/sidebar transitions can briefly leave a responsive parent at zero.
export function MeasuredChart({ children }: { children: ReactElement<{ width?: number; height?: number }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const node = ref.current!;
    const measure = () => {
      const width = Math.floor(node.clientWidth), height = Math.floor(node.clientHeight);
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(node); measure();
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} style={{ width: '100%', height: '100%', minWidth: 0 }}>{size.width > 0 && size.height > 0 ? cloneElement(children, size) : null}</div>;
}
