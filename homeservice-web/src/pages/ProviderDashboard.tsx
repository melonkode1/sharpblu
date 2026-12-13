import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy, updateDoc, doc, addDoc, serverTimestamp, writeBatch, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { useNotifications } from '../components/NotificationProvider';
import { Service, Booking, BookingStatus } from '../types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Switch } from '../components/ui/switch';
import { 
  MapPin,
  Plus, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  DollarSign, 
  Briefcase,
  TrendingUp,
  Users,
  Settings,
  ArrowRight,
  Power,
  PowerOff,
  X,
  Zap
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

import { SUB_CATEGORIES } from '../constants';

export default function ProviderDashboard() {
  const { profile } = useAuth();
  const { sendNotification } = useNotifications();
  const navigate = useNavigate();
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [activeTab, setActiveTab] = useState('available');
  
  const [availableJobs, setAvailableJobs] = useState<Booking[]>([]);
  const [lastJobCount, setLastJobCount] = useState(0);
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [tempAddress, setTempAddress] = useState(profile?.location?.address || '');
  const [tempLat, setTempLat] = useState(profile?.location?.lat?.toString() || '40.7128');
  const [tempLng, setTempLng] = useState(profile?.location?.lng?.toString() || '-74.0060');
  const [isLocating, setIsLocating] = useState(false);

  // History filters
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState('all');
  const [historyStartDate, setHistoryStartDate] = useState('');
  const [historyEndDate, setHistoryEndDate] = useState('');

  // Helper to calculate distance between two points in km
  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Radius of the earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c;
    return d;
  };

  useEffect(() => {
    if (!profile?.uid) return;

    // Fetch provider's services
    const unsubscribeServices = onSnapshot(
      query(collection(db, 'services'), where('providerId', '==', profile.uid)),
      (snapshot) => {
        setServices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Service)));
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'services');
      }
    );

    // Fetch provider's assigned bookings
    const unsubscribeBookings = onSnapshot(
      query(
        collection(db, 'bookings'), 
        where('providerId', '==', profile.uid),
        orderBy('timestamp', 'desc')
      ),
      (snapshot) => {
        setBookings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking)));
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'bookings');
      }
    );

    // Fetch available jobs (broadcasted)
    const unsubscribeAvailable = onSnapshot(
      query(
        collection(db, 'bookings'),
        where('status', '==', 'pending'),
        where('providerId', '==', null)
      ),
      (snapshot) => {
        setAvailableJobs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking)));
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'bookings');
      }
    );

    return () => {
      unsubscribeServices();
      unsubscribeBookings();
      unsubscribeAvailable();
    };
  }, [profile?.uid]);

  // 30-minute timeout check for pending jobs
  useEffect(() => {
    const checkTimeouts = async () => {
      const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
      
      const pendingBookings = availableJobs.filter(job => {
        const jobTime = job.timestamp?.toDate();
        return jobTime && jobTime < thirtyMinsAgo;
      });

      for (const job of pendingBookings) {
        try {
          await updateDoc(doc(db, 'bookings', job.id), {
            status: 'cancelled',
            cancellationReason: 'No providers accepted the request within 30 minutes.'
          });
          
          await sendNotification(
            job.customerId,
            'Booking Cancelled',
            `Your request for ${job.serviceName} was cancelled as no providers were available.`,
            'booking_update',
            `/bookings/${job.id}`
          );
        } catch (error: any) {
          handleFirestoreError(error, OperationType.UPDATE, `bookings/${job.id}`);
        }
      }
    };

    const interval = setInterval(checkTimeouts, 60000); // Check every minute
    checkTimeouts(); // Initial check

    return () => clearInterval(interval);
  }, [availableJobs, sendNotification]);

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.uid) return;

    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        location: {
          address: tempAddress,
          lat: parseFloat(tempLat),
          lng: parseFloat(tempLng)
        }
      });
      toast.success('Location updated successfully!');
      setIsUpdatingLocation(false);
    } catch (error) {
      toast.error('Failed to update location');
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by your browser');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setTempLat(position.coords.latitude.toString());
        setTempLng(position.coords.longitude.toString());
        setTempAddress('Current GPS Location');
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

  const handleToggleProfile = async (active: boolean) => {
    if (!profile?.uid) return;
    try {
      const batch = writeBatch(db);
      
      // Update user profile
      const updates: any = { active };
      if (!active) {
        updates.engaged = false; // Reset engaged if going offline
      }
      batch.update(doc(db, 'users', profile.uid), updates);
      
      // Update all provider's services
      const servicesSnapshot = await getDocs(
        query(collection(db, 'services'), where('providerId', '==', profile.uid))
      );
      
      servicesSnapshot.docs.forEach((serviceDoc) => {
        batch.update(serviceDoc.ref, { active });
      });
      
      await batch.commit();
      toast.success(`Profile ${active ? 'activated' : 'deactivated'}!`);
    } catch (error) {
      toast.error('Failed to update profile status');
    }
  };

  const handleAcceptJob = async (booking: Booking) => {
    if (!profile?.uid) return;

    try {
      const otp = Math.floor(1000 + Math.random() * 9000).toString();
      const updates: any = {
        providerId: profile.uid,
        providerName: profile.name || profile.email,
        status: 'accepted',
        otp: otp
      };

      if (profile.location) {
        updates.providerLocation = {
          lat: profile.location.lat,
          lng: profile.location.lng
        };
      }

      await updateDoc(doc(db, 'bookings', booking.id), updates);

      await sendNotification(
        booking.customerId,
        'Job Accepted',
        `${profile.name || profile.email} has accepted your job request for ${booking.category}.`,
        'booking_update',
        `/bookings/${booking.id}`
      );

      toast.success('Job accepted successfully!');
    } catch (error: any) {
      handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  const handleRejectJob = async (booking: Booking) => {
    if (!profile?.uid) return;
    try {
      const rejectedBy = booking.rejectedBy || [];
      const updates: any = {
        rejectedBy: [...rejectedBy, profile.uid]
      };

      // If it was directly assigned to this provider, reset assignment
      if (booking.providerId === profile.uid) {
        updates.providerId = null;
        updates.providerName = null;
        updates.status = 'pending';
        // Also mark provider as unengaged
        await updateDoc(doc(db, 'users', profile.uid), { engaged: false });
      }

      await updateDoc(doc(db, 'bookings', booking.id), updates);
      toast.info('Job hidden. You won\'t see this request again.');
    } catch (error) {
      toast.error('Failed to reject job');
    }
  };

  const handleUpdateBookingStatus = async (booking: Booking, newStatus: BookingStatus) => {
    try {
      await updateDoc(doc(db, 'bookings', booking.id), {
        status: newStatus
      });
      
      // Send notification to customer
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
    }
  };

  const filteredAvailableJobs = availableJobs.filter(job => {
    // Check if provider profile is active
    if (profile?.active === false) return false;

    // Check if provider has already rejected this job
    if (job.rejectedBy?.includes(profile.uid)) return false;

    // Check if provider has a service in this category
    const providerService = services.find(s => s.category === job.category && s.active);
    if (!providerService) return false;

    // Check if job is within provider's service radius (strict 3km limit as per user request)
    if (!profile?.location || !job.location) return true; // Default to show if location missing

    const distance = calculateDistance(
      profile.location.lat, 
      profile.location.lng, 
      job.location.lat, 
      job.location.lng
    );
    // User requested 2-3km radius. We'll use 3km as the upper bound.
    return distance <= 3; 
  });

  // Alert for new nearby jobs
  useEffect(() => {
    if (filteredAvailableJobs.length > lastJobCount) {
      const newJob = filteredAvailableJobs[0];
      toast.info(`New Nearby Job: ${newJob.serviceName}`, {
        description: `A new request is available within 3km.`,
        action: {
          label: 'View',
          onClick: () => navigate('/provider')
        }
      });
    }
    setLastJobCount(filteredAvailableJobs.length);
  }, [filteredAvailableJobs.length, lastJobCount, navigate]);

  const stats = {
    earnings: bookings.filter(b => b.status === 'completed').reduce((acc, b) => acc + b.totalAmount, 0),
    activeJobs: bookings.filter(b => ['accepted', 'arrived', 'in-progress', 'payment-pending'].includes(b.status)).length,
    completedJobs: bookings.filter(b => b.status === 'completed').length,
    pendingRequests: filteredAvailableJobs.length + bookings.filter(b => b.status === 'pending' && b.providerId === profile?.uid).length,
    totalServices: services.filter(s => !s.deleted).length
  };

  const filteredHistory = bookings.filter(b => {
    if (b.status !== 'completed') return false;
    
    if (historyCategoryFilter !== 'all' && b.category !== historyCategoryFilter) return false;
    
    if (historyStartDate) {
      const start = new Date(historyStartDate);
      if (b.timestamp.toDate() < start) return false;
    }
    
    if (historyEndDate) {
      const end = new Date(historyEndDate);
      // Set to end of day
      end.setHours(23, 59, 59, 999);
      if (b.timestamp.toDate() > end) return false;
    }
    
    return true;
  });

  const historyCategories = Array.from(new Set(bookings.filter(b => b.status === 'completed').map(b => b.category)));

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-card p-6 rounded-2xl border shadow-sm">
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight">Provider Dashboard</h1>
            <div className="flex gap-2">
              <Badge variant={profile?.active ? "default" : "secondary"} className="h-6">
                {profile?.active ? "Online" : "Offline"}
              </Badge>
              {profile?.engaged && (
                <Badge variant="destructive" className="h-6 animate-pulse">
                  Busy / Engaged
                </Badge>
              )}
            </div>
          </div>
          <p className="text-muted-foreground mt-1">Manage your services and track your earnings.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
          <div className="flex items-center gap-3 bg-background px-4 py-2 rounded-full border">
            <Label htmlFor="profile-status" className="text-sm font-medium cursor-pointer">
              {profile?.active ? 'Active' : 'Inactive'}
            </Label>
            <Switch 
              id="profile-status"
              checked={profile?.active || false}
              onCheckedChange={handleToggleProfile}
            />
          </div>

          <Button className="rounded-full px-6" onClick={() => navigate('/my-services')}>
            <Briefcase className="h-4 w-4 mr-2" />
            Manage Services
          </Button>
        </div>
      </div>

      {/* Location Warning */}
      {!profile?.location && (
        <Card className="border-yellow-500/50 bg-yellow-500/5 p-6 rounded-2xl">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-center md:text-left">
              <div className="h-12 w-12 rounded-full bg-yellow-500/10 flex items-center justify-center text-yellow-600">
                <MapPin className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Business Location Missing</h3>
                <p className="text-sm text-muted-foreground">You must set your business location to see jobs within your service radius.</p>
              </div>
            </div>
            <Button 
              onClick={() => navigate('/profile')}
              className="rounded-full bg-yellow-600 hover:bg-yellow-700 text-white"
            >
              Set Business Location
            </Button>
          </div>
        </Card>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Earnings</CardTitle>
            <DollarSign className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">₹{stats.earnings.toFixed(2)}</div>
            <p className="text-xs text-muted-foreground">+20.1% from last month</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Jobs</CardTitle>
            <Briefcase className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeJobs}</div>
            <p className="text-xs text-muted-foreground">Jobs currently in progress</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Requests</CardTitle>
            <Clock className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pendingRequests}</div>
            <p className="text-xs text-muted-foreground">Awaiting your response</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Completed Jobs</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.completedJobs}</div>
            <p className="text-xs text-muted-foreground">Total successful jobs</p>
          </CardContent>
        </Card>
        <Card 
          className="cursor-pointer hover:border-primary/50 transition-colors"
          onClick={() => navigate('/my-services')}
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Services</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalServices}</div>
            <p className="text-xs text-muted-foreground">Active service listings</p>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <TabsList className="hidden md:flex">
            <TabsTrigger value="available">Available Jobs ({filteredAvailableJobs.length})</TabsTrigger>
            <TabsTrigger value="active">Active Jobs ({stats.activeJobs})</TabsTrigger>
            <TabsTrigger value="history">History ({stats.completedJobs})</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          <div className="w-full md:hidden">
            <Select value={activeTab} onValueChange={setActiveTab}>
              <SelectTrigger className="w-full rounded-xl">
                <SelectValue placeholder="Select tab" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="available">Available Jobs ({filteredAvailableJobs.length})</SelectItem>
                <SelectItem value="active">Active Jobs ({stats.activeJobs})</SelectItem>
                <SelectItem value="history">History ({stats.completedJobs})</SelectItem>
                <SelectItem value="settings">Settings</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <TabsContent value="available">
          <div className="space-y-4">
            {!profile?.active && (
              <Card className="border-yellow-500/50 bg-yellow-500/5 p-6 rounded-2xl">
                <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4 text-center md:text-left">
                    <div className="h-12 w-12 rounded-full bg-yellow-500/10 flex items-center justify-center text-yellow-600">
                      <PowerOff className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg">You are currently Offline</h3>
                      <p className="text-sm text-muted-foreground">Go online to start receiving and accepting new job requests in your area.</p>
                    </div>
                  </div>
                  <Button 
                    onClick={() => handleToggleProfile(true)}
                    className="rounded-full bg-yellow-600 hover:bg-yellow-700 text-white"
                  >
                    <Power className="h-4 w-4 mr-2" />
                    Go Online
                  </Button>
                </div>
              </Card>
            )}

            {/* Direct Assignments First */}
            {bookings.filter(b => b.status === 'pending' && b.providerId === profile?.uid).length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold uppercase tracking-wider text-primary flex items-center gap-2">
                  <Zap className="h-4 w-4" />
                  Direct Requests (Assigned to You)
                </h3>
                {bookings.filter(b => b.status === 'pending' && b.providerId === profile?.uid).map((booking) => (
                  <Card key={booking.id} className="flex flex-col md:flex-row items-center p-4 gap-4 border-primary bg-primary/5 shadow-md">
                    <div className="h-12 w-12 rounded-full bg-primary/20 flex items-center justify-center text-primary shrink-0">
                      <Clock className="h-6 w-6 animate-pulse" />
                    </div>
                    <div className="flex-1 text-center md:text-left">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="default">{booking.category}</Badge>
                        <span className="text-xs font-bold text-primary">
                          {profile?.location && booking.location ? 
                            `${calculateDistance(profile.location.lat, profile.location.lng, booking.location.lat, booking.location.lng).toFixed(1)} km away` : 
                            'Distance unknown'}
                        </span>
                      </div>
                      <h3 className="font-bold text-lg">{booking.serviceName}</h3>
                      <p className="text-sm text-muted-foreground">
                        Location: {booking.location?.address}
                      </p>
                    </div>
                    <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="rounded-full text-destructive hover:bg-destructive/10"
                        onClick={() => handleRejectJob(booking)}
                      >
                        <X className="h-4 w-4 mr-2" />
                        Decline
                      </Button>
                      <Button 
                        className="bg-primary rounded-full px-6"
                        onClick={() => handleAcceptJob(booking)}
                      >
                        Accept Job
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}

            {/* Broadcasted Jobs */}
            {filteredAvailableJobs.length > 0 && (
              <div className="space-y-3 pt-4">
                <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Nearby Open Requests</h3>
                {filteredAvailableJobs.map((booking) => (
                  <Card key={booking.id} className="flex flex-col md:flex-row items-center p-4 gap-4 border-dashed">
                    <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                      <MapPin className="h-6 w-6" />
                    </div>
                    <div className="flex-1 text-center md:text-left">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline">{booking.category}</Badge>
                        <span className="text-xs text-muted-foreground">
                          {profile?.location && booking.location ? 
                            `${calculateDistance(profile.location.lat, profile.location.lng, booking.location.lat, booking.location.lng).toFixed(1)} km away` : 
                            'Distance unknown'}
                        </span>
                      </div>
                      <h3 className="font-bold">{booking.serviceName || `New ${booking.category} Request`}</h3>
                      <p className="text-sm text-muted-foreground">
                        Location: {booking.location?.address || 'Address not provided'}
                      </p>
                    </div>
                    <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="rounded-full text-destructive hover:bg-destructive/10"
                        onClick={() => handleRejectJob(booking)}
                      >
                        <X className="h-4 w-4 mr-2" />
                        Hide
                      </Button>
                      <Button 
                        className="bg-primary rounded-full px-6"
                        onClick={() => handleAcceptJob(booking)}
                      >
                        Accept Job
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}

            {filteredAvailableJobs.length === 0 && bookings.filter(b => b.status === 'pending' && b.providerId === profile?.uid).length === 0 && (
              <div className="text-center py-12 bg-muted/50 rounded-3xl">
                <p className="text-muted-foreground">No available jobs in your area matching your services.</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="active">
          <div className="space-y-4">
            {bookings.filter(b => ['accepted', 'arrived', 'in-progress', 'payment-pending'].includes(b.status)).length > 0 ? (
              bookings.filter(b => ['accepted', 'arrived', 'in-progress', 'payment-pending'].includes(b.status)).map((booking) => (
                <Card key={booking.id} className="p-4">
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="flex items-center gap-4">
                      <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center text-white shrink-0">
                        {booking.customerName?.charAt(0) || 'C'}
                      </div>
                      <div>
                        <h3 className="font-bold">{booking.serviceName}</h3>
                        <p className="text-sm text-muted-foreground">Customer: {booking.customerName}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 w-full md:w-auto">
                      <Button 
                        variant="ghost" 
                        size="icon"
                        onClick={() => navigate(`/bookings/${booking.id}`)}
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                      <Badge variant="secondary" className="capitalize">{booking.status.replace('-', ' ')}</Badge>
                      <Select 
                        onValueChange={(val) => handleUpdateBookingStatus(booking, val as BookingStatus)}
                        value={booking.status}
                      >
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Update Status" />
                        </SelectTrigger>
                        <SelectContent>
                          {(() => {
                            const statuses: { value: BookingStatus; label: string }[] = [
                              { value: 'accepted', label: 'Accepted' },
                              { value: 'arrived', label: 'Arrived' },
                              { value: 'in-progress', label: 'In Progress' },
                              { value: 'payment-pending', label: 'Payment Pending' },
                              { value: 'completed', label: 'Completed' },
                              { value: 'cancelled', label: 'Cancelled' },
                            ];

                            let available: BookingStatus[] = [];
                            switch (booking.status) {
                              case 'accepted':
                                available = ['accepted', 'arrived', 'cancelled'];
                                break;
                              case 'arrived':
                                // arrived to in-progress is NOT allowed in dashboard (needs OTP)
                                available = ['arrived', 'cancelled']; 
                                break;
                              case 'in-progress':
                                available = ['in-progress', 'payment-pending', 'completed'];
                                break;
                              case 'payment-pending':
                                available = ['payment-pending', 'completed'];
                                break;
                              default:
                                available = [booking.status];
                            }

                            return statuses
                              .filter(s => available.includes(s.value))
                              .map(s => (
                                <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                              ));
                          })()}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </Card>
              ))
            ) : (
              <div className="text-center py-12 bg-muted/50 rounded-3xl">
                <p className="text-muted-foreground">No active jobs currently.</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="history">
          <div className="space-y-6">
            {/* History Filters */}
            <Card className="p-4 border-dashed bg-muted/30 rounded-2xl">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Category</Label>
                  <Select value={historyCategoryFilter} onValueChange={setHistoryCategoryFilter}>
                    <SelectTrigger className="bg-background rounded-xl">
                      <SelectValue placeholder="All Categories" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Categories</SelectItem>
                      {historyCategories.map(cat => (
                        <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">From Date</Label>
                  <Input 
                    type="date" 
                    value={historyStartDate} 
                    onChange={(e) => setHistoryStartDate(e.target.value)}
                    className="bg-background rounded-xl"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">To Date</Label>
                  <div className="flex gap-2">
                    <Input 
                      type="date" 
                      value={historyEndDate} 
                      onChange={(e) => setHistoryEndDate(e.target.value)}
                      className="bg-background rounded-xl"
                    />
                    {(historyCategoryFilter !== 'all' || historyStartDate || historyEndDate) && (
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        onClick={() => {
                          setHistoryCategoryFilter('all');
                          setHistoryStartDate('');
                          setHistoryEndDate('');
                        }}
                        className="shrink-0 rounded-xl"
                        title="Clear Filters"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </Card>

            <div className="space-y-4">
              {filteredHistory.length > 0 ? (
                filteredHistory.map((booking) => (
                  <Card key={booking.id} className="p-4 bg-muted/20 border-none shadow-none rounded-2xl hover:bg-muted/30 transition-colors">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-full bg-green-500/10 flex items-center justify-center text-green-600 shrink-0">
                          <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="font-bold">{booking.serviceName}</h3>
                            <Badge variant="outline" className="text-[10px] uppercase">{booking.category}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">Customer: {booking.customerName}</p>
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {booking.timestamp?.toDate().toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 w-full md:w-auto">
                        <div className="text-right mr-4">
                          <p className="font-bold text-green-600">₹{booking.totalAmount.toFixed(2)}</p>
                          <Badge variant="outline" className="text-[10px] bg-green-500/5 text-green-600 border-green-200">PAID</Badge>
                        </div>
                        <Button 
                          variant="ghost" 
                          size="sm"
                          onClick={() => navigate(`/bookings/${booking.id}`)}
                          className="rounded-full"
                        >
                          Details
                          <ArrowRight className="h-4 w-4 ml-2" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              ) : (
                <div className="text-center py-12 bg-muted/50 rounded-3xl">
                  <p className="text-muted-foreground">
                    {bookings.filter(b => b.status === 'completed').length > 0 
                      ? "No jobs match your filters." 
                      : "No completed jobs yet."}
                  </p>
                  {(historyCategoryFilter !== 'all' || historyStartDate || historyEndDate) && (
                    <Button 
                      variant="link" 
                      onClick={() => {
                        setHistoryCategoryFilter('all');
                        setHistoryStartDate('');
                        setHistoryEndDate('');
                      }}
                      className="mt-2"
                    >
                      Clear all filters
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="settings">
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Profile Status</CardTitle>
                <CardDescription>Toggle your availability to receive new job requests.</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="font-medium">{profile?.active ? 'Currently Active' : 'Currently Inactive'}</p>
                  <p className="text-sm text-muted-foreground">
                    {profile?.active ? 'You are visible to customers and can accept jobs.' : 'You are hidden from customers and won\'t see new jobs.'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Label htmlFor="settings-profile-status" className="text-sm font-medium cursor-pointer">
                    {profile?.active ? 'Active' : 'Inactive'}
                  </Label>
                  <Switch 
                    id="settings-profile-status"
                    checked={profile?.active || false}
                    onCheckedChange={handleToggleProfile}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Business Location</CardTitle>
                <CardDescription>Set your primary location to calculate job distances.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpdateLocation} className="space-y-4">
                  <div className="space-y-2">
                    <Label>Business Address</Label>
                    <div className="flex gap-2">
                      <Input 
                        placeholder="123 Main St, City, State" 
                        value={tempAddress}
                        onChange={(e) => setTempAddress(e.target.value)}
                        required
                        className="flex-1"
                      />
                      <Button 
                        type="button" 
                        variant="outline" 
                        onClick={handleGetCurrentLocation}
                        disabled={isLocating}
                      >
                        <MapPin className="h-4 w-4 mr-2" />
                        {isLocating ? 'Locating...' : 'GPS'}
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Latitude</Label>
                      <Input 
                        type="number" 
                        step="any"
                        value={tempLat}
                        onChange={(e) => setTempLat(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Longitude</Label>
                      <Input 
                        type="number" 
                        step="any"
                        value={tempLng}
                        onChange={(e) => setTempLng(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <Button type="submit" disabled={isUpdatingLocation}>
                    {isUpdatingLocation ? 'Updating...' : 'Save Location'}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
