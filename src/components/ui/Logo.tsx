/**
 * Logo — the ORIGINAL Sasha brand mark (public/logo.png), rendered 1:1 via
 * <img>. Never replace, redesign, recolor, filter or modify the asset; this
 * component only frames it inside a lockup with the wordmark.
 */

/** The original logo image, framed at a fixed height (no other styling). */
export function LogoMark({
  size = 36,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="/logo.png"
      alt=""
      width={size}
      height={size}
      className={className}
      style={{ height: size, width: 'auto', display: 'block' }}
      draggable={false}
    />
  );
}

/** Full lockup: original logo + "Learn With Sasha" wordmark. */
export default function Logo({
  size = 36,
  wordmark = true,
  className,
}: {
  size?: number;
  wordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={`lws-brand ${className ?? ''}`}>
      <LogoMark size={size} />
      {wordmark && (
        <span className="lws-brand-word">
          Learn&nbsp;With <em>Sasha</em>
        </span>
      )}
    </span>
  );
}
