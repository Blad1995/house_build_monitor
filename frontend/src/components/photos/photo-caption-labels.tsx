import type { Photo } from "@/lib/photos";

export function PhotoPlaceCaption({
  place,
  className = "text-xs text-muted-foreground",
}: {
  place: string | null;
  className?: string;
}) {
  if (place === null || place === "") {
    return null;
  }
  return <span className={className}>{place}</span>;
}

export function PhotoPhaseTradeCaption({
  photo,
  className = "text-xs text-muted-foreground",
}: {
  photo: Photo;
  className?: string;
}) {
  const phase = photo.phase_name;
  const trade = photo.trade_name;
  const hasPhase = phase !== null && phase !== "";
  const hasTrade = trade !== null && trade !== "";
  if (!hasPhase && !hasTrade) {
    return null;
  }
  return (
    <span className={className}>
      {hasPhase ? phase : null}
      {hasPhase && hasTrade ? (
        <>
          <span aria-hidden="true"> · </span>
          <span className="sr-only">, </span>
        </>
      ) : null}
      {hasTrade ? trade : null}
    </span>
  );
}
