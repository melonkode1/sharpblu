import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, addDoc, serverTimestamp, doc, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { useNotifications } from '../components/NotificationProvider';
import { Service, Category, ServiceTemplate, Booking } from '../types/index';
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
  Filter,
  SlidersHorizontal,
  Hammer,
  Zap,
  X,
  ArrowRight
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';

import { useSearchParams, useNavigate } from 'react-router-dom';

import { SUB_CATEGORIES } from '../constants';
import { generateOTP } from '../lib/utils';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

export default function Explore() {
  const { profile } = useAuth();
  const { sendNotification } = useNotifications();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [subCategorySearch, setSubCategorySearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(searchParams.get('category') || 'all');
  const [selectedSubCategory, setSelectedSubCategory] = useState<string>(searchParams.get('subcategory') || 'all');
  const [showOnlyFeatured, setShowOnlyFeatured] = useState(searchParams.get('featured') === 'true');
  const [showOnlyActive, setShowOnlyActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [selectedTemplate, setSelectedTemplate] = useState<ServiceTemplate | null>(null);
  const [isBooking, setIsBooking] = useState(false);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [pastProviderIds, setPastProviderIds] = useState<string[]>([]);
  const [showRadiusWarning, setShowRadiusWarning] = useState(false);

  useEffect(() => {
    const cat = searchParams.get('category') || 'all';
    const sub = searchParams.get('subcategory') || 'all';
    const q = searchParams.get('q') || '';
    setSelectedCategory(cat);
    setSelectedSubCategory(sub);
    if (q) setSearchTerm(q);
  }, [searchParams]);

  const [bookingLocation, setBookingLocation] = useState({
    address: profile?.location?.address || '',
    lat: profile?.location?.lat || 40.7128,
    lng: profile?.location?.lng || -74.0060
  });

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

    // Fetch all service templates
    const unsubscribeTemplates = onSnapshot(
      collection(db, 'serviceTemplates'),
      (snapshot) => {
        setTemplates(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ServiceTemplate)));
        setLoading(false);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'serviceTemplates');
        setLoading(false);
      }
    );

    return () => {
      unsubscribeCategories();
      unsubscribeTemplates();
    };
  }, []);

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

  const handleBookService = async () => {
    if (!profile || !selectedTemplate) return;

    setIsBooking(true);
    try {
      const { getDocs, query, collection, where } = await import('firebase/firestore');
      
      // 1. Find all services matching this template
      const servicesQuery = query(
        collection(db, 'services'),
        where('name', '==', selectedTemplate.name),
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

      const bookingId = await runTransaction(db, async (transaction) => {
        const providerRef = doc(db, 'users', bestProvider.id);
        const providerDoc = await transaction.get(providerRef);
        if (!providerDoc.exists()) throw new Error("Provider not found");
        
        if (providerDoc.data().engaged) {
          throw new Error("Provider just became busy. Please try again.");
        }

        // 1. Mark provider as engaged
        transaction.update(providerRef, { engaged: true });

        // 2. Create booking
        const bookingRef = doc(collection(db, 'bookings'));
        const bookingData = {
          customerId: profile.uid,
          customerName: profile.name || profile.email,
          providerId: bestProvider.id,
          providerName: bestProvider.name || bestProvider.email,
          serviceId: serviceForProvider.id,
          serviceName: selectedTemplate.name,
          category: selectedTemplate.category,
          subCategory: selectedTemplate.subCategory || null,
          location: bookingLocation,
          status: 'pending',
          timestamp: serverTimestamp(),
          paymentStatus: 'unpaid',
          totalAmount: selectedTemplate.basePrice + (selectedTemplate.baseVisitingCharge || 0),
          otp: generateOTP(4),
          providerLocation: bestProvider.location
        };
        transaction.set(bookingRef, bookingData);
        return bookingRef.id;
      });

      // Notify the assigned provider
      await sendNotification(
        bestProvider.id,
        'New Job Assigned',
        `You have been assigned a new ${selectedTemplate.name} request.`,
        'booking_update',
        `/bookings/${bookingId}`
      );

      toast.success(`Professional found! ${bestProvider.name || 'A provider'} has been assigned to your request.`);
      setSelectedTemplate(null);
      setIsDialogOpen(false);
      navigate(`/bookings/${bookingId}`);
    } catch (error: any) {
      console.error("Booking error:", error);
      toast.error('No Professional found!');
    } finally {
      setIsBooking(false);
    }
  };

  const filteredTemplates = templates.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         t.description?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || t.category === selectedCategory;
    const matchesSubCategory = selectedSubCategory === 'all' || t.subCategory === selectedSubCategory || t.name.includes(selectedSubCategory);
    return matchesSearch && matchesCategory && matchesSubCategory;
  });

  const currentSubCategories = selectedCategory !== 'all' ? (SUB_CATEGORIES[selectedCategory] || []) : [];
  const filteredSubCategories = currentSubCategories.filter(sub => 
    sub.toLowerCase().includes(subCategorySearch.toLowerCase())
  );

  const handleCategoryChange = (val: string) => {
    setSelectedCategory(val);
    setSelectedSubCategory('all');
    setSearchParams(prev => {
      if (val === 'all') {
        prev.delete('category');
        prev.delete('subcategory');
      } else {
        prev.set('category', val);
        prev.delete('subcategory');
      }
      return prev;
    });
  };

  const handleSubCategoryChange = (val: string) => {
    setSelectedSubCategory(val);
    setSearchParams(prev => {
      if (val === 'all') prev.delete('subcategory');
      else prev.set('subcategory', val);
      return prev;
    });
  };

  const handleFeaturedToggle = () => {
    const next = !showOnlyFeatured;
    setShowOnlyFeatured(next);
    setSearchParams(prev => {
      if (!next) prev.delete('featured');
      else prev.set('featured', 'true');
      return prev;
    });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Explore Services</h1>
          <p className="text-muted-foreground">Find and book the best professionals for your needs.</p>
        </div>
      </div>

      {/* Search and Filter Bar */}
      <div className="flex flex-col md:flex-row gap-4 bg-card p-4 rounded-2xl border shadow-sm">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input 
            placeholder={selectedCategory === 'all' ? "Search for services, providers..." : `Search in ${selectedCategory}...`} 
            className="pl-10 h-11 rounded-xl"
            value={selectedCategory === 'all' ? searchTerm : subCategorySearch}
            onChange={(e) => {
              if (selectedCategory === 'all') setSearchTerm(e.target.value);
              else setSubCategorySearch(e.target.value);
            }}
          />
        </div>
        <div className="flex gap-2">
          <Select value={selectedCategory} onValueChange={handleCategoryChange}>
            <SelectTrigger className="w-[180px] h-11 rounded-xl">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map(cat => (
                <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedCategory !== 'all' && selectedSubCategory !== 'all' && (
            <Button 
              variant="outline" 
              className="h-11 rounded-xl px-3 sm:px-4"
              onClick={() => handleSubCategoryChange('all')}
              title="Clear Sub-category"
            >
              <X className="h-4 w-4 sm:mr-2" />
              <span className="hidden sm:inline">Clear Sub-category</span>
            </Button>
          )}

          <Button 
            variant={showOnlyFeatured ? 'default' : 'outline'} 
            size="icon" 
            className="h-11 w-11 rounded-xl shrink-0"
            onClick={handleFeaturedToggle}
            title="Show Featured Only"
          >
            <Star className={`h-5 w-5 ${showOnlyFeatured ? 'fill-white' : ''}`} />
          </Button>

          <Button 
            variant={showOnlyActive ? 'default' : 'outline'} 
            size="sm" 
            className="h-11 rounded-xl px-3 sm:px-4 flex items-center gap-2 shrink-0"
            onClick={() => setShowOnlyActive(!showOnlyActive)}
            title="Active Only"
          >
            <Zap className={`h-4 w-4 ${showOnlyActive ? 'fill-white' : ''}`} />
            <span className="text-xs font-medium hidden sm:inline">Active Only</span>
          </Button>
        </div>
      </div>

      {/* Sub-categories Grid (only if category selected and no sub-category selected) */}
      {selectedCategory !== 'all' && selectedSubCategory === 'all' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Sub-categories in {selectedCategory}</h2>
            <Badge variant="secondary">{filteredSubCategories.length} items</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {filteredSubCategories.map((sub, idx) => (
              <motion.div
                key={`sub-${sub}-${idx}`}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => handleSubCategoryChange(sub)}
                className="flex flex-col items-center gap-3 p-4 rounded-xl bg-card border hover:border-primary transition-colors cursor-pointer text-center"
              >
                <div className="h-10 w-10 rounded-full bg-primary/5 flex items-center justify-center text-primary">
                  <Zap className="h-5 w-5" />
                </div>
                <span className="text-sm font-medium">{sub}</span>
              </motion.div>
            ))}
            {filteredSubCategories.length === 0 && (
              <div className="col-span-full py-10 text-center text-muted-foreground">
                No sub-categories found matching "{subCategorySearch}"
              </div>
            )}
          </div>
        </div>
      )}

      {/* Results Grid */}
      {(selectedCategory === 'all' || selectedSubCategory !== 'all') && (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {loading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <div key={`skeleton-${i}`} className="h-[200px] rounded-2xl bg-muted animate-pulse" />
            ))
          ) : filteredTemplates.length > 0 ? (
            filteredTemplates.map((template) => (
              <motion.div
                key={template.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <Card 
                  className="overflow-hidden group hover:shadow-xl transition-all duration-300 border-primary/10 bg-card/50 flex flex-col h-full cursor-pointer"
                  onClick={() => navigate(`/services/${template.id}`)}
                >
                  <CardHeader className="p-3 space-y-1.5 flex-1">
                    <div className="flex items-center justify-between mb-1">
                      <Badge variant="secondary" className="text-[9px] uppercase font-bold tracking-wider bg-primary/10 text-primary border-none">
                        {template.subCategory || template.category}
                      </Badge>
                      <div className="flex items-center gap-1 text-[10px] font-medium">
                        <Star className="h-2.5 w-2.5 fill-primary text-primary" />
                        4.9
                      </div>
                    </div>
                    <CardTitle className="text-sm font-bold group-hover:text-primary transition-colors line-clamp-1">{template.name}</CardTitle>
                    <p className="text-[10px] text-muted-foreground line-clamp-2 leading-relaxed">{template.description}</p>
                  </CardHeader>
                  <CardContent className="p-3 pt-0">
                    <div className="flex items-center justify-between p-2 rounded-lg bg-primary/5 border border-primary/10">
                      <div className="flex flex-col">
                        <span className="text-[8px] text-muted-foreground uppercase font-bold">Starts at</span>
                        <span className="text-sm font-bold text-primary">₹{template.basePrice}</span>
                      </div>
                    </div>
                  </CardContent>
                  <CardFooter className="border-t border-primary/5 p-2 flex items-center justify-between bg-primary/5">
                    <div className="flex items-center gap-1.5">
                      <div className="h-5 w-5 rounded-full bg-green-100 flex items-center justify-center text-green-600">
                        <Zap className="h-3 w-3" />
                      </div>
                      <span className="text-[9px] font-medium">Available</span>
                    </div>
                    <div className="h-6 w-6 rounded-full bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-white transition-colors">
                      <ArrowRight className="h-3 w-3" />
                    </div>
                  </CardFooter>
                </Card>
              </motion.div>
            ))
          ) : (
            <div className="col-span-full text-center py-20 bg-muted/30 rounded-3xl border-2 border-dashed">
              <Search className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium">No services found</h3>
              <p className="text-muted-foreground">Try adjusting your search or filters to find what you're looking for.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
