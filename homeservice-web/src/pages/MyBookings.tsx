import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthProvider';
import { Booking } from '../types';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Clock, ArrowRight, Calendar, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '../components/ui/select';

export default function MyBookings() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    if (!profile?.uid) return;

    const unsubscribe = onSnapshot(
      query(
        collection(db, 'bookings'),
        where('customerId', '==', profile.uid),
        orderBy('timestamp', 'desc')
      ),
      (snapshot) => {
        setBookings(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking)));
        setLoading(false);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, 'bookings');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [profile?.uid]);

  const filterBookings = (status: string) => {
    if (status === 'all') return bookings;
    if (status === 'active') return bookings.filter(b => ['pending', 'accepted', 'arrived', 'in-progress', 'payment-pending'].includes(b.status));
    if (status === 'completed') return bookings.filter(b => b.status === 'completed');
    if (status === 'cancelled') return bookings.filter(b => b.status === 'rejected');
    return bookings;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  const filteredData = filterBookings(filter);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <h1 className="text-3xl font-bold tracking-tight mb-2">My Bookings</h1>
          <p className="text-muted-foreground">Track and manage all your service requests.</p>
        </motion.div>

        <div className="w-full md:w-64">
          <Select value={filter} onValueChange={setFilter}>
            <SelectTrigger className="rounded-full bg-card border-primary/20">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Bookings</SelectItem>
              <SelectItem value="active">Active Requests</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled/Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-4">
        {filteredData.length > 0 ? (
          filteredData.map((booking) => (
            <Card key={booking.id} className="overflow-hidden hover:shadow-md transition-shadow">
                  <div className="flex flex-col md:flex-row items-center p-6 gap-6">
                    <div className={`h-16 w-16 rounded-2xl flex items-center justify-center shrink-0 ${
                      booking.status === 'completed' ? 'bg-green-100 text-green-600' :
                      booking.status === 'rejected' ? 'bg-red-100 text-red-600' :
                      'bg-primary/10 text-primary'
                    }`}>
                      {booking.status === 'completed' ? <CheckCircle2 className="h-8 w-8" /> :
                       booking.status === 'rejected' ? <XCircle className="h-8 w-8" /> :
                       <Clock className="h-8 w-8" />}
                    </div>
                    
                    <div className="flex-1 text-center md:text-left space-y-1">
                      <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                        <h3 className="font-bold text-lg">{booking.serviceName}</h3>
                        <Badge variant={
                          booking.status === 'completed' ? 'default' : 
                          booking.status === 'pending' ? 'outline' : 
                          'secondary'
                        } className="capitalize">
                          {booking.status}
                        </Badge>
                        {booking.paymentStatus === 'paid' && (
                          <Badge className="bg-green-600 text-white">PAID</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap justify-center md:justify-start gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {booking.timestamp?.toDate().toLocaleDateString()}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {booking.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        <span className="font-medium text-foreground">
                          Provider: {booking.status === 'pending' ? 'Matching...' : (booking.providerName || 'Assigning...')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right hidden sm:block">
                        <p className="text-sm text-muted-foreground">Total</p>
                        <p className="font-bold text-lg">₹{booking.totalAmount}</p>
                      </div>
                      <Button 
                        variant="outline" 
                        size="icon"
                        className="rounded-full hover:bg-primary hover:text-white"
                        onClick={() => navigate(`/bookings/${booking.id}`)}
                      >
                        <ArrowRight className="h-5 w-5" />
                      </Button>
                    </div>
                  </div>
                </Card>
          ))
        ) : (
          <div className="text-center py-20 bg-muted/30 rounded-3xl border-2 border-dashed">
            <AlertCircle className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium">No bookings found</h3>
            <p className="text-muted-foreground mb-6">You haven't made any bookings in this category yet.</p>
            <Button onClick={() => navigate('/')}>Explore Services</Button>
          </div>
        )}
      </div>
    </div>
  );
}
