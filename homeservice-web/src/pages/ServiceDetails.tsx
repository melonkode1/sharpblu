import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, addDoc, collection, serverTimestamp, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { useNotifications } from '../components/NotificationProvider';
import { useLocation } from '../components/LocationProvider';
import { ServiceTemplate, Service, Booking, UserProfile } from '../types/index';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Input } from '../components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { 
  ArrowLeft, 
  Star, 
  Clock, 
  MapPin, 
  ShieldCheck, 
  Zap, 
  CheckCircle2,
  Info,
  Navigation
} from 'lucide-react';
import { toast } from 'sonner';
import { generateOTP } from '../lib/utils';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { runTransaction } from 'firebase/firestore';

export default function ServiceDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { sendNotification } = useNotifications();
  const { currentLocation, refreshLocation, isLocating: isRefreshingLocation } = useLocation();
  const [template, setTemplate] = useState<ServiceTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [bookingLocation, setBookingLocation] = useState({
    address: profile?.location?.address || '',
    lat: profile?.location?.lat || 40.7128,
    lng: profile?.location?.lng || -74.0060
  });

  const [foundProvider, setFoundProvider] = useState<any>(null);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState(false);

  useEffect(() => {
    if (profile?.location) {
      setBookingLocation({
        address: profile.location.address,
        lat: profile.location.lat,
        lng: profile.location.lng
      });
    }
  }, [profile?.location]);

  useEffect(() => {
    const fetchTemplate = async () => {
      if (!id) return;
      try {
        const docRef = doc(db, 'serviceTemplates', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setTemplate({ id: docSnap.id, ...docSnap.data() } as ServiceTemplate);
        } else {
          toast.error('Service not found');
          navigate('/explore');
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `serviceTemplates/${id}`);
      } finally {
        setLoading(false);
      }
    };

    fetchTemplate();
  }, [id, navigate]);

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setBookingLocation({
          address: 'Current GPS Location',
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
        setIsLocating(false);
        toast.success('Location fetched from GPS!');
      },
      (error) => {
        setIsLocating(false);
        console.error("Geolocation error:", error);
        toast.error('Could not get GPS location. Please enter your address manually.');
      }
    );
  };

  const handleBookService = async () => {
    if (!profile || !template) return;

    setIsBooking(true);
    try {
      // 0. Refresh location to get fresh data
      const freshLoc = await refreshLocation();
      const locToUse = freshLoc || { lat: bookingLocation.lat, lng: bookingLocation.lng };

      // 1. Find all services matching this template
      const servicesQuery = query(
        collection(db, 'services'),
        where('name', '==', template.name),
        where('active', '==', true)
      );
      const servicesSnap = await getDocs(servicesQuery);
      const providerIds = Array.from(new Set(servicesSnap.docs.map(d => (d.data() as Service).providerId)));

      if (providerIds.length === 0) {
        toast.error('No providers offer this service currently.');
        setIsBooking(false);
        return;
      }

      // 2. Fetch provider profiles
      const providersQuery = query(
        collection(db, 'users'),
        where('role', '==', 'provider'),
        where('active', '==', true),
        where('engaged', '==', false)
      );
      const providersSnap = await getDocs(providersQuery);
      
      // 3. Filter and find best provider
      const availableProviders = providersSnap.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as any))
        .filter(p => providerIds.includes(p.id) && p.location)
        .map(p => {
          const distance = calculateDistance(
            locToUse.lat,
            locToUse.lng,
            p.location.lat,
            p.location.lng
          );
          return {
            ...p,
            distance,
            eta: Math.ceil(distance * 4) + 2 // 4 mins per km + 2 mins prep
          };
        })
        .filter(p => p.distance <= 3) // Configurable radius (default 3km)
        .sort((a, b) => a.distance - b.distance);

      if (availableProviders.length === 0) {
        toast.error('No providers available nearby at the moment.');
        setIsBooking(false);
        return;
      }

      const bestProvider = availableProviders[0];
      setFoundProvider(bestProvider);
      setIsConfirmDialogOpen(true);
    } catch (error: any) {
      console.error("Finding provider error:", error);
      toast.error('Error finding professional!');
    } finally {
      setIsBooking(false);
    }
  };

  const confirmBooking = async () => {
    if (!profile || !template || !foundProvider) return;

    setIsBooking(true);
    try {
      const providerRef = doc(db, 'users', foundProvider.id);
      
      // Use a transaction to ensure atomic assignment
      const bookingId = await runTransaction(db, async (transaction) => {
        const providerDoc = await transaction.get(providerRef);
        if (!providerDoc.exists()) throw new Error("Provider not found");
        
        const providerData = providerDoc.data() as UserProfile;
        if (providerData.engaged) {
          throw new Error("Provider just became busy. Please try again.");
        }

        // 1. Mark provider as engaged
        transaction.update(providerRef, { engaged: true });

        // 2. Create booking
        const bookingRef = doc(collection(db, 'bookings'));
        const bookingData = {
          customerId: profile.uid,
          customerName: profile.name || profile.email,
          providerId: foundProvider.id,
          providerName: foundProvider.name || foundProvider.email,
          serviceName: template.name,
          category: template.category,
          subCategory: template.subCategory || null,
          location: {
            ...bookingLocation,
            lat: currentLocation?.lat || bookingLocation.lat,
            lng: currentLocation?.lng || bookingLocation.lng
          },
          status: 'pending',
          timestamp: serverTimestamp(),
          paymentStatus: 'unpaid',
          totalAmount: template.basePrice + (template.baseVisitingCharge || 150),
          otp: generateOTP(4),
          providerLocation: foundProvider.location
        };
        transaction.set(bookingRef, bookingData);
        
        return bookingRef.id;
      });

      // Notify the assigned provider
      await sendNotification(
        foundProvider.id,
        'New Job Assigned',
        `You have been assigned a new ${template.name} request.`,
        'booking_update',
        `/bookings/${bookingId}`
      );

      toast.success(`Professional assigned! ETA: ${foundProvider.eta} mins`);
      navigate(`/bookings/${bookingId}`);
    } catch (error: any) {
      console.error("Booking confirmation error:", error);
      toast.error(error.message || 'Failed to confirm booking');
    } finally {
      setIsBooking(false);
      setIsConfirmDialogOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
        <div className="h-12 w-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-muted-foreground animate-pulse">Loading service details...</p>
      </div>
    );
  }

  if (!template) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      <Button 
        variant="ghost" 
        className="group hover:bg-primary/5 -ml-4"
        onClick={() => navigate(-1)}
      >
        <ArrowLeft className="h-4 w-4 mr-2 group-hover:-translate-x-1 transition-transform" />
        Back
      </Button>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Info */}
        <div className="lg:col-span-2 space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Badge variant="secondary" className="bg-primary/10 text-primary border-none uppercase font-bold tracking-wider text-[10px]">
                {template.category}
              </Badge>
              {template.subCategory && (
                <Badge variant="outline" className="uppercase font-bold tracking-wider text-[10px]">
                  {template.subCategory}
                </Badge>
              )}
            </div>
            <h1 className="text-4xl font-bold tracking-tight">{template.name}</h1>
            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <div className="flex items-center gap-1">
                <Star className="h-4 w-4 fill-primary text-primary" />
                <span className="font-bold text-foreground">4.9</span>
                <span>(120+ reviews)</span>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                <span>45-60 mins</span>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-xl font-bold">About this service</h2>
            <p className="text-muted-foreground leading-relaxed">
              {template.description || `Get professional ${template.name} services at your doorstep. Our verified experts ensure high-quality work with guaranteed satisfaction.`}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
              {[
                'Verified Professionals',
                'Transparent Pricing',
                'Quality Guaranteed',
                '24/7 Support'
              ].map((feature) => (
                <div key={feature} className="flex items-center gap-2 text-sm">
                  <CheckCircle2 className="h-5 w-5 text-green-500" />
                  <span>{feature}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-muted/30 rounded-3xl p-6 border border-primary/5 space-y-4">
            <h3 className="font-bold flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Service Guarantee
            </h3>
            <p className="text-sm text-muted-foreground">
              We stand by the quality of our services. If you're not satisfied with the work, we'll make it right at no extra cost. All our professionals undergo rigorous background checks.
            </p>
          </div>
        </div>

        {/* Right Column: Booking Card */}
        <div className="space-y-6">
          <Card className="sticky top-24 border-primary/10 shadow-xl overflow-hidden">
            <CardHeader className="bg-primary/5 border-b border-primary/5">
              <CardTitle className="text-lg">Booking Summary</CardTitle>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-sm">Base Price</span>
                  <span className="font-bold">₹{template.basePrice}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-muted-foreground text-sm">Visiting Charge</span>
                  <span className="font-bold">₹{template.baseVisitingCharge || 150}</span>
                </div>
                <div className="pt-4 border-t flex justify-between items-center">
                  <span className="font-bold">Total Amount</span>
                  <span className="text-2xl font-black text-primary">₹{template.basePrice + (template.baseVisitingCharge || 150)}</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold">Service Location</label>
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="h-6 text-[10px] rounded-full px-2"
                    onClick={handleGetCurrentLocation}
                    disabled={isLocating}
                  >
                    <MapPin className="h-3 w-3 mr-1" />
                    {isLocating ? 'Locating...' : 'Use GPS'}
                  </Button>
                </div>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Enter service address" 
                    className="pl-10 rounded-xl bg-muted/50 border-none h-11"
                    value={bookingLocation.address}
                    onChange={(e) => setBookingLocation(prev => ({ ...prev, address: e.target.value }))}
                  />
                </div>
              </div>

              <div className="bg-primary/5 rounded-2xl p-4 flex gap-3">
                <Info className="h-5 w-5 text-primary shrink-0" />
                <p className="text-[10px] text-muted-foreground leading-relaxed">
                  By booking, you agree to our terms. A professional will be assigned within 3km of your location.
                </p>
              </div>

              <Button 
                className="w-full h-12 rounded-2xl font-bold text-base shadow-lg shadow-primary/20"
                onClick={handleBookService}
                disabled={isBooking || !bookingLocation.address}
              >
                {isBooking ? (
                  <>
                    <Zap className="h-4 w-4 mr-2 animate-pulse" />
                    Finding Professional...
                  </>
                ) : (
                  'Confirm Booking'
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={isConfirmDialogOpen} onOpenChange={setIsConfirmDialogOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Professional Found!</DialogTitle>
            <DialogDescription>
              We've found a professional nearby who can help you.
            </DialogDescription>
          </DialogHeader>
          <div className="py-6 space-y-6">
            <div className="flex items-center justify-between p-4 bg-primary/5 rounded-2xl border border-primary/10">
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground uppercase font-bold">Distance</p>
                <div className="flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-primary" />
                  <span className="text-lg font-bold">{foundProvider?.distance.toFixed(1)} km away</span>
                </div>
              </div>
              <div className="space-y-1 text-right">
                <p className="text-xs text-muted-foreground uppercase font-bold">Est. Arrival</p>
                <div className="flex items-center gap-2 justify-end">
                  <Clock className="h-4 w-4 text-primary" />
                  <span className="text-lg font-bold">{foundProvider?.eta} mins</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Provider Details</p>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/50">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Star className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-bold">{foundProvider?.name || 'Verified Professional'}</p>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
                    <span>4.9 Rating</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setIsConfirmDialogOpen(false)} className="rounded-full flex-1">
              Cancel
            </Button>
            <Button onClick={confirmBooking} disabled={isBooking} className="rounded-full flex-1 font-bold">
              {isBooking ? 'Confirming...' : 'Confirm Booking'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
