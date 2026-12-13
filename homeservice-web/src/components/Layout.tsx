import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { useNotifications } from './NotificationProvider';
import { useTheme } from './ThemeProvider';
import { Button } from './ui/button';
import { motion } from 'motion/react';
import { 
  LayoutDashboard, 
  Search, 
  Briefcase, 
  User as UserIcon, 
  LogOut, 
  Menu,
  Bell,
  Settings,
  Check,
  Sun,
  Moon,
  Clock,
  Trash2
} from 'lucide-react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from './ui/sheet';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Badge } from './ui/badge';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, signOut } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead, deleteNotification, clearAllNotifications } = useNotifications();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [isNavOpen, setIsNavOpen] = React.useState(false);
  const [isProfileOpen, setIsProfileOpen] = React.useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const navItems = [
    { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
    ...(profile?.role === 'customer' ? [{ label: 'Explore', icon: Search, path: '/explore' }] : []),
    ...(profile?.role === 'customer' ? [{ label: 'My Bookings', icon: Clock, path: '/my-bookings' }] : []),
    ...(profile?.role === 'provider' ? [{ label: 'My Services', icon: Briefcase, path: '/my-services' }] : []),
    ...(profile?.role === 'admin' ? [{ label: 'Admin Panel', icon: Settings, path: '/admin' }] : []),
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Sheet open={isNavOpen} onOpenChange={setIsNavOpen}>
              <SheetTrigger render={<Button variant="ghost" size="icon" className="md:hidden" />}>
                <Menu className="h-5 w-5" />
              </SheetTrigger>
              <SheetContent side="left" className="w-[240px] sm:w-[300px]">
                <nav className="flex flex-col gap-4 mt-8">
                  {navItems.map((item) => (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={() => setIsNavOpen(false)}
                      className={`flex items-center gap-2 text-lg font-medium ${
                        location.pathname === item.path ? 'text-primary' : 'text-muted-foreground'
                      }`}
                    >
                      <item.icon className="h-5 w-5" />
                      {item.label}
                    </Link>
                  ))}
                  <Button variant="ghost" onClick={() => {
                    setIsNavOpen(false);
                    handleSignOut();
                  }} className="justify-start px-0 text-lg font-medium text-muted-foreground">
                    <LogOut className="h-5 w-5 mr-2" />
                    Sign Out
                  </Button>
                </nav>
              </SheetContent>
            </Sheet>
            <Link to="/" className="flex items-center gap-2 font-bold text-xl tracking-tighter">
              <span className="text-primary">Home</span>Service
            </Link>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={`transition-colors hover:text-primary ${
                  location.pathname === item.path ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2 md:gap-4">
            <div className="hidden md:flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={toggleTheme}>
                {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
              </Button>
            </div>
            
            <Sheet>
              <SheetTrigger render={<Button variant="ghost" size="icon" className="relative" />}>
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <Badge className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-[10px] bg-primary">
                    {unreadCount}
                  </Badge>
                )}
              </SheetTrigger>
              <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col bg-muted/30">
                <SheetHeader className="p-6 bg-background border-b flex flex-row items-center justify-between shrink-0">
                  <div className="flex flex-col gap-1">
                    <SheetTitle className="text-xl font-bold tracking-tight">Notifications</SheetTitle>
                    <p className="text-xs text-muted-foreground">
                      {unreadCount > 0 ? `You have ${unreadCount} unread messages` : 'You are all caught up'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {unreadCount > 0 && (
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={markAllAsRead} 
                        className="h-8 px-3 text-xs font-medium rounded-full bg-background"
                      >
                        Mark all read
                      </Button>
                    )}
                    {notifications.length > 0 && (
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={clearAllNotifications} 
                        className="h-8 px-2 text-xs font-medium text-destructive hover:text-destructive hover:bg-destructive/10 rounded-full"
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" />
                        Clear all
                      </Button>
                    )}
                  </div>
                </SheetHeader>
                <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                  {notifications.length > 0 ? (
                    notifications.map((notification) => (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={notification.id} 
                        className={`group relative p-4 rounded-2xl border transition-all hover:shadow-sm ${
                          notification.read 
                            ? 'bg-background border-border/50' 
                            : 'bg-background border-primary/30 shadow-[0_0_15px_rgba(var(--primary),0.05)]'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-3">
                          <div 
                            className="flex-1 cursor-pointer"
                            onClick={() => {
                              if (!notification.read) markAsRead(notification.id);
                              if (notification.link) navigate(notification.link);
                            }}
                          >
                            <div className="flex items-center gap-2 mb-1.5">
                              {!notification.read && (
                                <div className="h-2 w-2 bg-primary rounded-full shrink-0 animate-pulse" />
                              )}
                              <h4 className={`text-sm font-bold leading-tight ${notification.read ? 'text-foreground/80' : 'text-foreground'}`}>
                                {notification.title}
                              </h4>
                            </div>
                            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3 mb-3">
                              {notification.message}
                            </p>
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-medium text-muted-foreground/60 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {notification.timestamp?.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                <span className="mx-1">•</span>
                                {notification.timestamp?.toDate().toLocaleDateString([], { month: 'short', day: 'numeric' })}
                              </span>
                              
                              <div className="flex items-center gap-1">
                                {!notification.read && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 px-2 text-[10px] font-semibold text-primary hover:text-primary hover:bg-primary/10 rounded-lg"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markAsRead(notification.id);
                                    }}
                                  >
                                    Mark read
                                  </Button>
                                )}
                                <Button 
                                  variant="ghost" 
                                  size="icon" 
                                  className="h-7 w-7 rounded-lg opacity-0 group-hover:opacity-100 md:opacity-0 transition-opacity shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteNotification(notification.id);
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        </div>
                        {/* Mobile delete button - always visible on touch devices */}
                        <Button 
                          variant="ghost" 
                          size="icon" 
                          className="md:hidden absolute top-2 right-2 h-8 w-8 rounded-full text-muted-foreground/40"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteNotification(notification.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </motion.div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
                      <div className="h-20 w-20 rounded-full bg-background border-2 border-dashed border-muted flex items-center justify-center mb-6">
                        <Bell className="h-10 w-10 text-muted/40" />
                      </div>
                      <h3 className="text-lg font-bold text-foreground mb-2">No notifications yet</h3>
                      <p className="text-sm text-muted-foreground max-w-[200px]">
                        We'll keep you posted on your bookings and account activity.
                      </p>
                    </div>
                  )}
                </div>
              </SheetContent>
            </Sheet>

            <div className="hidden md:flex items-center gap-4">
              <Avatar className="h-8 w-8">
                <AvatarImage src={profile?.profilePic} />
                <AvatarFallback>{profile?.name?.charAt(0) || profile?.email?.charAt(0)}</AvatarFallback>
              </Avatar>
              <Button variant="ghost" size="icon" onClick={handleSignOut}>
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 container mx-auto px-4 py-6 max-w-7xl">
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden sticky bottom-0 z-40 w-full border-t bg-background flex justify-around items-center h-16 px-4">
        {navItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`flex flex-col items-center gap-1 ${
              location.pathname === item.path ? 'text-primary' : 'text-muted-foreground'
            }`}
          >
            <item.icon className="h-5 w-5" />
            <span className="text-[10px] font-medium">{item.label}</span>
          </Link>
        ))}
        
        <Sheet open={isProfileOpen} onOpenChange={setIsProfileOpen}>
          <SheetTrigger render={
            <button className={`flex flex-col items-center gap-1 ${
              location.pathname === '/profile' ? 'text-primary' : 'text-muted-foreground'
            }`}>
              <UserIcon className="h-5 w-5" />
              <span className="text-[10px] font-medium">Profile</span>
            </button>
          } />
          <SheetContent side="bottom" className="rounded-t-3xl h-auto p-6">
            <SheetHeader className="mb-6">
              <div className="flex items-center gap-4">
                <Avatar className="h-12 w-12">
                  <AvatarImage src={profile?.profilePic} />
                  <AvatarFallback>{profile?.name?.charAt(0) || profile?.email?.charAt(0)}</AvatarFallback>
                </Avatar>
                <div className="text-left">
                  <SheetTitle>{profile?.name || 'User'}</SheetTitle>
                  <p className="text-sm text-muted-foreground">{profile?.email}</p>
                </div>
              </div>
            </SheetHeader>
            <div className="grid gap-4">
              <Button variant="outline" className="justify-between h-12 rounded-xl" onClick={() => {
                toggleTheme();
                setIsProfileOpen(false);
              }}>
                <div className="flex items-center gap-2">
                  {theme === 'light' ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                  <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
                </div>
                <Check className={`h-4 w-4 ${theme === 'dark' ? 'opacity-100' : 'opacity-0'}`} />
              </Button>
              <Button variant="outline" className="justify-start h-12 rounded-xl" onClick={() => {
                setIsProfileOpen(false);
                navigate('/profile');
              }}>
                <Settings className="h-5 w-5 mr-2" />
                Account Settings
              </Button>
              <Button variant="destructive" className="justify-start h-12 rounded-xl" onClick={() => {
                setIsProfileOpen(false);
                handleSignOut();
              }}>
                <LogOut className="h-5 w-5 mr-2" />
                Sign Out
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </nav>
    </div>
  );
};
