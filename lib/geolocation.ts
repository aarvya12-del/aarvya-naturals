export type Coordinates = {
  latitude: number;
  longitude: number;
};

export type LocationResult =
  | { success: true; coords: Coordinates }
  | { success: false; message: string };

/**
 * Wraps the browser Geolocation API in a promise. Used both for the
 * automatic prompt at checkout and the manual "Use My Current Location"
 * buttons on the address forms, so the permission-denied / unsupported
 * messaging stays consistent everywhere it's used.
 */
export function requestCurrentLocation(): Promise<LocationResult> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      resolve({
        success: false,
        message: "Location isn't supported on this device/browser.",
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          success: true,
          coords: {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          },
        });
      },
      (error) => {
        resolve({
          success: false,
          message:
            error.code === error.PERMISSION_DENIED
              ? "Location permission denied."
              : "Couldn't detect your location.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}
