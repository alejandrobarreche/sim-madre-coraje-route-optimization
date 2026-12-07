/** Plantas de patio andaluz (imágenes generadas con IA y recortadas) que forman parte de la composición. */
const FLORA = {
  geranios: { src: "./landing/flora/geranios.webp", width: 1420, height: 508 },
} as const;

export function Flora({ kind, className }: { kind: keyof typeof FLORA; className: string }) {
  const plant = FLORA[kind];
  return (
    <span className={`flora ${className}`} aria-hidden="true">
      <img
        className="flora-img"
        src={plant.src}
        alt=""
        width={plant.width}
        height={plant.height}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
