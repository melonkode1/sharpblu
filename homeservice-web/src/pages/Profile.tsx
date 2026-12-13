import React, { useState } from 'react';
import { useAuth } from '../components/AuthProvider';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { Badge } from '../components/ui/badge';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import { User, Mail, Shield, Calendar, MapPin } from 'lucide-react';

export default function Profile() {
  const { profile } = useAuth();
  const [name, setName] = useState(profile?.name || '');
  const [loading, setLoading] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [address, setAddress] = useState(profile?.location?.address || '');
  const [lat, setLat] = useState(profile?.location?.lat?.toString() || '');
  const [lng, setLng] = useState(profile?.location?.lng?.toString() || '');

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.uid) return;

    setLoading(true);
    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        name: name,
        location: {
          address,
          lat: parseFloat(lat),
          lng: parseFloat(lng)
        }
      });
      toast.success('Profile updated successfully!');
    } catch (error: any) {
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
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
        setLat(position.coords.latitude.toString());
        setLng(position.coords.longitude.toString());
        setAddress(address || 'Current GPS Location');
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

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold tracking-tight mb-2">My Profile</h1>
        <p className="text-muted-foreground">Manage your account settings and preferences.</p>
      </motion.div>

      <div className="grid gap-8">
        <Card>
          <CardHeader className="flex flex-row items-center gap-4">
            <Avatar className="h-20 w-20">
              <AvatarImage src={profile?.profilePic} />
              <AvatarFallback className="text-2xl">
                {profile?.name?.charAt(0) || profile?.email?.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-2xl">{profile?.name || 'User'}</CardTitle>
              <CardDescription>{profile?.email}</CardDescription>
              <Badge className="mt-2 capitalize">{profile?.role}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4">
              <div className="flex items-center gap-3 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">Email:</span>
                <span className="text-muted-foreground">{profile?.email}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Shield className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">Role:</span>
                <span className="text-muted-foreground capitalize">{profile?.role}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <Calendar className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">Joined:</span>
                <span className="text-muted-foreground">
                  {profile?.createdAt?.toDate().toLocaleDateString() || 'Recently'}
                </span>
              </div>
            </div>

            <form onSubmit={handleUpdateProfile} className="space-y-4 pt-4 border-t">
              <div className="space-y-2">
                <Label htmlFor="name">Display Name</Label>
                <Input 
                  id="name" 
                  value={name} 
                  onChange={(e) => setName(e.target.value)} 
                  placeholder="Your full name"
                />
              </div>

              <div className="space-y-4 pt-4 border-t">
                <div className="flex items-center justify-between">
                  <Label className="text-base font-semibold">Location Settings</Label>
                  <Button 
                    type="button" 
                    variant="outline" 
                    size="sm"
                    onClick={handleGetCurrentLocation}
                    disabled={isLocating}
                    className="rounded-full"
                  >
                    <MapPin className="h-4 w-4 mr-2" />
                    {isLocating ? 'Locating...' : 'Fetch GPS'}
                  </Button>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="address">Service Address</Label>
                  <Input 
                    id="address" 
                    value={address} 
                    onChange={(e) => setAddress(e.target.value)} 
                    placeholder="123 Street Name, City"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="lat">Latitude</Label>
                    <Input 
                      id="lat" 
                      type="number"
                      step="any"
                      value={lat} 
                      onChange={(e) => setLat(e.target.value)} 
                      placeholder="e.g. 40.7128"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lng">Longitude</Label>
                    <Input 
                      id="lng" 
                      type="number"
                      step="any"
                      value={lng} 
                      onChange={(e) => setLng(e.target.value)} 
                      placeholder="e.g. -74.0060"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Your location is used to match you with nearby {profile?.role === 'provider' ? 'jobs' : 'service providers'}.
                </p>
              </div>

              <Button type="submit" disabled={loading} className="w-full">
                {loading ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {profile?.role === 'provider' && (
          <Card>
            <CardHeader>
              <CardTitle>Provider Settings</CardTitle>
              <CardDescription>Configure your service availability and details.</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                More provider settings coming soon, including availability calendars and payout preferences.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
