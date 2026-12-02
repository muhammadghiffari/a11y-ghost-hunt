/**
 * The fog: one fixed layer of CSS gradients behind the page, no image files. It drifts slowly
 * only when motion is allowed (motion.css) and is static otherwise. Decorative and inert.
 */
export function Atmosphere() {
  return (
    <div className="atmosphere" aria-hidden="true">
      <div className="atmosphere__fog" />
    </div>
  );
}
