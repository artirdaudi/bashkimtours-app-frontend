export const MAPS_KEY = import.meta.env.GOOGLE_MAPS_API_KEY;

let mapsPromise;

export function loadGoogleMaps() {
  if (window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (!mapsPromise) mapsPromise = new Promise((resolve, reject) => {
    const callback = `btGoogleMapsReady${Date.now()}`;
    const script = document.createElement("script");
    window[callback] = () => { delete window[callback]; resolve(window.google.maps); };
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(MAPS_KEY)}&callback=${callback}&loading=async`;
    script.async = true;
    script.onerror = () => { delete window[callback]; script.remove(); mapsPromise = null; reject(new Error("Google Maps nuk mund të ngarkohet. Kontrollo API key dhe kufizimet e domainit.")); };
    document.head.appendChild(script);
  });
  return mapsPromise;
}
