import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/constants.dart';
import '../core/theme.dart';
import '../core/utils.dart';
import '../models/booking.dart';
import '../models/service.dart';
import '../services/auth_service.dart';
import '../services/booking_service.dart';
import '../services/db.dart';
import '../widgets/common.dart';

/// Customer home: search, categories, popular services and recent bookings
/// (port of `CustomerDashboard.tsx`).
class CustomerDashboardScreen extends StatefulWidget {
  const CustomerDashboardScreen({super.key});

  @override
  State<CustomerDashboardScreen> createState() =>
      _CustomerDashboardScreenState();
}

typedef _Suggestion = ({String name, String? parent});

class _CustomerDashboardScreenState extends State<CustomerDashboardScreen> {
  final _search = TextEditingController();
  final _subs = <StreamSubscription<Object?>>[];
  Timer? _timeoutTimer;

  List<Category> _categories = [];
  List<ServiceTemplate> _templates = [];
  List<Booking> _bookings = [];
  bool _loading = true;
  String _filter = 'all';

  @override
  void initState() {
    super.initState();
    final uid = context.read<AuthService>().profile!.uid;
    _subs.add(
      Db.categories.snapshots().listen((s) {
        setState(() => _categories = s.docs.map(Category.fromDoc).toList());
      }),
    );
    _subs.add(
      Db.templates.snapshots().listen((s) async {
        final sorted = await _rankTemplates(
          s.docs.map(ServiceTemplate.fromDoc).toList(),
        );
        if (!mounted) return;
        setState(() {
          _templates = sorted;
          _loading = false;
        });
      }, onError: (_) => setState(() => _loading = false)),
    );
    _subs.add(
      Db.bookings
          .where('customerId', isEqualTo: uid)
          .orderBy('timestamp', descending: true)
          .limit(5)
          .snapshots()
          .listen(
            (s) => setState(
              () => _bookings = s.docs.map(Booking.fromDoc).toList(),
            ),
          ),
    );
    _timeoutTimer = Timer.periodic(
      const Duration(minutes: 1),
      (_) => BookingService.cancelStale(_bookings),
    );
    _search.addListener(() => setState(() {}));
  }

  /// Sponsored services first, then the ones booked most within 5 km in the
  /// last 24 hours.
  Future<List<ServiceTemplate>> _rankTemplates(
    List<ServiceTemplate> all,
  ) async {
    final loc = context.read<AuthService>().profile?.location;
    if (loc == null) return all;
    try {
      final featured = await Db.services
          .where('featured', isEqualTo: true)
          .where('active', isEqualTo: true)
          .get();
      final sponsored = featured.docs.map((d) => d.data()['name']).toSet();
      final recent = await Db.bookings
          .where(
            'timestamp',
            isGreaterThanOrEqualTo: DateTime.now().subtract(
              const Duration(days: 1),
            ),
          )
          .get();
      final counts = <String, int>{};
      for (final b in recent.docs.map(Booking.fromDoc)) {
        if (distanceKm(loc.lat, loc.lng, b.location.lat, b.location.lng) <= 5) {
          counts.update(b.title, (v) => v + 1, ifAbsent: () => 1);
        }
      }
      return [...all]..sort((a, b) {
        final sa = sponsored.contains(a.name), sb = sponsored.contains(b.name);
        if (sa != sb) return sa ? -1 : 1;
        return (counts[b.name] ?? 0).compareTo(counts[a.name] ?? 0);
      });
    } catch (_) {
      return all;
    }
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    _timeoutTimer?.cancel();
    _search.dispose();
    super.dispose();
  }

  List<_Suggestion> get _suggestions {
    final q = _search.text.trim().toLowerCase();
    if (q.length < 2) return const [];
    final cats =
        (_categories.isEmpty
                ? fallbackCategories
                : _categories.map((c) => c.name))
            .where((c) => c.toLowerCase().contains(q))
            .map<_Suggestion>((c) => (name: c, parent: null));
    final subs = [
      for (final e in subCategories.entries)
        for (final s in e.value)
          if (s.toLowerCase().contains(q)) (name: s, parent: e.key),
    ];
    return [...cats, ...subs].take(8).toList();
  }

  void _openSuggestion(_Suggestion s) {
    final params = s.parent == null
        ? {'category': s.name}
        : {'category': s.parent!, 'subcategory': s.name};
    _search.clear();
    context.go(Uri(path: '/explore', queryParameters: params).toString());
  }

  @override
  Widget build(BuildContext context) {
    final profile = context.watch<AuthService>().profile;
    final t = Theme.of(context);
    final suggestions = _suggestions;
    final catNames = _categories.isEmpty
        ? fallbackCategories
        : _categories.map((c) => c.name).toList();
    final shownBookings = _bookings
        .where((b) => _filter == 'all' || b.status.value == _filter)
        .toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (profile?.location == null) ...[
          Card(
            color: brandOrange.withValues(alpha: 0.08),
            child: ListTile(
              leading: const Icon(Icons.location_on, color: brandOrange),
              title: const Text(
                'Location Required',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: const Text(
                'Set your service location to find providers near you.',
              ),
              trailing: FilledButton(
                onPressed: () => context.go('/profile'),
                child: const Text('Set'),
              ),
            ),
          ),
          const SizedBox(height: 16),
        ],
        // Hero
        Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: brandInk,
            borderRadius: BorderRadius.circular(28),
            gradient: LinearGradient(
              colors: [brandInk, Color.lerp(brandInk, brandOrange, 0.35)!],
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text.rich(
                const TextSpan(
                  children: [
                    TextSpan(text: 'Find the perfect '),
                    TextSpan(
                      text: 'service',
                      style: TextStyle(color: brandOrange),
                    ),
                    TextSpan(text: ' for your home.'),
                  ],
                ),
                style: t.textTheme.headlineMedium?.copyWith(
                  color: Colors.white,
                  fontWeight: FontWeight.w900,
                  height: 1.1,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                'Professional help is just a few taps away. Book verified experts for any task.',
                style: t.textTheme.bodyMedium?.copyWith(color: Colors.white70),
              ),
              const SizedBox(height: 20),
              TextField(
                controller: _search,
                style: const TextStyle(color: Colors.black),
                textInputAction: TextInputAction.search,
                onSubmitted: (v) {
                  if (suggestions.isNotEmpty) {
                    _openSuggestion(suggestions.first);
                  } else if (v.trim().isNotEmpty) {
                    context.go(
                      Uri(
                        path: '/explore',
                        queryParameters: {'q': v.trim()},
                      ).toString(),
                    );
                  }
                },
                decoration: const InputDecoration(
                  hintText: 'What do you need help with?',
                  prefixIcon: Icon(Icons.search),
                  fillColor: Colors.white,
                ),
              ),
              if (suggestions.isNotEmpty)
                Card(
                  margin: const EdgeInsets.only(top: 8),
                  child: Column(
                    children: [
                      for (final s in suggestions)
                        ListTile(
                          dense: true,
                          title: Text(
                            s.name,
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          subtitle: s.parent == null
                              ? null
                              : Text('in ${s.parent}'),
                          trailing: Pill(
                            s.parent == null ? 'CATEGORY' : 'SUBCATEGORY',
                          ),
                          onTap: () => _openSuggestion(s),
                        ),
                    ],
                  ),
                )
              else if (_search.text.trim().length >= 2)
                const Padding(
                  padding: EdgeInsets.only(top: 8),
                  child: Text(
                    'No categories or subcategories found.',
                    style: TextStyle(color: Colors.white70),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 24),
        SectionHeader(
          'Categories',
          action: 'View All',
          onAction: () => context.go('/explore'),
        ),
        GridView.count(
          crossAxisCount: 3,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 1,
          children: [
            for (final name in catNames)
              Card(
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => context.go(
                    Uri(
                      path: '/explore',
                      queryParameters: {'category': name},
                    ).toString(),
                  ),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      CircleAvatar(
                        radius: 24,
                        backgroundColor: brandOrange.withValues(alpha: 0.12),
                        child: Icon(categoryIcon(name), color: brandOrange),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        name,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 24),
        SectionHeader(
          'Popular Services',
          action: 'See More',
          onAction: () => context.go('/explore'),
        ),
        if (_loading)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: CircularProgressIndicator(),
            ),
          )
        else if (_templates.isEmpty)
          const EmptyState(icon: Icons.search_off, title: 'No services found')
        else
          for (final tpl in _templates) ...[
            TemplateCard(template: tpl),
            const SizedBox(height: 12),
          ],
        if (_bookings.isNotEmpty) ...[
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: Text(
                  'Recent Bookings',
                  style: t.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              DropdownButton<String>(
                value: _filter,
                underline: const SizedBox.shrink(),
                items: const [
                  DropdownMenuItem(value: 'all', child: Text('All Status')),
                  DropdownMenuItem(value: 'pending', child: Text('Pending')),
                  DropdownMenuItem(value: 'accepted', child: Text('Accepted')),
                  DropdownMenuItem(
                    value: 'completed',
                    child: Text('Completed'),
                  ),
                  DropdownMenuItem(
                    value: 'cancelled',
                    child: Text('Cancelled'),
                  ),
                ],
                onChanged: (v) => setState(() => _filter = v ?? 'all'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          for (final b in shownBookings) ...[
            BookingTile(booking: b),
            const SizedBox(height: 8),
          ],
        ],
        const SizedBox(height: 24),
      ],
    );
  }
}

/// Card for a service template, opens its details page.
class TemplateCard extends StatelessWidget {
  const TemplateCard({super.key, required this.template, this.rating = '4.8'});
  final ServiceTemplate template;
  final String rating;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push('/services/${template.id}'),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              CircleAvatar(
                radius: 26,
                backgroundColor: brandOrange.withValues(alpha: 0.12),
                child: Icon(
                  categoryIcon(template.category),
                  color: brandOrange,
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      (template.subCategory ?? template.category).toUpperCase(),
                      style: t.textTheme.labelSmall?.copyWith(
                        color: brandOrange,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      template.name,
                      style: t.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      template.description ??
                          'Professional ${template.name} services.',
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: t.textTheme.bodySmall,
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        const Icon(Icons.star, size: 14, color: Colors.amber),
                        Text(
                          ' $rating',
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                          ),
                        ),
                        const Spacer(),
                        Text('Starts at ', style: t.textTheme.bodySmall),
                        Text(
                          rupees(template.basePrice),
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            color: brandOrange,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Compact booking row used on the dashboard and My Bookings.
class BookingTile extends StatelessWidget {
  const BookingTile({
    super.key,
    required this.booking,
    this.showProvider = false,
  });
  final Booking booking;
  final bool showProvider;

  @override
  Widget build(BuildContext context) {
    final b = booking;
    final scheme = Theme.of(context).colorScheme;
    final (icon, color) = switch (b.status) {
      BookingStatus.completed => (Icons.check_circle_outline, Colors.green),
      BookingStatus.cancelled ||
      BookingStatus.rejected => (Icons.cancel_outlined, scheme.error),
      _ => (Icons.schedule, brandOrange),
    };
    return Card(
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        onTap: () => context.push('/bookings/${b.id}'),
        leading: CircleAvatar(
          backgroundColor: color.withValues(alpha: 0.12),
          child: Icon(icon, color: color),
        ),
        title: Text(
          b.title,
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        subtitle: Text(
          [
            '${formatDate(b.timestamp)} • ${formatTime(b.timestamp)}',
            if (showProvider)
              'Provider: ${b.status == BookingStatus.pending ? 'Matching...' : (b.providerName ?? 'Assigning...')}',
          ].join('\n'),
        ),
        isThreeLine: showProvider,
        trailing: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            StatusBadge(b.status),
            const SizedBox(height: 4),
            Text(
              rupees(b.totalAmount),
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ],
        ),
      ),
    );
  }
}
