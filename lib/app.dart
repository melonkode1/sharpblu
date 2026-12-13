import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'core/theme.dart';
import 'models/user_profile.dart';
import 'screens/admin_dashboard_screen.dart';
import 'screens/booking_details_screen.dart';
import 'screens/customer_dashboard_screen.dart';
import 'screens/explore_screen.dart';
import 'screens/login_screen.dart';
import 'screens/my_bookings_screen.dart';
import 'screens/my_services_screen.dart';
import 'screens/profile_screen.dart';
import 'screens/provider_dashboard_screen.dart';
import 'screens/service_details_screen.dart';
import 'services/auth_service.dart';
import 'services/location_service.dart';
import 'services/notification_service.dart';
import 'services/theme_controller.dart';
import 'widgets/app_shell.dart';

class HomeServiceApp extends StatefulWidget {
  const HomeServiceApp({super.key});

  @override
  State<HomeServiceApp> createState() => _HomeServiceAppState();
}

class _HomeServiceAppState extends State<HomeServiceApp> {
  late final AuthService _auth = context.read<AuthService>();
  late final GoRouter _router = _buildRouter(_auth);

  @override
  void initState() {
    super.initState();
    _auth.addListener(_bindServices);
  }

  /// Keeps notifications and provider location tracking in sync with the
  /// signed in user.
  void _bindServices() {
    context.read<NotificationService>().bindUser(_auth.user?.uid);
    context.read<LocationService>().bindProfile(_auth.profile);
  }

  @override
  void dispose() {
    _auth.removeListener(_bindServices);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mode = context.watch<ThemeController>().mode;
    return MaterialApp.router(
      title: 'HomeService',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: mode,
      routerConfig: _router,
    );
  }
}

GoRouter _buildRouter(AuthService auth) {
  bool roleIs(UserRole r) => auth.profile?.role == r;

  return GoRouter(
    refreshListenable: auth,
    initialLocation: '/',
    redirect: (context, state) {
      final loc = state.matchedLocation;
      if (auth.loading) return loc == '/splash' ? null : '/splash';
      if (!auth.isSignedIn) return loc == '/login' ? null : '/login';
      if (loc == '/login' || loc == '/splash') return '/';
      const customerOnly = ['/explore', '/my-bookings', '/services'];
      if (customerOnly.any(loc.startsWith) && !roleIs(UserRole.customer)) {
        return '/';
      }
      if (loc.startsWith('/my-services') && !roleIs(UserRole.provider)) {
        return '/';
      }
      if (loc.startsWith('/admin') && !roleIs(UserRole.admin)) return '/';
      return null;
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const _Splash()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      ShellRoute(
        builder: (context, state, child) =>
            AppShell(location: state.matchedLocation, child: child),
        routes: [
          GoRoute(path: '/', builder: (_, _) => const _RoleHome()),
          GoRoute(
            path: '/explore',
            builder: (_, s) => ExploreScreen(
              key: ValueKey(s.uri.toString()),
              initialCategory: s.uri.queryParameters['category'],
              initialSubCategory: s.uri.queryParameters['subcategory'],
              initialQuery: s.uri.queryParameters['q'],
            ),
          ),
          GoRoute(
            path: '/my-bookings',
            builder: (_, _) => const MyBookingsScreen(),
          ),
          GoRoute(
            path: '/my-services',
            builder: (_, _) => const MyServicesScreen(),
          ),
          GoRoute(
            path: '/admin',
            builder: (_, _) => const AdminDashboardScreen(),
          ),
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
        ],
      ),
      GoRoute(
        path: '/services/:id',
        builder: (_, s) =>
            ServiceDetailsScreen(templateId: s.pathParameters['id']!),
      ),
      GoRoute(
        path: '/bookings/:id',
        builder: (_, s) =>
            BookingDetailsScreen(bookingId: s.pathParameters['id']!),
      ),
    ],
  );
}

class _Splash extends StatelessWidget {
  const _Splash();

  @override
  Widget build(BuildContext context) =>
      const Scaffold(body: Center(child: CircularProgressIndicator()));
}

/// The dashboard shown at `/` depends on the user's role.
class _RoleHome extends StatelessWidget {
  const _RoleHome();

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    return switch (auth.profile?.role) {
      UserRole.customer => const CustomerDashboardScreen(),
      UserRole.provider => const ProviderDashboardScreen(),
      UserRole.admin => const AdminDashboardScreen(),
      null => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                'Welcome to HomeService',
                style: Theme.of(context).textTheme.headlineSmall
                    ?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              const Text(
                'Your profile is being set up. Please wait a moment or sign in again.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: auth.signOut,
                child: const Text('Sign out'),
              ),
            ],
          ),
        ),
      ),
    };
  }
}
