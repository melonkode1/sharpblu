import React, { useEffect, useState } from 'react';
import { collection, query, onSnapshot, doc, setDoc, addDoc, serverTimestamp, updateDoc, deleteDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, Service, Booking, ServiceTemplate } from '../types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { 
  Users, 
  Briefcase, 
  CreditCard, 
  ShieldCheck,
  Database,
  BarChart3,
  Plus,
  Trash2,
  Edit,
  Search,
  CheckCircle2,
  XCircle,
  Eye,
  Settings
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts';

import { useAuth } from '../components/AuthProvider';
import { handleFirestoreError, OperationType } from '../lib/firebase-utils';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { SUB_CATEGORIES } from '../constants';

export default function AdminDashboard() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [serviceTemplates, setServiceTemplates] = useState<ServiceTemplate[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Service Template Management State
  const [isAddingService, setIsAddingService] = useState(false);
  const [editingService, setEditingService] = useState<ServiceTemplate | null>(null);
  const [newServiceName, setNewServiceName] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState('');
  const [newServiceSubCategory, setNewServiceSubCategory] = useState('');
  const [newServicePrice, setNewServicePrice] = useState('');
  const [newServiceDesc, setNewServiceDesc] = useState('');
  const [newServiceVisitingCharge, setNewServiceVisitingCharge] = useState('150');

  // User Details State
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [isUserDetailOpen, setIsUserDetailOpen] = useState(false);
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [userStatusFilter, setUserStatusFilter] = useState('all');

  // Category Management State
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('Hammer');
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  useEffect(() => {
    console.log("AdminDashboard: profile role is", profile?.role);
    if (profile?.role !== 'admin') {
      setLoading(false);
      return;
    }

    const unsubscribeUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      setUsers(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    const unsubscribeServices = onSnapshot(collection(db, 'services'), (snapshot) => {
      setServices(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Service)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'services');
    });

    const unsubscribeServiceTemplates = onSnapshot(collection(db, 'serviceTemplates'), (snapshot) => {
      setServiceTemplates(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ServiceTemplate)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'serviceTemplates');
    });

    const unsubscribeBookings = onSnapshot(collection(db, 'bookings'), (snapshot) => {
      setBookings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'bookings');
    });

    const unsubscribeCategories = onSnapshot(collection(db, 'categories'), (snapshot) => {
      setCategories(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'categories');
    });

    return () => {
      unsubscribeUsers();
      unsubscribeServices();
      unsubscribeServiceTemplates();
      unsubscribeBookings();
      unsubscribeCategories();
    };
  }, [profile]);

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const serviceData = {
        name: newServiceName,
        category: newServiceCategory,
        subCategory: newServiceSubCategory === 'none' ? '' : newServiceSubCategory,
        basePrice: parseFloat(newServicePrice),
        baseVisitingCharge: parseFloat(newServiceVisitingCharge),
        description: newServiceDesc,
      };

      if (editingService) {
        await updateDoc(doc(db, 'serviceTemplates', editingService.id), serviceData);
        toast.success('Template updated successfully');
      } else {
        await addDoc(collection(db, 'serviceTemplates'), {
          ...serviceData,
          createdAt: serverTimestamp()
        });
        toast.success('Template created successfully');
      }
      setIsAddingService(false);
      resetServiceForm();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'serviceTemplates/' + (editingService?.id || 'new'));
      toast.error('Failed to save template');
    }
  };

  const resetServiceForm = () => {
    setEditingService(null);
    setNewServiceName('');
    setNewServiceCategory('');
    setNewServiceSubCategory('');
    setNewServicePrice('');
    setNewServiceDesc('');
    setNewServiceVisitingCharge('150');
  };

  const openEditService = (template: ServiceTemplate) => {
    setEditingService(template);
    setNewServiceName(template.name);
    setNewServiceCategory(template.category);
    setNewServiceSubCategory(template.subCategory || '');
    setNewServicePrice(template.basePrice.toString());
    setNewServiceDesc(template.description || '');
    setNewServiceVisitingCharge(template.baseVisitingCharge?.toString() || '150');
    setIsAddingService(true);
  };

  const handleDeleteService = async (id: string) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      await deleteDoc(doc(db, 'serviceTemplates', id));
      toast.success('Template deleted');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'serviceTemplates/' + id);
      toast.error('Failed to delete template');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, 'categories'), {
        name: newCategoryName,
        icon: newCategoryIcon
      });
      toast.success('Category added');
      setIsAddingCategory(false);
      setNewCategoryName('');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'categories/new');
      toast.error('Failed to add category');
    }
  };

  const handleDeleteCategory = async () => {
    if (!categoryToDelete) return;
    try {
      await deleteDoc(doc(db, 'categories', categoryToDelete));
      toast.success('Category deleted');
      setIsDeleteDialogOpen(false);
      setCategoryToDelete(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'categories/' + categoryToDelete);
      toast.error('Failed to delete category');
    }
  };

  const seedCategories = async () => {
    const categories = [
      { name: 'Plumbing', icon: 'Droplets' },
      { name: 'Electrical', icon: 'Zap' },
      { name: 'Cleaning', icon: 'Brush' },
      { name: 'Tutoring', icon: 'GraduationCap' },
      { name: 'General', icon: 'Hammer' }
    ];

    try {
      for (const cat of categories) {
        await addDoc(collection(db, 'categories'), cat);
      }
      toast.success('Categories seeded successfully!');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'categories/seed');
      toast.error('Failed to seed categories');
    }
  };

  const seedServices = async () => {
    const servicesToSeed = [
      {
        name: "Bulb Fixing",
        category: "Electrical",
        subCategory: "Lighting",
        basePrice: 300,
        baseVisitingCharge: 150,
        description: "Professional bulb fixing and lighting check."
      },
      {
        name: "Fan Repair",
        category: "Electrical",
        subCategory: "Appliances",
        basePrice: 500,
        baseVisitingCharge: 150,
        description: "Expert fan repair and maintenance."
      },
      {
        name: "Plumbing Leak Fix",
        category: "Plumbing",
        subCategory: "Pipes & Drains",
        basePrice: 600,
        baseVisitingCharge: 200,
        description: "Fixing all types of plumbing leaks."
      },
      {
        name: "AC Servicing",
        category: "Home Maintenance",
        subCategory: "Cooling Systems",
        basePrice: 1200,
        baseVisitingCharge: 300,
        description: "Complete AC servicing and gas refilling."
      },
      {
        name: "Math Tutoring",
        category: "Tutoring",
        subCategory: "Mathematics",
        basePrice: 800,
        baseVisitingCharge: 0,
        description: "Personal math tutoring for all grades."
      }
    ];

    try {
      for (const s of servicesToSeed) {
        await addDoc(collection(db, 'serviceTemplates'), {
          ...s,
          createdAt: serverTimestamp()
        });
      }
      toast.success('Service templates seeded successfully!');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'serviceTemplates/seed');
      toast.error('Failed to seed service templates');
    }
  };

  const chartData = [
    { name: 'Mon', bookings: 4 },
    { name: 'Tue', bookings: 7 },
    { name: 'Wed', bookings: 5 },
    { name: 'Thu', bookings: 12 },
    { name: 'Fri', bookings: 9 },
    { name: 'Sat', bookings: 15 },
    { name: 'Sun', bookings: 10 },
  ];

  const roleData = [
    { name: 'Customers', value: users.filter(u => u.role === 'customer').length },
    { name: 'Providers', value: users.filter(u => u.role === 'provider').length },
    { name: 'Admins', value: users.filter(u => u.role === 'admin').length },
  ];

  const COLORS = ['#FF6321', '#141414', '#888888'];

  const filteredUsers = users.filter(user => {
    const roleMatch = userRoleFilter === 'all' || user.role === userRoleFilter;
    const statusMatch = userStatusFilter === 'all' || 
                       (userStatusFilter === 'active' ? user.active : !user.active);
    return roleMatch && statusMatch;
  });

  return (
    <div className="space-y-6 md:space-y-8 pb-20 px-4 md:px-0">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Admin Control Panel</h1>
          <p className="text-sm md:text-base text-muted-foreground">Global overview and system management.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          <Button variant="outline" onClick={seedCategories} className="w-full sm:w-auto text-[10px] md:text-sm h-8 md:h-10 px-3">
            <Database className="h-3 w-3 md:h-4 md:w-4 mr-2" />
            Seed Categories
          </Button>
          <Button variant="outline" onClick={seedServices} className="w-full sm:w-auto text-[10px] md:text-sm h-8 md:h-10 px-3">
            <Briefcase className="h-3 w-3 md:h-4 md:w-4 mr-2" />
            Seed Services
          </Button>
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-4 md:space-y-6">
        <TabsList className="bg-muted/50 p-1 rounded-xl w-full justify-start overflow-x-auto no-scrollbar">
          <TabsTrigger value="overview" className="rounded-lg px-3 py-1.5 text-xs md:text-sm">Overview</TabsTrigger>
          <TabsTrigger value="services" className="rounded-lg px-3 py-1.5 text-xs md:text-sm">Templates</TabsTrigger>
          <TabsTrigger value="categories" className="rounded-lg px-3 py-1.5 text-xs md:text-sm">Categories</TabsTrigger>
          <TabsTrigger value="users" className="rounded-lg px-3 py-1.5 text-xs md:text-sm">Users</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 md:space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 md:gap-6">
            <Card className="p-2 md:p-6">
              <div className="flex items-center justify-between pb-1 md:pb-2">
                <span className="text-[9px] md:text-sm font-medium text-muted-foreground">Total Users</span>
                <Users className="h-3 w-3 md:h-4 md:w-4 text-primary" />
              </div>
              <div className="text-base md:text-2xl font-bold">{users.length}</div>
              <div className="flex flex-wrap gap-1 mt-1 md:mt-2">
                <Badge variant="secondary" className="text-[7px] md:text-[10px] px-1 md:px-2 leading-none h-4">C: {users.filter(u => u.role === 'customer').length}</Badge>
                <Badge variant="secondary" className="text-[7px] md:text-[10px] px-1 md:px-2 leading-none h-4">P: {users.filter(u => u.role === 'provider').length}</Badge>
              </div>
            </Card>
            <Card className="p-2 md:p-6">
              <div className="flex items-center justify-between pb-1 md:pb-2">
                <span className="text-[9px] md:text-sm font-medium text-muted-foreground">Templates</span>
                <Briefcase className="h-3 w-3 md:h-4 md:w-4 text-primary" />
              </div>
              <div className="text-base md:text-2xl font-bold">{serviceTemplates.length}</div>
              <p className="text-[7px] md:text-xs text-muted-foreground">Global definitions</p>
            </Card>
            <Card className="p-2 md:p-6 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between pb-1 md:pb-2">
                <span className="text-[9px] md:text-sm font-medium text-muted-foreground">Total Bookings</span>
                <CreditCard className="h-3 w-3 md:h-4 md:w-4 text-primary" />
              </div>
              <div className="text-base md:text-2xl font-bold">{bookings.length}</div>
              <p className="text-[7px] md:text-xs text-muted-foreground">Transactions processed</p>
            </Card>
          </div>

          <Card className="p-4 md:p-6 border-primary/20 bg-primary/5">
            <CardTitle className="text-base md:text-lg mb-2 md:mb-4 flex items-center gap-2">
              <Database className="h-4 w-4 md:h-5 md:w-5 text-primary" />
              System Seeding
            </CardTitle>
            <p className="text-[10px] md:text-sm text-muted-foreground mb-4 md:mb-6">
              Populate database with default categories and sample service templates.
            </p>
            <div className="flex flex-col sm:flex-row gap-2 md:gap-4">
              <Button onClick={seedCategories} className="rounded-full w-full sm:w-auto h-9 text-xs">
                <Database className="h-3 w-3 mr-2" />
                Seed Categories
              </Button>
              <Button onClick={seedServices} className="rounded-full w-full sm:w-auto h-9 text-xs">
                <Briefcase className="h-3 w-3 mr-2" />
                Seed Templates
              </Button>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-8">
            <Card className="p-6">
              <CardTitle className="mb-6 flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                Booking Trends
              </CardTitle>
              <div className="h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="bookings" fill="#FF6321" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-6">
              <CardTitle className="mb-6 flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                User Distribution
              </CardTitle>
              <div className="h-[300px] flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={roleData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {roleData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex flex-col gap-2 ml-4">
                  {roleData.map((entry, index) => (
                    <div key={entry.name} className="flex items-center gap-2 text-sm">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index] }} />
                      <span className="font-medium">{entry.name}:</span>
                      <span>{entry.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="services" className="space-y-4 md:space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h2 className="text-lg md:text-xl font-bold">Service Templates</h2>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <Button variant="outline" onClick={seedServices} className="w-full sm:w-auto h-8 md:h-9 text-[10px] md:text-xs px-3">
                <Briefcase className="h-3 w-3 mr-2" />
                Seed Templates
              </Button>
              <Dialog open={isAddingService} onOpenChange={(open) => {
                setIsAddingService(open);
                if (!open) resetServiceForm();
              }}>
                <DialogTrigger render={<Button className="rounded-full w-full sm:w-auto h-8 md:h-9 text-[10px] md:text-xs px-3">
                  <Plus className="h-3 w-3 mr-2" />
                  Add Template
                </Button>} />
                <DialogContent className="sm:max-w-[500px] w-[95vw] rounded-2xl">
                  <DialogHeader>
                    <DialogTitle>{editingService ? 'Edit Template' : 'Add New Template'}</DialogTitle>
                    <DialogDescription>Define a global service that providers can offer.</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={handleSaveService} className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Service Name</Label>
                      <Input 
                        placeholder="e.g. Master Plumbing" 
                        value={newServiceName}
                        onChange={(e) => setNewServiceName(e.target.value)}
                        required 
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Category</Label>
                        <Select value={newServiceCategory} onValueChange={setNewServiceCategory} required>
                          <SelectTrigger>
                            <SelectValue placeholder="Category" />
                          </SelectTrigger>
                          <SelectContent>
                            {categories.map(cat => (
                              <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Sub-category</Label>
                        <Select value={newServiceSubCategory} onValueChange={setNewServiceSubCategory}>
                          <SelectTrigger>
                            <SelectValue placeholder="Sub-category" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">None</SelectItem>
                            {newServiceCategory && SUB_CATEGORIES[newServiceCategory]?.map((sub, idx) => (
                              <SelectItem key={`sub-${sub}-${idx}`} value={sub}>{sub}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Base Price (₹)</Label>
                        <Input 
                          type="number" 
                          value={newServicePrice}
                          onChange={(e) => setNewServicePrice(e.target.value)}
                          required 
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Base Visiting (₹)</Label>
                        <Input 
                          type="number" 
                          value={newServiceVisitingCharge}
                          onChange={(e) => setNewServiceVisitingCharge(e.target.value)}
                          required 
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Description</Label>
                      <Input 
                        placeholder="Service description..." 
                        value={newServiceDesc}
                        onChange={(e) => setNewServiceDesc(e.target.value)}
                      />
                    </div>
                    <DialogFooter className="gap-2">
                      <Button type="button" variant="outline" onClick={() => setIsAddingService(false)} className="w-full sm:w-auto">Cancel</Button>
                      <Button type="submit" className="w-full sm:w-auto">Save Template</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
            {serviceTemplates.map(template => (
              <Card key={template.id} className="p-3 md:p-4 flex flex-col justify-between border-primary/5 hover:border-primary/20 transition-colors">
                <div>
                  <div className="flex justify-between items-start mb-2">
                    <Badge variant="outline" className="text-[10px]">{template.category}</Badge>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditService(template)}>
                        <Edit className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleDeleteService(template.id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <h3 className="font-bold text-sm md:text-base">{template.name}</h3>
                  <p className="text-[10px] md:text-xs text-muted-foreground mb-2 line-clamp-2">{template.description}</p>
                  <div className="flex justify-between text-[10px] md:text-xs font-medium">
                    <span>₹{template.basePrice} base</span>
                    <span className="text-primary">{template.subCategory}</span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="categories" className="space-y-4 md:space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <h2 className="text-lg md:text-xl font-bold">Manage Categories</h2>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <Button variant="outline" onClick={seedCategories} className="rounded-full w-full sm:w-auto h-8 md:h-9 text-[10px] md:text-xs px-3">
                <Database className="h-3 w-3 mr-2" />
                Seed Categories
              </Button>
              <Dialog open={isAddingCategory} onOpenChange={setIsAddingCategory}>
                <DialogTrigger render={<Button className="rounded-full w-full sm:w-auto h-8 md:h-9 text-[10px] md:text-xs px-3">
                  <Plus className="h-3 w-3 mr-2" />
                  Add Category
                </Button>} />
                <DialogContent className="w-[95vw] rounded-2xl">
                  <DialogHeader>
                    <DialogTitle>Add New Category</DialogTitle>
                  </DialogHeader>
                  <form onSubmit={handleAddCategory} className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label>Category Name</Label>
                      <Input 
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        required 
                      />
                    </div>
                    <DialogFooter className="gap-2">
                      <Button type="button" variant="outline" onClick={() => setIsAddingCategory(false)} className="w-full sm:w-auto">Cancel</Button>
                      <Button type="submit" className="w-full sm:w-auto">Add Category</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 md:gap-4">
            {categories.map(cat => (
              <Card key={cat.id} className="p-3 md:p-4 flex flex-col items-center justify-center relative group border-primary/5">
                <div className="h-10 w-10 md:h-12 md:w-12 rounded-full bg-primary/10 flex items-center justify-center mb-2">
                  <Database className="h-5 w-5 md:h-6 md:w-6 text-primary" />
                </div>
                <span className="font-medium text-[10px] md:text-sm text-center">{cat.name}</span>
                <Button 
                  variant="destructive" 
                  size="icon" 
                  className="absolute -top-1 -right-1 h-5 w-5 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={() => {
                    setCategoryToDelete(cat.id);
                    setIsDeleteDialogOpen(true);
                  }}
                >
                  <Trash2 className="h-3 w-3" />
                </Button>
              </Card>
            ))}
          </div>

          <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
            <DialogContent className="w-[95vw] sm:max-w-[400px] rounded-2xl">
              <DialogHeader>
                <DialogTitle>Delete Category</DialogTitle>
                <DialogDescription>
                  Are you sure you want to delete this category? This might affect existing services.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="gap-2 mt-4">
                <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)} className="rounded-full">Cancel</Button>
                <Button variant="destructive" onClick={handleDeleteCategory} className="rounded-full">Delete</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="users" className="space-y-4 md:space-y-6">
          <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center bg-muted/30 p-4 rounded-xl">
            <div className="flex flex-wrap gap-2">
              <Badge 
                variant={userRoleFilter === 'all' ? 'default' : 'outline'} 
                className="cursor-pointer rounded-full px-4 py-1"
                onClick={() => setUserRoleFilter('all')}
              >
                All Roles
              </Badge>
              <Badge 
                variant={userRoleFilter === 'customer' ? 'default' : 'outline'} 
                className="cursor-pointer rounded-full px-4 py-1"
                onClick={() => setUserRoleFilter('customer')}
              >
                Customers
              </Badge>
              <Badge 
                variant={userRoleFilter === 'provider' ? 'default' : 'outline'} 
                className="cursor-pointer rounded-full px-4 py-1"
                onClick={() => setUserRoleFilter('provider')}
              >
                Providers
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge 
                variant={userStatusFilter === 'all' ? 'secondary' : 'outline'} 
                className="cursor-pointer rounded-full px-4 py-1"
                onClick={() => setUserStatusFilter('all')}
              >
                All Status
              </Badge>
              <Badge 
                variant={userStatusFilter === 'active' ? 'secondary' : 'outline'} 
                className="cursor-pointer rounded-full px-4 py-1"
                onClick={() => setUserStatusFilter('active')}
              >
                Active
              </Badge>
              <Badge 
                variant={userStatusFilter === 'inactive' ? 'secondary' : 'outline'} 
                className="cursor-pointer rounded-full px-4 py-1"
                onClick={() => setUserStatusFilter('inactive')}
              >
                Inactive
              </Badge>
            </div>
          </div>

          <div className="space-y-2 md:space-y-4">
            {filteredUsers.length > 0 ? (
              filteredUsers.map((user) => (
                <div key={user.uid} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-2 md:p-4 border rounded-xl bg-card gap-2 md:gap-4">
                  <div className="flex items-center gap-2 md:gap-4">
                    <div className="h-7 w-7 md:h-10 md:w-10 rounded-full bg-muted flex items-center justify-center font-bold text-[10px] md:text-base">
                      {user.name?.charAt(0) || user.email.charAt(0)}
                    </div>
                    <div>
                      <p className="font-bold text-xs md:text-base leading-tight">{user.name || 'Anonymous'}</p>
                      <p className="text-[9px] md:text-sm text-muted-foreground line-clamp-1">{user.email}</p>
                      <div className="flex gap-1 mt-0.5">
                        <Badge variant="outline" className="text-[7px] md:text-[10px] px-1 h-4 leading-none">{user.role}</Badge>
                        {user.active ? (
                          <Badge className="bg-green-500 text-[7px] md:text-[10px] px-1 h-4 leading-none"><CheckCircle2 className="h-2 w-2 md:h-3 md:w-3 mr-1" /> Active</Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[7px] md:text-[10px] px-1 h-4 leading-none"><XCircle className="h-2 w-2 md:h-3 md:w-3 mr-1" /> Inactive</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 w-full sm:w-auto mt-1 sm:mt-0">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="flex-1 sm:flex-none h-7 md:h-8 text-[10px] md:text-xs px-2"
                      onClick={() => {
                        setSelectedUser(user);
                        setIsUserDetailOpen(true);
                      }}
                    >
                      <Eye className="h-3 w-3 mr-1" />
                      Details
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-muted-foreground bg-muted/10 rounded-2xl border-2 border-dashed">
                <p>No users found matching these filters.</p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={isUserDetailOpen} onOpenChange={setIsUserDetailOpen}>
        <DialogContent className="sm:max-w-[425px] w-[95vw] rounded-2xl">
          <DialogHeader>
            <DialogTitle>User Profile</DialogTitle>
            <DialogDescription>Detailed information about the user.</DialogDescription>
          </DialogHeader>
          {selectedUser && (
            <div className="space-y-6 py-4">
              <div className="flex items-center gap-4">
                <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary">
                  {selectedUser.name?.charAt(0) || selectedUser.email.charAt(0)}
                </div>
                <div>
                  <h3 className="text-xl font-bold">{selectedUser.name || 'Anonymous'}</h3>
                  <p className="text-sm text-muted-foreground">{selectedUser.email}</p>
                  <Badge className="mt-2">{selectedUser.role}</Badge>
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground">Status</p>
                  <p className="text-sm font-medium">{selectedUser.active ? 'Active' : 'Inactive'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground">User ID</p>
                  <p className="text-[10px] font-mono truncate">{selectedUser.uid}</p>
                </div>
              </div>

              {selectedUser.location && (
                <div className="space-y-1">
                  <p className="text-[10px] uppercase font-bold text-muted-foreground">Address</p>
                  <p className="text-sm">{selectedUser.location.address}</p>
                </div>
              )}

              <div className="pt-4 border-t flex justify-end">
                <Button onClick={() => setIsUserDetailOpen(false)}>Close</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
