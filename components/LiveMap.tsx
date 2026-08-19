"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

type Props = {
  lat: number;
  lng: number;
  label?: string;
};

// Plain Leaflet (not react-leaflet) on purpose — Leaflet itself is
// framework-agnostic vanilla JS, so it can't run into any
// React-version compatibility issues, unlike a React wrapper library
// might. We just point it at a div ourselves.
export default function LiveMap({ lat, lng, label }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const markerRef = useRef<any>(null);

  useEffect(() => {
    let cancelled = false;

    import("leaflet").then((L) => {
      if (cancelled || !containerRef.current) return;

      // Leaflet's default marker icon paths break under bundlers
      // (they're relative to the CSS file, which webpack doesn't
      // preserve) — pointing them at the CDN is the standard fix.
      L.Icon.Default.mergeOptions({
        iconRetinaUrl:
          "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl:
          "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      if (!mapRef.current) {
        mapRef.current = L.map(containerRef.current).setView([lat, lng], 15);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 19,
        }).addTo(mapRef.current);

        markerRef.current = L.marker([lat, lng])
          .addTo(mapRef.current)
          .bindPopup(label ?? "Delivery location");
      } else {
        // Move the existing marker/view instead of recreating the
        // whole map — keeps zoom/pan state and avoids a flicker on
        // every live location update.
        markerRef.current.setLatLng([lat, lng]);
        mapRef.current.setView([lat, lng]);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [lat, lng, label]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-80 w-full overflow-hidden rounded-2xl border border-gray-200"
    />
  );
}
