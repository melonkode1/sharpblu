import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, onSnapshot, addDoc, collection, serverTimestamp, updateDoc, query, where, getDocs, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { useNotifications } from '../components/NotificationProvider';
import { Service, Booking, BookingStatus, UserProfile } from '../types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { motion } from 'motion/react';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { 
  ArrowLeft, 
  Calendar, 
  Clock, 
  User, 
  Briefcase, 
  DollarSign, 
  Info,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Zap,
  PlayCircle,
  ChevronRight,
  MapPin,
  Lock,
  Navigation
} from 'lucide-react';
import { toast } from 'sonner';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '../components/ui/input-otp';
import LiveMap from '../components/LiveMap';

function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

export default function BookingDetails() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { profile } = useAuth();
  const { sendNotification } = useNotifications();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [isRebooking, setIsRebooking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [isOtpDialogOpen, setIsOtpDialogOpen] = useState(false);

  useEffect(() => {
    if (!bookingId || !profile || !booking) return;
    
    // Only track location during active trip
    const activeStatuses = ['accepted', 'arrived', 'in-progress'];
    if (!activeStatuses.includes(booking.status)) return;

    const updateLocation = () => {
      if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(async (position) => {
          try {
            const coords = {
              lat: position.coords.latitude,
              lng: position.coords.longitude
            };

            if (profile.role === 'provider') {
              await updateDoc(doc(db, 'bookings', bookingId), {
                providerLocation: coords
              });
            } else if (profile.role === 'customer') {
              await updateDoc(doc(db, 'bookings', bookingId), {
                customerLiveLocation: coords
              });
            }
          } catch (err) {
            console.error("Error updating live location:", err);
          }
        }, (error) => {
          console.error("Geolocation error:", error);
        }, {
          enableHighAccuracy: true,
          timeout: 5000,
          maximumAge: 0
        });
      }
    };

    updateLocation();
    const interval = setInterval(updateLocation, 5000); // Every 5 seconds
    return () => clearInterval(interval);
  }, [bookingId, profile, booking?.status]);

  useEffect(() => {
    if (!bookingId) return;

    const unsubscribe = onSnapshot(doc(db, 'bookings', bookingId), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as Booking;
        // Basic security check: only involved parties can see details
        if (profile && (data.customerId === profile.uid || data.providerId === profile.uid || profile.role === 'admin')) {
          setBooking({ id: docSnap.id, ...data });
        } else if (profile) {
          toast.error('You do not have permission to view this booking.');
          navigate('/');
        }
      } else {
        toast.error('Booking not found.');
        navigate('/');
      }
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `bookings/${bookingId}`);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [bookingId, profile, navigate]);

  useEffect(() => {
    if (!booking || profile?.role !== 'customer' || booking.status !== 'pending' || booking.providerId) return;

    const findNextProvider = async () => {
      try {
        // 1. Find all services matching this template
        const servicesQuery = query(
          collection(db, 'services'),
          where('name', '==', booking.serviceName),
          where('active', '==', true)
        );
        const servicesSnap = await getDocs(servicesQuery);
        const providerIds = Array.from(new Set(servicesSnap.docs.map(d => (d.data() as Service).providerId)));

        // 2. Fetch provider profiles
        const providersQuery = query(
          collection(db, 'users'),
          where('role', '==', 'provider'),
          where('active', '==', true),
          where('engaged', '==', false)
        );
        const providersSnap = await getDocs(providersQuery);
        
        const rejectedBy = booking.rejectedBy || [];

        // 3. Filter and find best provider
        const availableProviders = providersSnap.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as any))
          .filter(p => providerIds.includes(p.id) && p.location && !rejectedBy.includes(p.id))
          .map(p => ({
            ...p,
            distance: calculateDistance(
              booking.location.lat,
              booking.location.lng,
              p.location.lat,
              p.location.lng
            )
          }))
          .filter(p => p.distance <= 3)
          .sort((a, b) => a.distance - b.distance);

        if (availableProviders.length > 0) {
          const nextProvider = availableProviders[0];
          const serviceName = booking.serviceName || 'Service';
          
          // Atomic assignment
          await runTransaction(db, async (transaction) => {
            const pRef = doc(db, 'users', nextProvider.id);
            const pSnap = await transaction.get(pRef);
            if (!pSnap.exists() || pSnap.data().engaged) throw new Error("Busy");

            transaction.update(pRef, { engaged: true });
            transaction.update(doc(db, 'bookings', booking.id), {
              providerId: nextProvider.id,
              providerName: nextProvider.name || nextProvider.email,
              providerLocation: nextProvider.location
            });
          });

          // Send notification AFTER successful transaction
          try {
            await sendNotification(
              nextProvider.id,
              'New Job Assigned',
              `You have been assigned a new ${serviceName} request.`,
              'booking_update',
              `/bookings/${booking.id}`
            );
          } catch (notifyErr) {
            console.error("Failed to send notification to next provider:", notifyErr);
          }

          toast.info('Professional found! Assigning...');
        } else {
          // No more providers
          await updateDoc(doc(db, 'bookings', booking.id), { status: 'rejected', cancellationReason: 'No professionals available nearby.' });
          toast.error('No more professionals available nearby.');
        }
      } catch (err) {
        console.error("Error finding next provider:", err);
      }
    };

    const timer = setTimeout(findNextProvider, 2000);
    return () => clearTimeout(timer);
  }, [booking?.status, booking?.providerId, profile?.role]);

  const handleBookAgain = async () => {
    if (!profile || !booking) return;

    setIsRebooking(true);
    try {
      const newBookingRef = await addDoc(collection(db, 'bookings'), {
        customerId: profile.uid,
        customerName: profile.name || profile.email,
        providerId: null, // Always null initially for finding professionals
        providerName: null,
        serviceId: booking.serviceId,
        serviceName: booking.serviceName,
        category: booking.category,
        subCategory: booking.subCategory || null,
        location: booking.location,
        status: 'pending',
        timestamp: serverTimestamp(),
        paymentStatus: 'unpaid',
        totalAmount: booking.totalAmount
      });

      // Broadcast notification logic (similar to dashboard)
      try {
        const { getDocs, query, collection, where } = await import('firebase/firestore');
        const providersQuery = query(
          collection(db, 'users'),
          where('role', '==', 'provider'),
          where('active', '==', true)
        );
        
        const providersSnap = await getDocs(providersQuery);
        const nearbyProviders = providersSnap.docs.filter(doc => {
          const pData = doc.data();
          if (!pData.location || !booking.location) return false;
          
          const R = 6371; // km
          const dLat = (pData.location.lat - booking.location.lat) * Math.PI / 180;
          const dLon = (pData.location.lng - booking.location.lng) * Math.PI / 180;
          const a = 
            Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(booking.location.lat * Math.PI / 180) * Math.cos(pData.location.lat * Math.PI / 180) * 
            Math.sin(dLon/2) * Math.sin(dLon/2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
          const distance = R * c;
          
          return distance <= 3; // 3km radius
        });

        await Promise.all(nearbyProviders.map(pDoc => 
          sendNotification(
            pDoc.id,
            'New Nearby Job',
            `A new ${booking.category} request is available near you.`,
            'booking_update',
            `/bookings/${newBookingRef.id}`
          )
        ));
      } catch (err) {
        console.error("Error broadcasting notifications:", err);
      }

      toast.success('Repeat service request sent! We are finding professionals near you.');
      navigate(`/bookings/${newBookingRef.id}`);
    } catch (error: any) {
      toast.error('Failed to create repeat booking');
    } finally {
      setIsRebooking(false);
    }
  };

  const handleUpdateStatus = async (newStatus: BookingStatus) => {
    if (!booking || !profile) return;

    // If starting service, require OTP
    if (newStatus === 'in-progress' && !booking.otpVerified) {
      setIsOtpDialogOpen(true);
      return;
    }

    setIsUpdating(true);
    try {
      const updates: any = { status: newStatus };
      
      // Generate OTP when accepted
      if (newStatus === 'accepted') {
        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        updates.otp = otp;
      }

      await updateDoc(doc(db, 'bookings', booking.id), updates);

      // If rejected, handle finding next provider
      if (newStatus === 'rejected') {
        // 1. Mark current provider as unengaged
        await updateDoc(doc(db, 'users', profile.uid), { engaged: false });
        
        // 2. Add to rejectedBy
        const rejectedBy = booking.rejectedBy || [];
        await updateDoc(doc(db, 'bookings', booking.id), { 
          rejectedBy: [...rejectedBy, profile.uid],
          providerId: null,
          providerName: null,
          status: 'pending' // Reset to pending to find next
        });

        // 3. Trigger next assignment (this will be handled by the customer's view or a background process)
        // For simplicity in this demo, we'll let the customer's view handle it if they are on the page,
        // or we can try to find the next one right here if we have the data.
        // Better: The customer's BookingDetails page will see status='pending' and no providerId, 
        // and it can show a "Finding next professional..." state.
      }

      // If completed or cancelled, mark provider as unengaged
      if (newStatus === 'completed' || newStatus === 'cancelled') {
        if (booking.providerId) {
          await updateDoc(doc(db, 'users', booking.providerId), { engaged: false });
        }
      }

      await sendNotification(
        booking.customerId,
        'Booking Update',
        `Your booking for ${booking.serviceName} has been ${newStatus}.`,
        'booking_update',
        `/bookings/${booking.id}`
      );

      toast.success(`Booking ${newStatus} successfully!`);
    } catch (error: any) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!booking || otpInput !== booking.otp) {
      toast.error('Invalid OTP. Please ask the customer for the correct code.');
      return;
    }

    setIsUpdating(true);
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: 'in-progress',
        otpVerified: true
      });

      await sendNotification(
        booking.customerId,
        'Service Started',
        `Your service for ${booking.serviceName} has started.`,
        'booking_update',
        `/bookings/${booking.id}`
      );

      toast.success('OTP Verified! Service started.');
      setIsOtpDialogOpen(false);
    } catch (error: any) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    } finally {
      setIsUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!booking) return null;

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="h-5 w-5 text-green-500" />;
      case 'rejected': return <XCircle className="h-5 w-5 text-destructive" />;
      case 'pending': return <Clock className="h-5 w-5 text-yellow-500" />;
      default: return <Info className="h-5 w-5 text-primary" />;
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <Button 
        variant="ghost" 
        onClick={() => navigate(-1)} 
        className="mb-4"
      >
        <ArrowLeft className="h-4 w-4 mr-2" />
        Back
      </Button>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-6"
      >
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{booking.serviceName}</h1>
            <p className="text-muted-foreground">Booking ID: {booking.id}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={
              booking.status === 'completed' ? 'default' : 
              booking.status === 'pending' ? 'outline' : 
              'secondary'
            } className="text-sm px-4 py-1 capitalize">
              {booking.status}
            </Badge>
            {booking.paymentStatus === 'paid' && (
              <Badge className="bg-green-600 text-white text-sm px-4 py-1">PAID</Badge>
            )}
          </div>
        </div>

        {/* Live Map Section */}
        {['accepted', 'arrived', 'in-progress'].includes(booking.status) && (
          <Card className="overflow-hidden border-primary/20 shadow-lg">
            <CardHeader className="bg-primary/5 border-b border-primary/10 py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-bold flex items-center gap-2">
                  <Navigation className="h-4 w-4 text-primary" />
                  Live Tracking
                </CardTitle>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <div className="flex items-center gap-1">
                    <Navigation className="h-3 w-3 text-secondary" />
                    <span>Professional</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <User className="h-3 w-3 text-primary" />
                    <span>You</span>
                  </div>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0 relative">
              <LiveMap 
                customerLoc={booking.location}
                providerLoc={booking.providerLocation}
                customerLiveLoc={booking.customerLiveLocation}
                status={booking.status}
              />
              
              {/* Floating Overlay for Distance/ETA */}
              {booking.providerLocation && (
                <div className="absolute bottom-4 left-4 right-4 z-[1000]">
                  <div className="bg-white/95 backdrop-blur-sm rounded-2xl p-4 shadow-xl border border-primary/10 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Navigation className="h-5 w-5 text-primary animate-pulse" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-muted-foreground tracking-wider">Estimated Arrival</p>
                        <p className="text-lg font-black text-secondary">
                          {Math.ceil(calculateDistance(
                            booking.customerLiveLocation?.lat || booking.location.lat,
                            booking.customerLiveLocation?.lng || booking.location.lng,
                            booking.providerLocation.lat,
                            booking.providerLocation.lng
                          ) * 4) + 2} mins
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-bold uppercase text-muted-foreground tracking-wider">Distance</p>
                      <p className="text-lg font-black text-primary">
                        {calculateDistance(
                          booking.customerLiveLocation?.lat || booking.location.lat,
                          booking.customerLiveLocation?.lng || booking.location.lng,
                          booking.providerLocation.lat,
                          booking.providerLocation.lng
                        ).toFixed(1)} km
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Card className="md:col-span-2">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="h-5 w-5 text-primary" />
                Service Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <Calendar className="h-4 w-4" /> Date
                  </p>
                  <p className="font-medium">{booking.timestamp?.toDate().toLocaleDateString()}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <Clock className="h-4 w-4" /> Time
                  </p>
                  <p className="font-medium">{booking.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <Briefcase className="h-4 w-4" /> Provider
                  </p>
                  <p className="font-medium">
                    {profile?.role === 'customer' && booking.status === 'pending' 
                      ? 'Matching with Professional...' 
                      : (booking.providerName || 'Assigning...')}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground flex items-center gap-2">
                    <User className="h-4 w-4" /> Customer
                  </p>
                  <p className="font-medium">{booking.customerName}</p>
                </div>
              </div>

              <div className="pt-6 border-t">
                <div className="flex justify-between items-center">
                  <p className="text-lg font-bold">Total Amount</p>
                  <p className="text-2xl font-bold text-primary">₹{booking.totalAmount}</p>
                </div>
                <p className="text-sm text-muted-foreground mt-1">
                  {booking.paymentStatus === 'paid' ? 'Paid via Servicely Secure Payment' : 'Payment pending'}
                </p>
              </div>

              {profile?.role === 'provider' && booking.status === 'pending' && (
                <div className="pt-6 border-t">
                  <div className="bg-primary/5 rounded-2xl p-4 space-y-3 border border-primary/10">
                    <p className="text-xs font-bold uppercase text-muted-foreground">Travel Info</p>
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <Navigation className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">
                          {calculateDistance(
                            booking.location.lat, 
                            booking.location.lng, 
                            profile.location?.lat || 0, 
                            profile.location?.lng || 0
                          ).toFixed(1)} km to customer
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        <span className="text-sm font-medium">
                          ~{Math.ceil(calculateDistance(
                            booking.location.lat, 
                            booking.location.lng, 
                            profile.location?.lat || 0, 
                            profile.location?.lng || 0
                          ) * 4)} mins travel
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {booking.status !== 'pending' && booking.status !== 'completed' && booking.status !== 'rejected' && booking.providerLocation && (
                <div className="pt-6 border-t">
                  <div className="bg-primary/5 rounded-2xl p-4 flex items-center justify-between border border-primary/10">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <Navigation className="h-5 w-5 text-primary animate-pulse" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase text-muted-foreground">Live Tracking</p>
                        <p className="text-sm font-medium">
                          {profile?.role === 'customer' ? 'Provider is' : 'You are'} approx. {' '}
                          <span className="text-primary font-bold">
                            {calculateDistance(
                              booking.location.lat, 
                              booking.location.lng, 
                              booking.providerLocation.lat, 
                              booking.providerLocation.lng
                            ).toFixed(1)} km
                          </span> away
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {profile?.role === 'customer' && booking.otp && !booking.otpVerified && (
                <div className="pt-6 border-t">
                  <div className="bg-green-50 border border-green-100 rounded-2xl p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center">
                        <Lock className="h-5 w-5 text-green-600" />
                      </div>
                      <div>
                        <p className="text-xs font-bold uppercase text-green-600">Service OTP</p>
                        <p className="text-sm text-green-800">Share this with the provider to start service</p>
                      </div>
                    </div>
                    <div className="text-2xl font-black tracking-widest text-green-700 bg-white px-4 py-2 rounded-xl border border-green-200 shadow-sm">
                      {booking.otp}
                    </div>
                  </div>
                </div>
              )}

              {profile?.role === 'provider' && booking.status !== 'completed' && booking.status !== 'rejected' && (
                <div className="pt-6 border-t space-y-4">
                  <p className="font-bold">Manage Booking</p>
                  <div className="flex flex-wrap gap-3">
                    {booking.status === 'pending' && (
                      <>
                        <Button 
                          className="bg-green-600 hover:bg-green-700 rounded-full" 
                          onClick={() => handleUpdateStatus('accepted')}
                          disabled={isUpdating}
                        >
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Accept Request
                        </Button>
                        <Button 
                          variant="outline" 
                          className="text-destructive border-destructive hover:bg-destructive hover:text-white rounded-full"
                          onClick={() => handleUpdateStatus('rejected')}
                          disabled={isUpdating}
                        >
                          <XCircle className="h-4 w-4 mr-2" />
                          Decline
                        </Button>
                      </>
                    )}
                    {booking.status === 'accepted' && (
                      <Button 
                        className="bg-primary rounded-full" 
                        onClick={() => handleUpdateStatus('arrived')}
                        disabled={isUpdating}
                      >
                        <MapPin className="h-4 w-4 mr-2" />
                        I Have Arrived
                      </Button>
                    )}
                    {booking.status === 'arrived' && (
                      <Button 
                        className="bg-primary rounded-full" 
                        onClick={() => handleUpdateStatus('in-progress')}
                        disabled={isUpdating}
                      >
                        <PlayCircle className="h-4 w-4 mr-2" />
                        Start Service
                      </Button>
                    )}
                    {booking.status === 'in-progress' && (
                      <Button 
                        className="bg-green-600 hover:bg-green-700 rounded-full" 
                        onClick={() => handleUpdateStatus('payment-pending')}
                        disabled={isUpdating}
                      >
                        <Clock className="h-4 w-4 mr-2" />
                        Request Payment
                      </Button>
                    )}
                    {booking.status === 'payment-pending' && (
                      <Button 
                        className="bg-green-600 hover:bg-green-700 rounded-full" 
                        onClick={() => handleUpdateStatus('completed')}
                        disabled={isUpdating}
                      >
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        Mark as Completed
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Status Timeline</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Booking Created */}
                <div className="flex items-start gap-3">
                  <div className="mt-1 h-3 w-3 rounded-full bg-primary shrink-0 flex items-center justify-center z-10">
                    <div className="h-1.5 w-1.5 rounded-full bg-white" />
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-bold">Booking Created</p>
                    <p className="text-xs text-muted-foreground">{booking.timestamp?.toDate().toLocaleString()}</p>
                    <p className="text-xs mt-1">
                      {profile?.role === 'customer' && booking.status === 'pending'
                        ? 'Request broadcasted to nearby professionals'
                        : `Request sent to ${booking.providerName || 'provider'}`}
                    </p>
                  </div>
                </div>

                {booking.status === 'cancelled' ? (
                  <div className="flex items-start gap-3">
                    <div className="mt-1 h-3 w-3 rounded-full bg-red-500 shrink-0 flex items-center justify-center z-10">
                      <div className="h-1.5 w-1.5 rounded-full bg-white" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-red-600">Booking Cancelled</p>
                      <p className="text-xs text-muted-foreground">
                        {booking.cancellationReason || 'The booking was cancelled.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-start gap-3">
                      <div className={`mt-1 h-3 w-3 rounded-full shrink-0 flex items-center justify-center z-10 ${
                        ['accepted', 'in-progress', 'completed'].includes(booking.status) ? 'bg-primary' : 'bg-muted'
                      }`}>
                        {['accepted', 'in-progress', 'completed'].includes(booking.status) && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                      </div>
                      <div className="flex-1">
                        <p className={`text-sm font-bold ${['accepted', 'in-progress', 'completed'].includes(booking.status) ? 'text-foreground' : 'text-muted-foreground'}`}>
                          Provider Accepted
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {booking.status === 'pending' ? 'Waiting for response...' : 
                           booking.status === 'rejected' ? 'Request was declined' : 'Provider is ready'}
                        </p>
                      </div>
                    </div>

                <div className="flex items-start gap-3">
                  <div className={`mt-1 h-3 w-3 rounded-full shrink-0 flex items-center justify-center ${
                    ['arrived', 'in-progress', 'payment-pending', 'completed'].includes(booking.status) ? 'bg-primary' : 'bg-muted'
                  }`}>
                    {['arrived', 'in-progress', 'payment-pending', 'completed'].includes(booking.status) && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-bold ${['arrived', 'in-progress', 'payment-pending', 'completed'].includes(booking.status) ? 'text-foreground' : 'text-muted-foreground'}`}>
                      Provider Arrived
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {booking.status === 'arrived' ? 'Provider is at your location' : 
                       ['in-progress', 'payment-pending', 'completed'].includes(booking.status) ? 'Provider arrived' : 'Awaiting arrival'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className={`mt-1 h-3 w-3 rounded-full shrink-0 flex items-center justify-center ${
                    ['in-progress', 'payment-pending', 'completed'].includes(booking.status) ? 'bg-primary' : 'bg-muted'
                  }`}>
                    {['in-progress', 'payment-pending', 'completed'].includes(booking.status) && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-bold ${['in-progress', 'payment-pending', 'completed'].includes(booking.status) ? 'text-foreground' : 'text-muted-foreground'}`}>
                      Service In Progress
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {booking.status === 'in-progress' ? 'Work is currently being done' : 
                       ['payment-pending', 'completed'].includes(booking.status) ? 'Work was completed' : 'Not started yet'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className={`mt-1 h-3 w-3 rounded-full shrink-0 flex items-center justify-center ${
                    ['payment-pending', 'completed'].includes(booking.status) ? 'bg-primary' : 'bg-muted'
                  }`}>
                    {['payment-pending', 'completed'].includes(booking.status) && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-bold ${['payment-pending', 'completed'].includes(booking.status) ? 'text-foreground' : 'text-muted-foreground'}`}>
                      Payment Requested
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {booking.status === 'payment-pending' ? 'Provider is waiting for payment' : 
                       booking.status === 'completed' ? 'Payment was processed' : 'Pending completion'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className={`mt-1 h-3 w-3 rounded-full shrink-0 flex items-center justify-center ${
                    booking.status === 'completed' ? 'bg-primary' : 'bg-muted'
                  }`}>
                    {booking.status === 'completed' && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-bold ${booking.status === 'completed' ? 'text-foreground' : 'text-muted-foreground'}`}>
                      Service Completed
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {booking.status === 'completed' ? 'Service finalized and closed' : 'Awaiting completion'}
                    </p>
                  </div>
                </div>
              </>
            )}

            {booking.paymentStatus === 'paid' && (
                  <div className="flex items-start gap-3">
                    <div className="mt-1 h-3 w-3 rounded-full bg-green-500 shrink-0 flex items-center justify-center">
                      <div className="h-1.5 w-1.5 rounded-full bg-white" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-bold text-green-600">Payment Completed</p>
                      <p className="text-xs text-muted-foreground">Payment verified successfully</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {profile?.role === 'customer' && (booking.status === 'completed' || booking.status === 'rejected') && (
              <Card className="border-primary bg-primary/5">
                <CardHeader>
                  <CardTitle className="text-lg">Book Again?</CardTitle>
                  <CardDescription>Need this service again? Re-book with the same provider instantly.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button 
                    className="w-full rounded-full" 
                    onClick={handleBookAgain}
                    disabled={isRebooking}
                  >
                    <RefreshCw className={`h-4 w-4 mr-2 ${isRebooking ? 'animate-spin' : ''}`} />
                    {isRebooking ? 'Re-booking...' : 'Book Service Again'}
                  </Button>
                </CardContent>
              </Card>
            )}

            <Card className="bg-primary/5 border-primary/20">
              <CardContent className="pt-6">
                <div className="flex items-center gap-3 text-primary mb-2">
                  <AlertCircle className="h-5 w-5" />
                  <span className="font-bold">Need Help?</span>
                </div>
                <p className="text-sm text-muted-foreground mb-4">
                  If you have any issues with this booking, please contact our support team.
                </p>
                <Button variant="outline" className="w-full border-primary text-primary hover:bg-primary hover:text-white">
                  Contact Support
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </motion.div>

      <Dialog open={isOtpDialogOpen} onOpenChange={setIsOtpDialogOpen}>
        <DialogContent className="sm:max-w-[400px] rounded-3xl">
          <DialogHeader>
            <DialogTitle className="text-center text-xl">Verify Service OTP</DialogTitle>
            <DialogDescription className="text-center">
              Ask the customer for the 4-digit OTP to start the service.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col items-center justify-center py-6 space-y-6">
            <InputOTP
              maxLength={4}
              value={otpInput}
              onChange={(value) => setOtpInput(value)}
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} className="h-14 w-14 text-xl" />
                <InputOTPSlot index={1} className="h-14 w-14 text-xl" />
                <InputOTPSlot index={2} className="h-14 w-14 text-xl" />
                <InputOTPSlot index={3} className="h-14 w-14 text-xl" />
              </InputOTPGroup>
            </InputOTP>
            <Button 
              className="w-full rounded-full h-12 text-lg" 
              onClick={handleVerifyOtp}
              disabled={otpInput.length !== 4 || isUpdating}
            >
              {isUpdating ? 'Verifying...' : 'Verify & Start Service'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
