import type { FileNode, TreemapRect } from '../types';

/**
 * Bruls–Huizing–van Wijk Squarified Treemap layout algorithm.
 */
export function worstAspectRatio(rowAreas: number[], shortSide: number): number {
  if (!rowAreas.length || shortSide <= 0) return Infinity;
  const sum = rowAreas.reduce((a, b) => a + b, 0);
  if (sum <= 0) return Infinity;
  const maxA = Math.max(...rowAreas);
  const minA = Math.min(...rowAreas);
  const s2 = shortSide * shortSide;
  return Math.max((s2 * maxA) / (sum * sum), (sum * sum) / (s2 * minA));
}

export function squarifyLayout(
  items: FileNode[],
  x: number,
  y: number,
  w: number,
  h: number
): TreemapRect[] {
  const valid = items.filter((i) => i.computedSize > 0);
  if (!valid.length || w <= 0.5 || h <= 0.5) return [];

  const totalSize = valid.reduce((s, i) => s + i.computedSize, 0);
  const totalArea = w * h;
  const normalized = valid
    .map((node) => ({ node, area: (node.computedSize / totalSize) * totalArea }))
    .sort((a, b) => b.area - a.area);

  const results: TreemapRect[] = [];
  let rx = x;
  let ry = y;
  let rw = w;
  let rh = h;
  let remaining = [...normalized];

  while (remaining.length > 0 && rw > 0.5 && rh > 0.5) {
    const isWide = rw >= rh;
    const shortSide = isWide ? rh : rw;
    const row = [remaining[0]];
    const rowAreas = [remaining[0].area];
    let idx = 1;

    while (idx < remaining.length) {
      const candidateArea = remaining[idx].area;
      const currentWorst = worstAspectRatio(rowAreas, shortSide);
      const nextWorst = worstAspectRatio([...rowAreas, candidateArea], shortSide);
      if (nextWorst <= currentWorst) {
        row.push(remaining[idx]);
        rowAreas.push(candidateArea);
        idx++;
      } else {
        break;
      }
    }

    const rowSum = rowAreas.reduce((a, b) => a + b, 0);
    const thickness = shortSide > 0 ? rowSum / shortSide : 0;

    if (isWide) {
      let cy = ry;
      for (let i = 0; i < row.length; i++) {
        const itemH = thickness > 0 ? row[i].area / thickness : 0;
        results.push({ node: row[i].node, x: rx, y: cy, w: thickness, h: itemH });
        cy += itemH;
      }
      rx += thickness;
      rw = Math.max(0, rw - thickness);
    } else {
      let cx = rx;
      for (let i = 0; i < row.length; i++) {
        const itemW = thickness > 0 ? row[i].area / thickness : 0;
        results.push({ node: row[i].node, x: cx, y: ry, w: itemW, h: thickness });
        cx += itemW;
      }
      ry += thickness;
      rh = Math.max(0, rh - thickness);
    }

    remaining = remaining.slice(row.length);
  }

  return results;
}
