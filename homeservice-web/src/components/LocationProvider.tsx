import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthProvider';
import { toast } from 'sonner';

interface Location {
  lat: number;
  lng: number;
}

interface LocationContextType {
  currentLocation: Location | null;
  isLocating: boolean;
  refreshLocation: () => Promise<Location | null>;
}

const LocationContext = createContext<LocationContextType | undefined>(undefined);

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, user } = useAuth();
  const [currentLocation, setCurrentLocation] = useState<Location | null>(null);
  const [isLocating, setIsLocating] = useState(false);

  const refreshLocation = (): Promise<Location | null> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        toast.error('Geolocation is not supported by your browser');
        resolve(null);
        return;
      }

      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const loc = {
            lat: position.coords.latitude,
            lng: position.coords.longitude
          };
          setCurrentLocation(loc);
          setIsLocating(false);
          resolve(loc);
        },
        (error) => {
          setIsLocating(false);
          console.error("Geolocation error:", error);
          // Fallback to default if needed, but better to let user know
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  };

  // Initial fetch
  useEffect(() => {
    refreshLocation();
  }, []);

  // Periodic update for providers
  useEffect(() => {
    if (profile?.role !== 'provider' || !user) return;

    const interval = setInterval(async () => {
      const loc = await refreshLocation();
      if (loc && user.uid) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            location: {
              ...loc,
              address: profile.location?.address || 'Mobile Location'
            }
          });
        } catch (error) {
          console.error("Failed to update provider location:", error);
        }
      }
    }, 30000); // Every 30 seconds for providers

    return () => clearInterval(interval);
  }, [profile?.role, user]);

  return (
    <LocationContext.Provider value={{ currentLocation, isLocating, refreshLocation }}>
      {children}
    </LocationContext.Provider>
  );
};

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (context === undefined) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
};
