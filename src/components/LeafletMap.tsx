import { useEffect, useRef, useState } from 'react';

interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  role: 'patient' | 'ambulance' | 'doctor' | 'hospital' | 'police' | 'volunteer';
  pulse?: boolean;
}

interface LeafletMapProps {
  centerLat: number;
  centerLng: number;
  zoom?: number;
  markers?: MapMarker[];
  routePoints?: [number, number][]; // Line coordinates to draw routes
  height?: string;
}

declare global {
  interface Window {
    L: any;
  }
}

export default function LeafletMap({
  centerLat,
  centerLng,
  zoom = 14,
  markers = [],
  routePoints = [],
  height = '400px'
}: LeafletMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<{ [key: string]: any }>({});
  const routeLineRef = useRef<any>(null);
  const [leafletLoaded, setLeafletLoaded] = useState(false);

  // 1. Dynamic script loader for Leaflet CDN
  useEffect(() => {
    if (window.L) {
      setLeafletLoaded(true);
      return;
    }

    // Load CSS
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);

    // Load JS
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => {
      setLeafletLoaded(true);
    };
    document.body.appendChild(script);

    return () => {
      // Keep Leaflet in global state to prevent reload flashes
    };
  }, []);

  // 2. Initialize Map once Leaflet is ready
  useEffect(() => {
    if (!leafletLoaded || !mapRef.current) return;

    // Destroy existing map if any
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const L = window.L;
    
    // Create map
    const map = L.map(mapRef.current).setView([centerLat, centerLng], zoom);
    mapInstanceRef.current = map;

    // Use a clean modern Mapbox or CartoDB Positron tile style (much cleaner than OSM default!)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 20
    }).addTo(map);

    // Trigger map invalidations to size correctly
    setTimeout(() => {
      map.invalidateSize();
    }, 200);

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [leafletLoaded]);

  // 3. Dynamic Center updates
  useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([centerLat, centerLng]);
    }
  }, [centerLat, centerLng]);

  // 4. Update Markers dynamically
  useEffect(() => {
    if (!leafletLoaded || !mapInstanceRef.current) return;

    const L = window.L;
    const map = mapInstanceRef.current;

    // Remove old markers that are no longer in the list
    Object.keys(markersRef.current).forEach(id => {
      if (!markers.find(m => m.id === id)) {
        markersRef.current[id].remove();
        delete markersRef.current[id];
      }
    });

    // Update or add new markers
    markers.forEach(marker => {
      const { id, lat, lng, title, role, pulse } = marker;
      
      // Select appropriate color and SVG for the role
      let markerColor = '#3B82F6'; // Default Blue
      let iconSvg = '';

      if (role === 'patient') {
        markerColor = '#EF4444'; // Red
        iconSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white">
            <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
          </svg>
        `;
      } else if (role === 'ambulance') {
        markerColor = '#F59E0B'; // Amber
        iconSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white">
            <rect width="18" height="10" x="2" y="6" rx="2"/>
            <path d="M22 10V9a2 2 0 0 0-2-2h-2"/>
            <circle cx="7" cy="18" r="2"/>
            <circle cx="15" cy="18" r="2"/>
          </svg>
        `;
      } else if (role === 'hospital') {
        markerColor = '#10B981'; // Emerald
        iconSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white">
            <path d="M12 22v-4h4v4"/>
            <path d="M18 18H4V6h14v12Z"/>
            <path d="M12 8v4"/>
            <path d="M10 10h4"/>
          </svg>
        `;
      } else if (role === 'doctor') {
        markerColor = '#8B5CF6'; // Purple
        iconSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white">
            <path d="M4.5 16.5c-1.5 1.26-2 2.76-2 4.5"/>
            <path d="M19.5 16.5c1.5 1.26 2 2.76 2 4.5"/>
            <circle cx="12" cy="7" r="4"/>
            <path d="M12 11.5v9"/>
            <path d="M9.5 15h5"/>
          </svg>
        `;
      } else if (role === 'police') {
        markerColor = '#1D4ED8'; // Dark Blue
        iconSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
          </svg>
        `;
      } else if (role === 'volunteer') {
        markerColor = '#EC4899'; // Pink
        iconSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-white">
            <path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4c0-1.1.9-2 2-2h8a2 2 0 0 1 2 2v5Z"/>
            <path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-3"/>
          </svg>
        `;
      }

      // Premium CSS custom divIcon
      const customIcon = L.divIcon({
        html: `
          <div class="relative flex items-center justify-center">
            ${pulse ? `<div class="absolute w-10 h-10 rounded-full animate-ping opacity-25" style="background-color: ${markerColor};"></div>` : ''}
            <div class="flex items-center justify-center w-8 h-8 rounded-full border border-white shadow-lg transition-all duration-300 transform hover:scale-110" style="background-color: ${markerColor};">
              ${iconSvg}
            </div>
          </div>
        `,
        className: 'custom-leaflet-icon',
        iconSize: [32, 32],
        iconAnchor: [16, 16]
      });

      if (markersRef.current[id]) {
        // Update existing marker position
        markersRef.current[id].setLatLng([lat, lng]);
      } else {
        // Create new marker
        const newMarker = L.marker([lat, lng], { icon: customIcon }).addTo(map);
        newMarker.bindPopup(`
          <div class="p-1 font-sans">
            <strong class="text-gray-900 block font-semibold">${title}</strong>
            <span class="text-xs text-gray-500 capitalize">${role}</span>
          </div>
        `);
        markersRef.current[id] = newMarker;
      }
    });

  }, [leafletLoaded, markers]);

  // 5. Update Routes dynamically
  useEffect(() => {
    if (!leafletLoaded || !mapInstanceRef.current) return;

    const L = window.L;
    const map = mapInstanceRef.current;

    // Remove existing route line
    if (routeLineRef.current) {
      routeLineRef.current.remove();
      routeLineRef.current = null;
    }

    if (routePoints && routePoints.length > 0) {
      // Draw smooth, glowing ambulance path
      routeLineRef.current = L.polyline(routePoints, {
        color: '#F59E0B',
        weight: 4,
        opacity: 0.8,
        dashArray: '5, 10',
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);

      // Fit map bounds to show complete path nicely
      map.fitBounds(routeLineRef.current.getBounds(), { padding: [40, 40] });
    }
  }, [leafletLoaded, routePoints]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-800 shadow-sm" style={{ height }}>
      {!leafletLoaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-900 z-10">
          <div className="w-10 h-10 border-4 border-slate-200 border-t-amber-500 rounded-full animate-spin"></div>
          <span className="text-sm text-slate-500 dark:text-slate-400 mt-3 font-mono">Loading Interactive Leaflet GIS Map...</span>
        </div>
      )}
      <div id="leaflet-map" ref={mapRef} className="w-full h-full z-0" />
    </div>
  );
}
