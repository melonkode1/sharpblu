import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy, limit, addDoc, updateDoc, doc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { useNotifications } from '../components/NotificationProvider';
import { Service, Booking, Category, ServiceTemplate } from '../types/index';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Badge } from '../components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { motion } from 'motion/react';
import { 
  Search, 
  MapPin, 
  Star, 
  Clock, 
  ArrowRight,
  Hammer,
  Zap,
  Droplets,
  Brush,
  GraduationCap,
  Check,
  Filter,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';

const CATEGORY_ICONS: Record<string, any> = {
  'Plumbing': Droplets,
  'Electrical': Zap,
  'Cleaning': Brush,
  'Tutoring': GraduationCap,
  'General': Hammer
};

import { SUB_CATEGORIES } from '../constants';
import { generateOTP } from '../lib/utils';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

export default function CustomerDashboard() {
  const { profile } = useAuth();
  const { sendNotification } = useNotifications();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingFilter, setBookingFilter] = useState('all');
  const [categories, setCategories] = useState<Category[]>([]);
  const [popularTemplates, setPopularTemplates] = useState<ServiceTemplate[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState<ServiceTemplate | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [bookingLocation, setBookingLocation] = useState({
    address: profile?.location?.address || '',
    lat: profile?.location?.lat || 40.7128,
    lng: profile?.location?.lng || -74.0060
  });
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubCategory, setSelectedSubCategory] = useState<string | null>(null);
  const [tutoringOptions, setTutoringOptions] = useState({
    hours: '1',
    days: '1',
    mode: 'offline',
    type: 'personal'
  });
  const [isUpdatingLocation, setIsUpdatingLocation] = useState(false);
  const [tempAddress, setTempAddress] = useState(profile?.location?.address || '');
  const [tempLat, setTempLat] = useState(profile?.location?.lat?.toString() || '40.7128');
  const [tempLng, setTempLng] = useState(profile?.location?.lng?.toString() || '-74.0060');
  const [isLocating, setIsLocating] = useState(false);
  const [pastProviderIds, setPastProviderIds] = useState<string[]>([]);
  const [showRadiusWarning, setShowRadiusWarning] = useState(false);
  const [suggestions, setSuggestions] = useState<{ type: 'category' | 'subcategory', name: string, parentCategory?: string }[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSuggestions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchTerm.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    const filteredCats = categories
      .filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()))
      .map(c => ({ type: 'category' as const, name: c.name }));

    const filteredSubs: { type: 'subcategory', name: string, parentCategory: string }[] = [];
    Object.entries(SUB_CATEGORIES).forEach(([cat, subs]) => {
      subs.forEach(sub => {
        if (sub.toLowerCase().includes(searchTerm.toLowerCase())) {
          filteredSubs.push({ type: 'subcategory' as const, name: sub, parentCategory: cat });
        }
      });
    });

    setSuggestions([...filteredCats, ...filteredSubs].slice(0, 8));
  }, [searchTerm, categories]);

  const handleSuggestionClick = (suggestion: typeof suggestions[0]) => {
    if (suggestion.type === 'category') {
      navigate(`/explore?category=${encodeURIComponent(suggestion.name)}`);
    } else {
      navigate(`/explore?category=${encodeURIComponent(suggestion.parentCategory!)}&subcategory=${encodeURIComponent(suggestion.name)}`);
    }
    setSearchTerm('');
    setShowSuggestions(false);
  };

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
    // Fetch categories
    const unsubscribeCategories = onSnapshot(collection(db, 'categories'), (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Category)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'categories');
    });

    // Fetch featured service templates
    const unsubscribeTemplates = onSnapshot(
      query(collection(db, 'serviceTemplates')),
      async (snapshot) => {
        const allTemplates = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ServiceTemplate));
        
        if (profile?.location) {
          try {
            // 1. Fetch featured services (sponsored)
            const featuredQuery = query(
              collection(db, 'services'),
              where('featured', '==', true),
              where('active', '==', true)
            );
            const featuredSnap = await getDocs(featuredQuery);
            const featuredTemplateNames = new Set(featuredSnap.docs.map(d => d.data().name));

            // 2. Fetch bookings from last 24 hours
            const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
            const bookingsQuery = query(
              collection(db, 'bookings'),
              where('timestamp', '>=', oneDayAgo)
            );
            const bookingsSnap = await getDocs(bookingsQuery);
            
            const counts: Record<string, number> = {};
            bookingsSnap.docs.forEach(doc => {
              const data = doc.data() as Booking;
              if (data.location && profile.location) {
                const dist = calculateDistance(
                  profile.location.lat,
                  profile.location.lng,
                  data.location.lat,
                  data.location.lng
                );
                if (dist <= 5) { // 5km radius
                  const name = data.serviceName || 'General';
                  counts[name] = (counts[name] || 0) + 1;
                }
              }
            });

            // 3. Sort templates
            const sorted = [...allTemplates].sort((a, b) => {
              const aSponsored = featuredTemplateNames.has(a.name);
              const bSponsored = featuredTemplateNames.has(b.name);

              if (aSponsored && !bSponsored) return -1;
              if (!aSponsored && bSponsored) return 1;

              const aCount = counts[a.name] || 0;
              const bCount = counts[b.name] || 0;
              return bCount - aCount;
            });

            setTemplates(sorted);
          } catch (error) {
            console.error("Error calculating popular services:", error);
            setTemplates(allTemplates);
          }
        } else {
          setTemplates(allTemplates);
        }
        setLoading(false);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'serviceTemplates');
        setLoading(false);
      }
    );

    // Fetch recent bookings
    if (profile?.uid) {
      const unsubscribeBookings = onSnapshot(
        query(
          collection(db, 'bookings'), 
          where('customerId', '==', profile.uid),
          orderBy('timestamp', 'desc'),
          limit(5)
        ),
        (snapshot) => {
          setBookings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking)));
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, 'bookings');
        }
      );
      return () => {
        unsubscribeCategories();
        unsubscribeTemplates();
        unsubscribeBookings();
      };
    }

    return () => {
      unsubscribeCategories();
      unsubscribeTemplates();
    };
  }, [profile?.uid]);

  useEffect(() => {
    if (!profile?.uid) return;

    // Fetch past providers for repeat service check
    const q = query(
      collection(db, 'bookings'),
      where('customerId', '==', profile.uid),
      where('status', '==', 'completed')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const ids = snapshot.docs
        .map(doc => doc.data().providerId)
        .filter(id => id != null);
      setPastProviderIds(Array.from(new Set(ids)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'bookings');
    });

    return () => unsubscribe();
  }, [profile?.uid]);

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

  // 30-minute timeout check for pending jobs
  useEffect(() => {
    const checkTimeouts = async () => {
      const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
      
      const pendingBookings = bookings.filter(job => {
        const jobTime = job.timestamp?.toDate();
        return job.status === 'pending' && jobTime && jobTime < thirtyMinsAgo;
      });

      for (const job of pendingBookings) {
        try {
          await updateDoc(doc(db, 'bookings', job.id), {
            status: 'cancelled',
            cancellationReason: 'No providers accepted the request within 30 minutes.'
          });
          
          toast.info(`Request for ${job.serviceName} timed out and was cancelled.`);
        } catch (error: any) {
          handleFirestoreError(error, OperationType.UPDATE, `bookings/${job.id}`);
        }
      }
    };

    const interval = setInterval(checkTimeouts, 60000); // Check every minute
    checkTimeouts(); // Initial check

    return () => clearInterval(interval);
  }, [bookings]);

  const handleUpdateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.uid) return;

    setIsUpdatingLocation(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        location: {
          address: tempAddress,
          lat: parseFloat(tempLat),
          lng: parseFloat(tempLng)
        }
      });
      toast.success('Default location updated!');
    } catch (error) {
      toast.error('Failed to update location');
    } finally {
      setIsUpdatingLocation(false);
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

  const handleBookService = async () => {
    if (!profile || (!selectedTemplate && !selectedCategory)) return;

    setIsBooking(true);
    try {
      const { getDocs, query, collection, where } = await import('firebase/firestore');
      
      const category = selectedTemplate?.category || selectedCategory || 'General';
      const serviceName = selectedTemplate?.name || (selectedSubCategory ? `${selectedSubCategory} (${category})` : `Request for ${category}`);
      
      // 1. Find all services matching this name/category
      let servicesQuery;
      if (selectedTemplate) {
        servicesQuery = query(
          collection(db, 'services'),
          where('name', '==', selectedTemplate.name),
          where('active', '==', true)
        );
      } else {
        servicesQuery = query(
          collection(db, 'services'),
          where('category', '==', category),
          where('active', '==', true)
        );
      }
      
      const servicesSnap = await getDocs(servicesQuery);
      let providerIds = Array.from(new Set(servicesSnap.docs.map(d => (d.data() as Service).providerId)));

      if (providerIds.length === 0) {
        toast.error('No providers offer this service currently.');
        setIsBooking(false);
        return;
      }

      // 2. Fetch provider profiles and their active bookings
      const providersQuery = query(
        collection(db, 'users'),
        where('role', '==', 'provider'),
        where('active', '==', true)
      );
      const providersSnap = await getDocs(providersQuery);
      
      const activeBookingsQuery = query(
        collection(db, 'bookings'),
        where('status', 'in', ['accepted', 'arrived', 'in-progress'])
      );
      const activeBookingsSnap = await getDocs(activeBookingsQuery);
      const engagedProviderIds = new Set(activeBookingsSnap.docs.map(d => (d.data() as Booking).providerId));

      // 3. Filter and find best provider
      const availableProviders = providersSnap.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as any))
        .filter(p => 
          providerIds.includes(p.id) && 
          !engagedProviderIds.has(p.id) &&
          p.location
        )
        .map(p => ({
          ...p,
          distance: calculateDistance(
            bookingLocation.lat,
            bookingLocation.lng,
            p.location.lat,
            p.location.lng
          )
        }))
        .filter(p => p.distance <= 3) // 3km radius
        .sort((a, b) => a.distance - b.distance);

      if (availableProviders.length === 0) {
        toast.error('No providers available nearby at the moment.');
        setIsBooking(false);
        return;
      }

      const bestProvider = availableProviders[0];
      const serviceForProvider = servicesSnap.docs.find(d => (d.data() as Service).providerId === bestProvider.id)?.data() as Service;

      const bookingData: any = {
        customerId: profile.uid,
        customerName: profile.name || profile.email,
        providerId: bestProvider.id,
        providerName: bestProvider.name || bestProvider.email,
        serviceId: serviceForProvider.id,
        serviceName: serviceName,
        category: category,
        subCategory: selectedSubCategory,
        location: bookingLocation,
        status: 'pending',
        timestamp: serverTimestamp(),
        paymentStatus: 'unpaid',
        totalAmount: selectedTemplate ? (selectedTemplate.basePrice + (selectedTemplate.baseVisitingCharge || 0)) : 500,
        otp: generateOTP(4),
      };

      if (category === 'Tutoring') {
        bookingData.tutoringOptions = tutoringOptions;
      }

      const bookingRef = await addDoc(collection(db, 'bookings'), bookingData);

      // Notify the assigned provider
      await sendNotification(
        bestProvider.id,
        'New Job Assigned',
        `You have been assigned a new ${serviceName} request.`,
        'booking_update',
        `/bookings/${bookingRef.id}`
      );

      toast.success(`Professional found! ${bestProvider.name || 'A provider'} has been assigned to your request.`);
      setSelectedTemplate(null);
      setSelectedCategory(null);
      setIsDialogOpen(false);
    } catch (error: any) {
      console.error("Booking error:", error);
      toast.error('No Professional found!');
    } finally {
      setIsBooking(false);
    }
  };

  const filteredTemplates = templates.filter(t => 
    t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8">
      {/* Location Warning */}
      {!profile?.location && (
        <Card className="border-yellow-500/50 bg-yellow-500/5 p-6 rounded-2xl">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-center md:text-left">
              <div className="h-12 w-12 rounded-full bg-yellow-500/10 flex items-center justify-center text-yellow-600">
                <MapPin className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-bold text-lg">Location Required</h3>
                <p className="text-sm text-muted-foreground">Please set your service location to find providers near you and book services accurately.</p>
              </div>
            </div>
            <Button 
              onClick={() => navigate('/profile')}
              className="rounded-full bg-yellow-600 hover:bg-yellow-700 text-white"
            >
              Set Location
            </Button>
          </div>
        </Card>
      )}

      {/* Hero Section */}
      <section className="relative rounded-3xl bg-secondary text-white p-8 md:p-12">
        {/* Abstract background elements - moved inside a clipped container */}
        <div className="absolute inset-0 overflow-hidden rounded-3xl pointer-events-none">
          <div className="absolute top-0 right-0 w-1/2 h-full bg-gradient-to-l from-primary/20 to-transparent" />
          <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
          <div className="absolute -top-24 -left-24 w-72 h-72 bg-primary/5 rounded-full blur-3xl" />
        </div>

        <div className="relative z-10 max-w-2xl">
          <motion.h1 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="text-4xl md:text-6xl font-bold tracking-tighter mb-4"
          >
            Find the perfect <span className="text-primary italic">service</span> for your home.
          </motion.h1>
          <p className="text-muted-foreground text-lg mb-8">
            Professional help is just a few clicks away. Book verified experts for any task.
          </p>
          <form 
            className="relative max-w-md" 
            ref={searchRef}
            onSubmit={(e) => {
              e.preventDefault();
              if (suggestions.length > 0) {
                handleSuggestionClick(suggestions[0]);
              } else if (searchTerm.trim()) {
                navigate(`/explore?q=${encodeURIComponent(searchTerm)}`);
              }
            }}
          >
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input 
              placeholder="What do you need help with?" 
              className="pl-10 h-12 bg-white/10 border-white/20 text-white placeholder:text-white/50 rounded-full"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setShowSuggestions(true);
              }}
              onFocus={() => setShowSuggestions(true)}
            />
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-card border rounded-2xl shadow-xl z-50 overflow-hidden">
                {suggestions.map((s, i) => (
                  <button
                    key={`${s.type}-${s.name}-${i}`}
                    className="w-full px-4 py-3 text-left hover:bg-muted flex items-center justify-between group transition-colors"
                    onClick={() => handleSuggestionClick(s)}
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">{s.name}</span>
                      {s.type === 'subcategory' && (
                        <span className="text-[10px] text-muted-foreground">in {s.parentCategory}</span>
                      )}
                    </div>
                    <Badge variant="secondary" className="text-[10px] uppercase">
                      {s.type}
                    </Badge>
                  </button>
                ))}
              </div>
            )}
            {showSuggestions && searchTerm.trim().length >= 2 && suggestions.length === 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-card border rounded-2xl shadow-xl z-50 p-4 text-center text-sm text-muted-foreground">
                No categories or subcategories found.
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Categories */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold tracking-tight">Categories</h2>
          <Button variant="ghost" className="text-primary" onClick={() => navigate('/explore')}>View All</Button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {categories.length > 0 ? categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.name] || Hammer;
            return (
              <motion.div
                key={`cat-${cat.id}`}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  navigate(`/explore?category=${encodeURIComponent(cat.name)}`);
                }}
                className="flex flex-col items-center gap-3 p-6 rounded-2xl bg-card border hover:border-primary transition-colors cursor-pointer"
              >
                <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  <Icon className="h-6 w-6" />
                </div>
                <span className="font-medium">{cat.name}</span>
              </motion.div>
            );
          }) : (
            // Placeholder categories if none seeded
            ['Plumbing', 'Electrical', 'Cleaning', 'Tutoring', 'General'].map((name) => {
              const Icon = CATEGORY_ICONS[name] || Hammer;
              return (
                <div key={`fallback-cat-${name}`} className="flex flex-col items-center gap-3 p-6 rounded-2xl bg-card border opacity-50">
                  <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="font-medium">{name}</span>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Popular Services */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold tracking-tight">Popular Services</h2>
          <Button variant="ghost" className="text-primary" onClick={() => navigate('/explore')}>See More</Button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {filteredTemplates.map((template) => (
            <Card 
              key={template.id} 
              className="overflow-hidden group cursor-pointer hover:shadow-lg transition-all border-primary/10 bg-card/50 flex flex-col"
              onClick={() => navigate(`/services/${template.id}`)}
            >
              <CardHeader className="p-3 space-y-1.5 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-bold uppercase tracking-widest text-primary">{template.category}</span>
                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4 bg-primary/10 text-primary border-none">
                    ₹{template.basePrice}
                  </Badge>
                </div>
                <CardTitle className="text-sm font-bold line-clamp-1 group-hover:text-primary transition-colors">{template.name}</CardTitle>
                <p className="text-[10px] text-muted-foreground line-clamp-2 leading-relaxed">
                  {template.description || `Professional ${template.name} services.`}
                </p>
              </CardHeader>
              <CardFooter className="border-t border-primary/5 bg-primary/5 p-2 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <Star className="h-3 w-3 fill-primary text-primary" />
                  <span className="text-[10px] font-bold">4.8</span>
                </div>
                <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                  <ArrowRight className="h-3 w-3" />
                </div>
              </CardFooter>
            </Card>
          ))}
          {filteredTemplates.length === 0 && !loading && (
            <div className="col-span-full text-center py-12 bg-muted/50 rounded-3xl">
              <p className="text-muted-foreground">No services found matching your search.</p>
            </div>
          )}
        </div>
      </section>

      {/* Booking Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={(open) => {
        setIsDialogOpen(open);
        if (!open) {
          setSelectedSubCategory(null);
          setShowRadiusWarning(false);
        }
      }}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Request Service</DialogTitle>
            <DialogDescription>
              {selectedTemplate ? (
                <>You are booking <strong>{selectedTemplate.name}</strong>.</>
              ) : (
                <>You are requesting a <strong>{selectedCategory}</strong> professional.</>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-6 max-h-[60vh] overflow-y-auto pr-2">
            {!selectedTemplate && selectedCategory && (
              <div className="space-y-3">
                <label className="text-sm font-semibold">Select Specific Area</label>
                <div className="grid grid-cols-2 gap-2">
                  {SUB_CATEGORIES[selectedCategory]?.map((sub, idx) => (
                    <Button
                      key={`sub-${sub}-${idx}`}
                      variant={selectedSubCategory === sub ? 'default' : 'outline'}
                      className="justify-start h-auto py-2 px-3 text-xs text-left"
                      onClick={() => setSelectedSubCategory(sub)}
                    >
                      {sub}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {selectedCategory === 'Tutoring' && !selectedTemplate && (
              <div className="space-y-4 pt-4 border-t">
                <label className="text-sm font-semibold">Tutoring Options</label>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs text-muted-foreground">Hours per Session</label>
                    <Select value={tutoringOptions.hours} onValueChange={(v) => setTutoringOptions(prev => ({ ...prev, hours: v }))}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 Hour</SelectItem>
                        <SelectItem value="2">2 Hours</SelectItem>
                        <SelectItem value="3">3 Hours</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs text-muted-foreground">Days per Week</label>
                    <Select value={tutoringOptions.days} onValueChange={(v) => setTutoringOptions(prev => ({ ...prev, days: v }))}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">1 Day</SelectItem>
                        <SelectItem value="2">2 Days</SelectItem>
                        <SelectItem value="3">3 Days</SelectItem>
                        <SelectItem value="5">5 Days</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs text-muted-foreground">Mode</label>
                    <Select value={tutoringOptions.mode} onValueChange={(v) => setTutoringOptions(prev => ({ ...prev, mode: v }))}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="online">Online</SelectItem>
                        <SelectItem value="offline">Offline</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs text-muted-foreground">Type</label>
                    <Select value={tutoringOptions.type} onValueChange={(v) => setTutoringOptions(prev => ({ ...prev, type: v }))}>
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="personal">Personal</SelectItem>
                        <SelectItem value="group">Group</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-2 pt-4 border-t">
              <label className="text-sm font-semibold">Service Location</label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Enter your address" 
                  className="pl-10"
                  value={bookingLocation.address}
                  onChange={(e) => setBookingLocation(prev => ({ ...prev, address: e.target.value }))}
                />
              </div>
            </div>
            
            <div className="flex justify-between items-center p-4 bg-primary/5 rounded-xl border border-primary/10">
              <span className="font-medium">Estimated Price</span>
              <span className="font-bold text-primary text-lg">
                ₹{selectedTemplate?.basePrice || 500}{!selectedTemplate && '/hr'}
              </span>
            </div>
          </div>
          <DialogFooter className="pt-4 border-t">
            <Button variant="outline" onClick={() => setIsDialogOpen(false)} className="rounded-full">Cancel</Button>
            <Button 
              onClick={() => handleBookService()} 
              disabled={isBooking || !bookingLocation.address || (!selectedTemplate && !selectedSubCategory)}
              className="rounded-full px-8"
            >
              {isBooking ? 'Matching...' : 'Book Now'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recent Bookings */}
      {bookings.length > 0 && (
        <section>
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
            <h2 className="text-2xl font-bold tracking-tight">Recent Bookings</h2>
            <div className="flex items-center gap-2 w-full md:w-auto">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Select value={bookingFilter} onValueChange={setBookingFilter}>
                <SelectTrigger className="w-full md:w-[150px] rounded-full h-9">
                  <SelectValue placeholder="Filter status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {bookings
              .filter(b => bookingFilter === 'all' || b.status === bookingFilter)
              .map((booking) => (
              <Card key={booking.id} className="flex flex-col p-2 gap-2 hover:shadow-md transition-shadow bg-card/50 relative overflow-hidden">
                <div className="flex items-center gap-2">
                  <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    booking.status === 'completed' ? 'bg-green-100 text-green-600' : 
                    booking.status === 'cancelled' ? 'bg-red-100 text-red-600' :
                    'bg-primary/10 text-primary'
                  }`}>
                    {booking.status === 'completed' ? <Check className="h-4 w-4" /> : 
                     booking.status === 'cancelled' ? <X className="h-4 w-4" /> :
                     <Clock className="h-4 w-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-bold text-[11px] truncate leading-tight">{booking.serviceName || 'Service'}</h3>
                    <p className="text-[9px] text-muted-foreground truncate">
                      {booking.timestamp?.toDate().toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center justify-between mt-auto pt-1 border-t border-border/50">
                  <Badge variant={
                    booking.status === 'completed' ? 'default' : 
                    booking.status === 'pending' ? 'outline' : 
                    booking.status === 'cancelled' ? 'destructive' :
                    'secondary'
                  } className="text-[8px] px-1 py-0 h-3.5 leading-none font-bold uppercase">
                    {booking.status}
                  </Badge>
                  <Button 
                    variant="ghost" 
                    size="icon"
                    className="h-6 w-6 rounded-full hover:bg-primary/10"
                    onClick={() => navigate(`/bookings/${booking.id}`)}
                  >
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
