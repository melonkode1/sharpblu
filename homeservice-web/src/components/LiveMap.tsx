import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import { MapPin, Navigation, User } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

interface LiveMapProps {
  customerLoc: { lat: number; lng: number };
  providerLoc?: { lat: number; lng: number };
  customerLiveLoc?: { lat: number; lng: number };
  status: string;
}

// Custom icons using Lucide
const createCustomIcon = (IconComponent: any, color: string) => {
  const iconMarkup = renderToStaticMarkup(
    <div style={{ color: color, backgroundColor: 'white', borderRadius: '50%', padding: '4px', border: `2px solid ${color}`, display: 'flex', alignItems: 'center', justifyItems: 'center' }}>
      <IconComponent size={20} />
    </div>
  );
  return L.divIcon({
    html: iconMarkup,
    className: 'custom-leaflet-icon',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
};

const customerIcon = createCustomIcon(User, '#FF6321');
const providerIcon = createCustomIcon(Navigation, '#141414');
const destinationIcon = createCustomIcon(MapPin, '#FF6321');

// Component to auto-center map when markers move
function MapAutoCenter({ positions }: { positions: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (positions.length > 0) {
      const bounds = L.latLngBounds(positions);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    }
  }, [positions, map]);
  return null;
}

export default function LiveMap({ customerLoc, providerLoc, customerLiveLoc, status }: LiveMapProps) {
  const [route, setRoute] = useState<[number, number][]>([]);

  useEffect(() => {
    const points: [number, number][] = [];
    if (providerLoc) points.push([providerLoc.lat, providerLoc.lng]);
    
    // Use live location if available, otherwise fixed service location
    const targetLoc = customerLiveLoc || customerLoc;
    points.push([targetLoc.lat, targetLoc.lng]);
    
    setRoute(points);
  }, [customerLoc, providerLoc, customerLiveLoc]);

  const center: [number, number] = providerLoc 
    ? [providerLoc.lat, providerLoc.lng] 
    : [customerLoc.lat, customerLoc.lng];

  const positions: [number, number][] = [];
  if (providerLoc) positions.push([providerLoc.lat, providerLoc.lng]);
  if (customerLiveLoc) positions.push([customerLiveLoc.lat, customerLiveLoc.lng]);
  positions.push([customerLoc.lat, customerLoc.lng]);

  return (
    <div className="h-[400px] w-full rounded-2xl overflow-hidden border shadow-inner relative z-0">
      <MapContainer 
        center={center} 
        zoom={13} 
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        
        {/* Service Destination Marker */}
        <Marker position={[customerLoc.lat, customerLoc.lng]} icon={destinationIcon}>
          <Popup>Service Location</Popup>
        </Marker>

        {/* Customer Live Marker (if different from service loc) */}
        {customerLiveLoc && (
          <Marker position={[customerLiveLoc.lat, customerLiveLoc.lng]} icon={customerIcon}>
            <Popup>Customer (Live)</Popup>
          </Marker>
        )}

        {/* Provider Marker */}
        {providerLoc && (
          <Marker position={[providerLoc.lat, providerLoc.lng]} icon={providerIcon}>
            <Popup>Professional</Popup>
          </Marker>
        )}

        {/* Route Line */}
        {route.length > 1 && (
          <Polyline 
            positions={route} 
            color="#FF6321" 
            weight={4} 
            opacity={0.6} 
            dashArray="10, 10"
          />
        )}

        <MapAutoCenter positions={positions} />
      </MapContainer>
    </div>
  );
}
