import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { UserProfile, UserRole } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firebase-utils';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isAuthReady: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    let unsubscribeProfile: (() => void) | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      
      // Clean up previous profile listener if it exists
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }

      if (firebaseUser) {
        // Listen to profile changes
        const profileRef = doc(db, 'users', firebaseUser.uid);
        unsubscribeProfile = onSnapshot(profileRef, async (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const userEmail = firebaseUser.email?.toLowerCase() || '';
            const isAdminEmail = userEmail === 'sanketsaurabh9@gmail.com' || userEmail === 'sanketsaurabh9@gmail';
            
            // Auto-upgrade to admin if email matches
            if (isAdminEmail && data.role !== 'admin') {
              console.log("Auto-upgrading user to admin:", userEmail);
              try {
                await setDoc(profileRef, { role: 'admin' }, { merge: true });
                return;
              } catch (e) {
                console.error("Failed to auto-upgrade admin role:", e);
              }
            }
            setProfile({ uid: docSnap.id, ...data } as UserProfile);
          } else {
            // If profile doesn't exist, create one for the admin if email matches
            const userEmail = firebaseUser.email?.toLowerCase() || '';
            const isAdminEmail = userEmail === 'sanketsaurabh9@gmail.com' || userEmail === 'sanketsaurabh9@gmail';
            
            if (isAdminEmail) {
              console.log("Creating admin profile for:", userEmail);
              try {
                const newProfile = {
                  uid: firebaseUser.uid,
                  email: firebaseUser.email,
                  name: firebaseUser.displayName || 'Admin User',
                  role: 'admin',
                  createdAt: new Date()
                };
                await setDoc(profileRef, newProfile);
                return;
              } catch (e) {
                console.error("Failed to create admin profile:", e);
              }
            }
            setProfile(null);
          }
          setLoading(false);
          setIsAuthReady(true);
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`, firebaseUser);
          setLoading(false);
          setIsAuthReady(true);
        });
      } else {
        setProfile(null);
        setLoading(false);
        setIsAuthReady(true);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) {
        unsubscribeProfile();
      }
    };
  }, []);

  const signOut = () => auth.signOut();

  return (
    <AuthContext.Provider value={{ user, profile, loading, isAuthReady, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
