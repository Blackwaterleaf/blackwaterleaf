import { MapPinned, Navigation, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";

type Coordinates = { latitude: number; longitude: number };

function mapUrl(coordinates: Coordinates) {
  const { latitude, longitude } = coordinates;
  const delta = 0.08;
  const bbox = `${longitude - delta},${latitude - delta},${longitude + delta},${latitude + delta}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${latitude},${longitude}`;
}

export default function MapArea() {
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [status, setStatus] = useState<
    "idle" | "requesting" | "denied" | "unavailable"
  >("idle");

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    setStatus("requesting");
    navigator.geolocation.getCurrentPosition(
      position => {
        setCoordinates({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        setStatus("idle");
      },
      error =>
        setStatus(
          error.code === error.PERMISSION_DENIED ? "denied" : "unavailable"
        ),
      { enableHighAccuracy: false, maximumAge: 300_000, timeout: 10_000 }
    );
  };

  const embeddedMap = useMemo(
    () => (coordinates ? mapUrl(coordinates) : null),
    [coordinates]
  );
  const statusText =
    status === "requesting"
      ? "Standortfreigabe wird im Browser angefragt …"
      : status === "denied"
        ? "Die Standortfreigabe wurde nicht erteilt. Du kannst sie in den Browser-Einstellungen wieder aktivieren."
        : status === "unavailable"
          ? "Der Standort ist auf diesem Gerät momentan nicht verfügbar."
          : null;

  return (
    <div className="map-area-page reference-page reference-page--botany">
      <header className="map-area-header">
        <span className="eyebrow">
          <MapPinned size={15} /> Karte
        </span>
        <h1>Deine Naturorte</h1>
        <p>
          Zeige deinen aktuellen Standort auf einer ruhigen Karte.
          BlackWaterLeaf speichert die Koordinaten nicht.
        </p>
      </header>

      {!coordinates ? (
        <section className="map-area-empty glass-panel" aria-live="polite">
          <span className="map-area-empty__icon">
            <MapPinned size={28} />
          </span>
          <h2>Noch kein Standort ausgewählt</h2>
          <p>
            Öffne die Karte erst nach deiner ausdrücklichen Freigabe. Es werden
            keine Fundorte oder fremden Standorte simuliert.
          </p>
          <button
            className="primary-action"
            type="button"
            onClick={requestLocation}
            disabled={status === "requesting"}
          >
            <Navigation size={16} />
            {status === "requesting"
              ? "Standort wird ermittelt …"
              : "Meinen Standort anzeigen"}
          </button>
          {statusText ? (
            <p className="map-area-status" role="status">
              {statusText}
            </p>
          ) : null}
        </section>
      ) : (
        <section
          className="map-area-card glass-panel"
          aria-label="Karte mit deinem aktuellen Standort"
        >
          <div className="map-area-card__bar">
            <span>
              <MapPinned size={16} /> Aktueller Standort
            </span>
            <button
              className="secondary-action"
              type="button"
              onClick={requestLocation}
              disabled={status === "requesting"}
            >
              Aktualisieren
            </button>
          </div>
          <iframe
            title="OpenStreetMap mit deinem aktuellen Standort"
            src={embeddedMap ?? undefined}
            loading="lazy"
          />
          <p className="map-area-privacy">
            <ShieldCheck size={15} /> Die Karte wird erst nach deinem Klick von
            OpenStreetMap geladen. Dabei übermittelt dein Browser deine
            IP-Adresse an die OpenStreetMap Foundation. Die Koordinaten werden
            nur für diese Kartenansicht im Browser verwendet und nicht an
            BlackWaterLeaf übertragen.
          </p>
          {statusText ? (
            <p className="map-area-status" role="status">
              {statusText}
            </p>
          ) : null}
        </section>
      )}
    </div>
  );
}
