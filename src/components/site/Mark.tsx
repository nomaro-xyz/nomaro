/** The Nomaro mark: the owner's NOMARO.png, trimmed (public/brand/mark.webp, written by referensi/tools/apply-owner-assets.mjs). */
export const MARK_V = "dfc383c6";
export function Mark({ size = 26 }: { size?: number }) {
  return <img src={`/brand/mark.webp?v=${MARK_V}`} alt="" width={size} height={size} style={{ width: size, height: size }} />;
}
