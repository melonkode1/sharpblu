import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/constants.dart';
import '../core/theme.dart';
import '../core/utils.dart';
import '../models/booking.dart';
import '../models/geo.dart';
import '../models/service.dart';
import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../services/booking_service.dart';
import '../services/db.dart';
import '../widgets/common.dart';
import '../widgets/location_form.dart';

/// Provider home: online toggle, stats, job requests, active jobs, history
/// and settings (port of `ProviderDashboard.tsx`).
class ProviderDashboardScreen extends StatefulWidget {
  const ProviderDashboardScreen({super.key});

  @override
  State<ProviderDashboardScreen> createState() =>
      _ProviderDashboardScreenState();
}

class _ProviderDashboardScreenState extends State<ProviderDashboardScreen> {
  final _subs = <StreamSubscription<Object?>>[];
  Timer? _timeoutTimer;
  List<ProviderService> _services = [];
  List<Booking> _mine = [];
  List<Booking> _open = [];
  int _lastOpenCount = 0;

  // History filters
  String _historyCat = 'all';
  DateTimeRange? _historyRange;

  @override
  void initState() {
    super.initState();
    final uid = context.read<AuthService>().profile!.uid;
    _subs.add(
      Db.services
          .where('providerId', isEqualTo: uid)
          .snapshots()
          .listen(
            (s) => setState(
              () => _services = s.docs.map(ProviderService.fromDoc).toList(),
            ),
          ),
    );
    _subs.add(
      Db.bookings
          .where('providerId', isEqualTo: uid)
          .orderBy('timestamp', descending: true)
          .snapshots()
          .listen(
            (s) => setState(() => _mine = s.docs.map(Booking.fromDoc).toList()),
          ),
    );
    _subs.add(
      Db.bookings
          .where('status', isEqualTo: 'pending')
          .where('providerId', isNull: true)
          .snapshots()
          .listen((s) {
            setState(() => _open = s.docs.map(Booking.fromDoc).toList());
            _alertNewJobs();
          }),
    );
    _timeoutTimer = Timer.periodic(
      const Duration(minutes: 1),
      (_) => BookingService.cancelStale(_open, notify: true),
    );
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    _timeoutTimer?.cancel();
    super.dispose();
  }

  UserProfile get _me => context.read<AuthService>().profile!;

  List<Booking> get _nearbyOpen {
    final me = context.read<AuthService>().profile;
    if (me == null || me.active == false) return const [];
    return _open.where((job) {
      if (job.rejectedBy.contains(me.uid)) return false;
      if (!_services.any((s) => s.category == job.category && s.active)) {
        return false;
      }
      final loc = me.location;
      if (loc == null) return true;
      return distanceKm(loc.lat, loc.lng, job.location.lat, job.location.lng) <=
          matchRadiusKm;
    }).toList();
  }

  List<Booking> get _direct =>
      _mine.where((b) => b.status == BookingStatus.pending).toList();
  List<Booking> get _active =>
      _mine.where((b) => BookingStatus.active.contains(b.status)).toList();
  List<Booking> get _completed =>
      _mine.where((b) => b.status == BookingStatus.completed).toList();

  void _alertNewJobs() {
    final n = _nearbyOpen.length;
    if (n > _lastOpenCount && mounted) {
      toast(context, 'New Nearby Job: ${_nearbyOpen.first.title}');
    }
    _lastOpenCount = n;
  }

  Future<void> _toggleOnline(bool active) async {
    try {
      final batch = Db.instance.batch();
      batch.update(Db.users.doc(_me.uid), {
        'active': active,
        if (!active) 'engaged': false,
      });
      final svc = await Db.services
          .where('providerId', isEqualTo: _me.uid)
          .get();
      for (final d in svc.docs) {
        batch.update(d.reference, {'active': active});
      }
      await batch.commit();
      if (mounted) {
        toast(context, 'Profile ${active ? 'activated' : 'deactivated'}!');
      }
    } catch (_) {
      if (mounted) {
        toast(context, 'Failed to update profile status', error: true);
      }
    }
  }

  Future<void> _act(Future<void> Function() f, String ok) async {
    try {
      await f();
      if (mounted) toast(context, ok);
    } catch (e) {
      if (mounted) toast(context, errorText(e), error: true);
    }
  }

  String _distanceTo(Booking b) {
    final loc = context.read<AuthService>().profile?.location;
    if (loc == null) return 'Distance unknown';
    return '${distanceKm(loc.lat, loc.lng, b.location.lat, b.location.lng).toStringAsFixed(1)} km away';
  }

  @override
  Widget build(BuildContext context) {
    final me = context.watch<AuthService>().profile!;
    final t = Theme.of(context);
    final earnings = _completed.fold<num>(0, (a, b) => a + b.totalAmount);
    final open = _nearbyOpen;

    return DefaultTabController(
      length: 4,
      child: NestedScrollView(
        headerSliverBuilder: (context, _) => [
          SliverPadding(
            padding: const EdgeInsets.all(16),
            sliver: SliverList.list(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Provider Dashboard',
                            style: t.textTheme.headlineSmall?.copyWith(
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Wrap(
                            spacing: 6,
                            children: [
                              Pill(
                                me.active == true ? 'ONLINE' : 'OFFLINE',
                                background: me.active == true
                                    ? Colors.green.shade100
                                    : null,
                                foreground: me.active == true
                                    ? Colors.green.shade800
                                    : null,
                              ),
                              if (me.engaged == true)
                                Pill(
                                  'BUSY / ENGAGED',
                                  background: t.colorScheme.errorContainer,
                                  foreground: t.colorScheme.onErrorContainer,
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                    Switch(value: me.active == true, onChanged: _toggleOnline),
                  ],
                ),
                const SizedBox(height: 12),
                if (me.location == null)
                  Card(
                    color: brandOrange.withValues(alpha: 0.08),
                    child: ListTile(
                      leading: const Icon(
                        Icons.location_on,
                        color: brandOrange,
                      ),
                      title: const Text(
                        'Business Location Missing',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                      subtitle: const Text(
                        'Set your business location to see jobs within your service radius.',
                      ),
                      trailing: FilledButton(
                        onPressed: () => context.go('/profile'),
                        child: const Text('Set'),
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
                GridView.count(
                  crossAxisCount: 2,
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: 1.6,
                  children: [
                    StatCard(
                      label: 'Total Earnings',
                      value: rupees(earnings),
                      icon: Icons.currency_rupee,
                    ),
                    StatCard(
                      label: 'Active Jobs',
                      value: '${_active.length}',
                      icon: Icons.work_outline,
                    ),
                    StatCard(
                      label: 'Pending Requests',
                      value: '${open.length + _direct.length}',
                      icon: Icons.schedule,
                    ),
                    StatCard(
                      label: 'Completed Jobs',
                      value: '${_completed.length}',
                      icon: Icons.check_circle_outline,
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                StatCard(
                  label: 'Total Services',
                  value: '${_services.where((s) => !s.deleted).length}',
                  icon: Icons.trending_up,
                  caption: 'Tap to manage your service listings',
                  onTap: () => context.go('/my-services'),
                ),
              ],
            ),
          ),
          SliverPersistentHeader(
            pinned: true,
            delegate: _TabBarDelegate(
              TabBar(
                isScrollable: true,
                tabAlignment: TabAlignment.start,
                tabs: [
                  Tab(text: 'Available (${open.length + _direct.length})'),
                  Tab(text: 'Active (${_active.length})'),
                  Tab(text: 'History (${_completed.length})'),
                  const Tab(text: 'Settings'),
                ],
              ),
              t.scaffoldBackgroundColor,
            ),
          ),
        ],
        body: TabBarView(
          children: [
            _availableTab(me, open),
            _activeTab(),
            _historyTab(),
            _settingsTab(me),
          ],
        ),
      ),
    );
  }

  Widget _jobCard(Booking b, {required bool direct}) {
    final t = Theme.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Pill(
                  b.category.toUpperCase(),
                  background: direct ? brandOrange : null,
                  foreground: direct ? Colors.white : null,
                ),
                const SizedBox(width: 8),
                Text(_distanceTo(b), style: t.textTheme.bodySmall),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              b.title,
              style: t.textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w800,
              ),
            ),
            Text(
              'Location: ${b.location.address.isEmpty ? 'Address not provided' : b.location.address}',
              style: t.textTheme.bodySmall,
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => _act(
                      () => BookingService.decline(b, _me),
                      direct
                          ? 'Request declined.'
                          : "Job hidden. You won't see this request again.",
                    ),
                    icon: const Icon(Icons.close),
                    label: Text(direct ? 'Decline' : 'Hide'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FilledButton(
                    onPressed: () => _act(
                      () => BookingService.accept(b, _me),
                      'Job accepted successfully!',
                    ),
                    child: const Text('Accept Job'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _availableTab(UserProfile me, List<Booking> open) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (me.active != true)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  const Icon(Icons.power_settings_new, size: 36),
                  const SizedBox(height: 8),
                  const Text(
                    'You are currently Offline',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  const Text(
                    'Go online to start receiving and accepting new job requests in your area.',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: () => _toggleOnline(true),
                    icon: const Icon(Icons.power),
                    label: const Text('Go Online'),
                  ),
                ],
              ),
            ),
          ),
        if (_direct.isNotEmpty) ...[
          const SectionHeader('Direct Requests (Assigned to You)'),
          for (final b in _direct) ...[
            _jobCard(b, direct: true),
            const SizedBox(height: 10),
          ],
        ],
        if (open.isNotEmpty) ...[
          const SectionHeader('Nearby Open Requests'),
          for (final b in open) ...[
            _jobCard(b, direct: false),
            const SizedBox(height: 10),
          ],
        ],
        if (open.isEmpty && _direct.isEmpty)
          const EmptyState(
            icon: Icons.inbox_outlined,
            title: 'No available jobs in your area matching your services.',
          ),
      ],
    );
  }

  Widget _activeTab() {
    if (_active.isEmpty) {
      return const EmptyState(
        icon: Icons.work_off_outlined,
        title: 'No active jobs currently.',
      );
    }
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        for (final b in _active) ...[
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: CircleAvatar(
                      child: Text((b.customerName ?? 'C')[0].toUpperCase()),
                    ),
                    title: Text(
                      b.title,
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                    subtitle: Text('Customer: ${b.customerName ?? '-'}'),
                    trailing: IconButton(
                      icon: const Icon(Icons.arrow_forward),
                      onPressed: () => context.push('/bookings/${b.id}'),
                    ),
                  ),
                  Row(
                    children: [
                      StatusBadge(b.status),
                      const Spacer(),
                      DropdownButton<BookingStatus>(
                        value: b.status,
                        underline: const SizedBox.shrink(),
                        items: [
                          for (final s in _nextStatuses(b.status))
                            DropdownMenuItem(value: s, child: Text(s.label)),
                        ],
                        onChanged: (s) {
                          if (s == null || s == b.status) return;
                          _act(
                            () => BookingService.updateStatus(b, s),
                            'Booking ${s.label.toLowerCase()} successfully!',
                          );
                        },
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }

  /// Moves allowed from the dashboard. Starting a job needs the OTP, so it
  /// can only be done from the booking page.
  List<BookingStatus> _nextStatuses(BookingStatus s) => switch (s) {
    BookingStatus.accepted => [
      s,
      BookingStatus.arrived,
      BookingStatus.cancelled,
    ],
    BookingStatus.arrived => [s, BookingStatus.cancelled],
    BookingStatus.inProgress => [
      s,
      BookingStatus.paymentPending,
      BookingStatus.completed,
    ],
    BookingStatus.paymentPending => [s, BookingStatus.completed],
    _ => [s],
  };

  Widget _historyTab() {
    final cats = _completed.map((b) => b.category).toSet().toList();
    final filtered = _completed.where((b) {
      if (_historyCat != 'all' && b.category != _historyCat) return false;
      final r = _historyRange;
      final ts = b.timestamp;
      if (r != null && ts != null) {
        if (ts.isBefore(r.start) ||
            ts.isAfter(r.end.add(const Duration(days: 1)))) {
          return false;
        }
      }
      return true;
    }).toList();
    final hasFilter = _historyCat != 'all' || _historyRange != null;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: LabeledDropdown<String>(
                label: 'Category',
                value: _historyCat,
                items: [
                  ('all', 'All Categories'),
                  for (final c in cats) (c, c),
                ],
                onChanged: (v) => setState(() => _historyCat = v ?? 'all'),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.outlined(
              tooltip: 'Date range',
              icon: const Icon(Icons.date_range),
              onPressed: () async {
                final r = await showDateRangePicker(
                  context: context,
                  firstDate: DateTime(2024),
                  lastDate: DateTime.now().add(const Duration(days: 1)),
                  initialDateRange: _historyRange,
                );
                if (r != null) setState(() => _historyRange = r);
              },
            ),
            if (hasFilter)
              IconButton(
                tooltip: 'Clear filters',
                icon: const Icon(Icons.close),
                onPressed: () => setState(() {
                  _historyCat = 'all';
                  _historyRange = null;
                }),
              ),
          ],
        ),
        if (_historyRange != null)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(
              '${formatDate(_historyRange!.start)} – ${formatDate(_historyRange!.end)}',
            ),
          ),
        const SizedBox(height: 12),
        if (filtered.isEmpty)
          EmptyState(
            icon: Icons.history,
            title: _completed.isEmpty
                ? 'No completed jobs yet.'
                : 'No jobs match your filters.',
          )
        else
          for (final b in filtered) ...[
            Card(
              child: ListTile(
                onTap: () => context.push('/bookings/${b.id}'),
                leading: const CircleAvatar(child: Icon(Icons.check)),
                title: Text(
                  b.title,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                subtitle: Text(
                  '${b.category} • ${b.customerName ?? ''}\n${formatDate(b.timestamp)}',
                ),
                isThreeLine: true,
                trailing: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      rupees(b.totalAmount),
                      style: const TextStyle(fontWeight: FontWeight.w900),
                    ),
                    Pill(
                      'PAID',
                      background: Colors.green.shade100,
                      foreground: Colors.green.shade800,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
      ],
    );
  }

  Widget _settingsTab(UserProfile me) {
    GeoPoint2? edited = me.location;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          child: SwitchListTile(
            value: me.active == true,
            onChanged: _toggleOnline,
            title: Text(
              me.active == true ? 'Currently Active' : 'Currently Inactive',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            subtitle: Text(
              me.active == true
                  ? 'You are visible to customers and can accept jobs.'
                  : "You are hidden from customers and won't see new jobs.",
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: StatefulBuilder(
              builder: (context, setLocal) => Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Business Location',
                    style: Theme.of(context).textTheme.titleMedium
                        ?.copyWith(fontWeight: FontWeight.w800),
                  ),
                  const Text(
                    'Set your primary location to calculate job distances.',
                  ),
                  const SizedBox(height: 12),
                  LocationFields(
                    initial: me.location,
                    addressLabel: 'Business Address',
                    onChanged: (g) => edited = g,
                  ),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: () {
                      final g = edited;
                      if (g == null) {
                        toast(
                          context,
                          'Enter a valid latitude and longitude',
                          error: true,
                        );
                        return;
                      }
                      _act(
                        () => Db.users.doc(me.uid).update({
                          'location': g.toMap(),
                        }),
                        'Location updated successfully!',
                      );
                    },
                    child: const Text('Save Location'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _TabBarDelegate extends SliverPersistentHeaderDelegate {
  _TabBarDelegate(this.tabBar, this.color);
  final TabBar tabBar;
  final Color color;

  @override
  double get minExtent => tabBar.preferredSize.height;
  @override
  double get maxExtent => tabBar.preferredSize.height;

  @override
  Widget build(
    BuildContext context,
    double shrinkOffset,
    bool overlapsContent,
  ) => ColoredBox(color: color, child: tabBar);

  @override
  bool shouldRebuild(covariant _TabBarDelegate old) => old.tabBar != tabBar;
}
