import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, updateDoc, doc, addDoc, serverTimestamp, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { Service, ServiceTemplate } from '../types';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Badge } from '../components/ui/badge';
import { 
  Plus, 
  Settings,
  Trash2,
  Filter,
  Search,
  ArrowLeft,
  Power,
  PowerOff,
  Briefcase,
  X
} from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { SUB_CATEGORIES } from '../constants';
import { motion, AnimatePresence } from 'motion/react';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

export default function MyServices() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [services, setServices] = useState<Service[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [templates, setTemplates] = useState<ServiceTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [isAddingService, setIsAddingService] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  
  // New service form state
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState('');
  const [newServiceSubCategory, setNewServiceSubCategory] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('');
  const [newServiceRadius, setNewServiceRadius] = useState('10');
  const [newServiceVisitingCharge, setNewServiceVisitingCharge] = useState('150');
  const [newServiceDesc, setNewServiceDesc] = useState('');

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

    // Fetch categories
    const unsubscribeCategories = onSnapshot(collection(db, 'categories'), (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'categories');
    });

    // Fetch templates
    const unsubscribeTemplates = onSnapshot(collection(db, 'serviceTemplates'), (snapshot) => {
      setTemplates(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ServiceTemplate)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'serviceTemplates');
    });

    return () => {
      unsubscribeServices();
      unsubscribeCategories();
      unsubscribeTemplates();
    };
  }, [profile?.uid]);

  const handleServiceNameChange = (name: string) => {
    setNewServiceName(name);
    const template = templates.find(t => t.name === name);
    if (template) {
      setNewServicePrice(template.basePrice.toString());
      setNewServiceVisitingCharge(template.baseVisitingCharge?.toString() || '150');
      setNewServiceDesc(template.description || '');
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.uid) return;

    try {
      if (editingService) {
        await updateDoc(doc(db, 'services', editingService.id), {
          name: newServiceName,
          category: newServiceCategory,
          subCategory: newServiceSubCategory,
          price: parseFloat(newServicePrice),
          radius: parseFloat(newServiceRadius),
          visitingCharge: parseFloat(newServiceVisitingCharge),
          description: newServiceDesc,
        });
        toast.success('Service updated successfully!');
      } else {
        await addDoc(collection(db, 'services'), {
          providerId: profile.uid,
          providerName: profile.name || profile.email,
          name: newServiceName,
          category: newServiceCategory,
          subCategory: newServiceSubCategory,
          price: parseFloat(newServicePrice),
          radius: parseFloat(newServiceRadius),
          visitingCharge: parseFloat(newServiceVisitingCharge),
          description: newServiceDesc,
          active: profile.active ?? true,
          createdAt: serverTimestamp()
        });
        toast.success('Service added successfully!');
      }
      setIsAddingService(false);
      setEditingService(null);
      resetForm();
    } catch (error: any) {
      toast.error('Failed to save service');
    }
  };

  const resetForm = () => {
    setSelectedTemplateId('');
    setNewServiceName('');
    setNewServiceCategory('');
    setNewServiceSubCategory('');
    setNewServicePrice('');
    setNewServiceRadius('10');
    setNewServiceVisitingCharge('150');
    setNewServiceDesc('');
  };

  const handleDeleteService = async (serviceId: string) => {
    if (!confirm('Are you sure you want to delete this service?')) return;
    try {
      await updateDoc(doc(db, 'services', serviceId), {
        active: false,
        deleted: true // Soft delete
      });
      toast.success('Service deleted successfully!');
    } catch (error) {
      toast.error('Failed to delete service');
    }
  };

  const openEditService = (service: Service) => {
    setEditingService(service);
    setNewServiceName(service.name);
    setNewServiceCategory(service.category);
    setNewServiceSubCategory(service.subCategory || '');
    setNewServicePrice(service.price.toString());
    setNewServiceRadius(service.radius.toString());
    setNewServiceVisitingCharge(service.visitingCharge?.toString() || '150');
    setNewServiceDesc(service.description || '');
    setIsAddingService(true);
  };

  const filteredServices = services.filter(s => {
    if (s.deleted) return false;
    const matchesCategory = categoryFilter === 'all' || s.category === categoryFilter;
    const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         s.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const uniqueCategories = Array.from(new Set(services.filter(s => !s.deleted).map(s => s.category)));

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="mb-2 -ml-2">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
          <h1 className="text-3xl font-bold tracking-tight">My Services</h1>
          <p className="text-muted-foreground">Manage the services you offer to customers.</p>
        </div>

        <Dialog open={isAddingService} onOpenChange={(open) => {
          setIsAddingService(open);
          if (!open) {
            setEditingService(null);
            resetForm();
          }
        }}>
          <DialogTrigger render={<Button className="rounded-full px-6">
            <Plus className="h-4 w-4 mr-2" />
            Add New Service
          </Button>} />
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>{editingService ? 'Edit Service' : 'Add a New Service'}</DialogTitle>
              <DialogDescription>Fill in the details of the service you want to offer.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleAddService} className="space-y-4 py-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="service-category">Category</Label>
                  <Select value={newServiceCategory} onValueChange={(val) => {
                    setNewServiceCategory(val);
                    setNewServiceSubCategory('');
                    setNewServiceName('');
                  }} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map(cat => (
                        <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                      ))}
                      {categories.length === 0 && (
                        <>
                          <SelectItem value="Plumbing">Plumbing</SelectItem>
                          <SelectItem value="Electrical">Electrical</SelectItem>
                          <SelectItem value="Cleaning">Cleaning</SelectItem>
                          <SelectItem value="Tutoring">Tutoring</SelectItem>
                          <SelectItem value="General">General</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                {newServiceCategory && (
                  <div className="space-y-2">
                    <Label htmlFor="service-subcategory">Sub-category</Label>
                    {SUB_CATEGORIES[newServiceCategory] ? (
                      <Select value={newServiceSubCategory} onValueChange={(val) => {
                        setNewServiceSubCategory(val);
                        setNewServiceName('');
                      }} required>
                        <SelectTrigger>
                          <SelectValue placeholder="Select sub-category" />
                        </SelectTrigger>
                        <SelectContent>
                          {SUB_CATEGORIES[newServiceCategory].map(sub => (
                            <SelectItem key={`sub-${sub}`} value={sub}>{sub}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input 
                        id="service-subcategory" 
                        placeholder="e.g. Specialized Repair" 
                        value={newServiceSubCategory}
                        onChange={(e) => {
                          setNewServiceSubCategory(e.target.value);
                          setNewServiceName('');
                        }}
                        required 
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="service-name">Service Name</Label>
                <Select value={newServiceName} onValueChange={handleServiceNameChange} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a service name" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates
                      .filter(t => t.category === newServiceCategory && (!newServiceSubCategory || t.subCategory === newServiceSubCategory))
                      .map(t => (
                        <SelectItem key={t.id} value={t.name}>{t.name}</SelectItem>
                      ))
                    }
                    {templates.filter(t => t.category === newServiceCategory && (!newServiceSubCategory || t.subCategory === newServiceSubCategory)).length === 0 && (
                      <SelectItem value="custom" disabled>No templates found for this selection</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {newServiceDesc && (
                <div className="p-3 bg-muted/50 rounded-lg border border-dashed text-xs text-muted-foreground">
                  <p className="font-medium mb-1 text-foreground">Service Description:</p>
                  {newServiceDesc}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="service-price">Price per Hour (₹)</Label>
                  <Input 
                    id="service-price" 
                    type="number" 
                    placeholder="500" 
                    value={newServicePrice}
                    onChange={(e) => setNewServicePrice(e.target.value)}
                    required 
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="service-visiting">Visiting Charge (₹)</Label>
                  <Input 
                    id="service-visiting" 
                    type="number" 
                    placeholder="150" 
                    value={newServiceVisitingCharge}
                    onChange={(e) => setNewServiceVisitingCharge(e.target.value)}
                    required 
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="service-radius">Service Radius (km)</Label>
                  <Input 
                    id="service-radius" 
                    type="number" 
                    placeholder="10" 
                    value={newServiceRadius}
                    onChange={(e) => setNewServiceRadius(e.target.value)}
                    required 
                  />
                </div>
              </div>
              <DialogFooter className="pt-4">
                <Button type="button" variant="outline" onClick={() => setIsAddingService(false)}>Cancel</Button>
                <Button type="submit">{editingService ? 'Update Service' : 'Create Service'}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4 items-center bg-card p-4 rounded-2xl border shadow-sm">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input 
            placeholder="Search your services..." 
            className="pl-10 rounded-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={categoryFilter} onValueChange={setCategoryFilter}>
            <SelectTrigger className="w-full md:w-[180px] rounded-full">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {uniqueCategories.map(cat => (
                <SelectItem key={cat} value={cat}>{cat}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredServices.length > 0 ? (
            filteredServices.map((service) => (
              <motion.div
                key={service.id}
                layout
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                transition={{ duration: 0.2 }}
              >
                <Card className="h-full flex flex-col group hover:shadow-lg transition-all border-primary/10 overflow-hidden">
                  <CardHeader className="pb-4">
                    <div className="flex justify-between items-start mb-2">
                      <Badge variant="outline" className="bg-primary/5 text-primary border-primary/20">
                        {service.category}
                      </Badge>
                      <Badge variant={service.active ? 'default' : 'secondary'}>
                        {service.active ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>
                    <CardTitle className="text-xl group-hover:text-primary transition-colors">{service.name}</CardTitle>
                    <CardDescription className="line-clamp-2 mt-2">
                      {service.description || service.subCategory || service.category}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Base Price</span>
                        <span className="font-bold text-primary">₹{service.price}/hr</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Visiting Charge</span>
                        <span className="font-medium">₹{service.visitingCharge || 150}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Service Radius</span>
                        <span className="font-medium">{service.radius} km</span>
                      </div>
                      {service.subCategory && (
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Sub-category</span>
                          <Badge variant="secondary" className="text-[10px]">{service.subCategory}</Badge>
                        </div>
                      )}
                    </div>
                  </CardContent>
                  <CardFooter className="bg-muted/30 border-t p-4 flex gap-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="flex-1 rounded-full"
                      onClick={() => openEditService(service)}
                    >
                      <Settings className="h-4 w-4 mr-2" />
                      Edit
                    </Button>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="text-destructive hover:bg-destructive/10 rounded-full"
                      onClick={() => handleDeleteService(service.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardFooter>
                </Card>
              </motion.div>
            ))
          ) : (
            <div className="col-span-full text-center py-20 bg-muted/30 rounded-3xl border-2 border-dashed">
              <div className="mx-auto w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-4">
                <Briefcase className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-xl font-bold">No services found</h3>
              <p className="text-muted-foreground mt-2 max-w-xs mx-auto">
                {searchQuery || categoryFilter !== 'all' 
                  ? "Try adjusting your filters or search query." 
                  : "You haven't added any services yet. Click 'Add New Service' to get started."}
              </p>
              {(searchQuery || categoryFilter !== 'all') && (
                <Button 
                  variant="link" 
                  onClick={() => { setSearchQuery(''); setCategoryFilter('all'); }}
                  className="mt-4"
                >
                  Clear all filters
                </Button>
              )}
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
