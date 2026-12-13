import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../core/utils.dart';
import '../models/booking.dart';
import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../services/booking_service.dart';
import '../services/db.dart';
import '../services/location_service.dart';
import '../widgets/common.dart';
import '../widgets/live_map.dart';

/// Live booking view for customers, providers and admins: tracking map,
/// OTP, provider actions and status timeline (port of `BookingDetails.tsx`).
class BookingDetailsScreen extends StatefulWidget {
  const BookingDetailsScreen({super.key, required this.bookingId});
  final String bookingId;

  @override
  State<BookingDetailsScreen> createState() => _BookingDetailsScreenState();
}

class _BookingDetailsScreenState extends State<BookingDetailsScreen> {
  StreamSubscription<Object?>? _sub;
  Timer? _liveTimer;
  Timer? _reassignTimer;
  Booking? _booking;
  bool _loading = true;
  bool _busy = false;

  UserProfile get _me => context.read<AuthService>().profile!;

  @override
  void initState() {
    super.initState();
    _sub = Db.bookings.doc(widget.bookingId).snapshots().listen((snap) {
      if (!mounted) return;
      if (!snap.exists) {
        toast(context, 'Booking not found.', error: true);
        context.go('/');
        return;
      }
      final b = Booking.fromDoc(snap);
      final me = _me;
      if (b.customerId != me.uid &&
          b.providerId != me.uid &&
          me.role != UserRole.admin &&
          !(me.role == UserRole.provider &&
              b.status == BookingStatus.pending)) {
        toast(
          context,
          'You do not have permission to view this booking.',
          error: true,
        );
        context.go('/');
        return;
      }
      final prev = _booking;
      setState(() {
        _booking = b;
        _loading = false;
      });
      _syncLiveTracking(prev, b);
      _maybeReassign(b);
    }, onError: (_) => setState(() => _loading = false));
  }

  /// While the job is active, push this device's GPS position every 5 s.
  void _syncLiveTracking(Booking? prev, Booking b) {
    final active = BookingStatus.tracking.contains(b.status);
    if (prev != null &&
        prev.status == b.status &&
        (_liveTimer != null) == active) {
      return;
    }
    _liveTimer?.cancel();
    _liveTimer = null;
    if (!active) return;
    final role = _me.role;
    if (role != UserRole.provider && role != UserRole.customer) return;
    Future<void> push() async {
      final loc = await context.read<LocationService>().refresh();
      final current = _booking;
      if (loc != null && current != null) {
        try {
          await BookingService.pushLiveLocation(current, role!, loc);
        } catch (_) {}
      }
    }

    push();
    _liveTimer = Timer.periodic(const Duration(seconds: 5), (_) => push());
  }

  /// When a provider declined, the customer's app looks for the next one.
  void _maybeReassign(Booking b) {
    _reassignTimer?.cancel();
    if (_me.role != UserRole.customer ||
        b.status != BookingStatus.pending ||
        b.providerId != null) {
      return;
    }
    _reassignTimer = Timer(const Duration(seconds: 2), () async {
      final found = await BookingService.reassign(b);
      if (!mounted) return;
      toast(
        context,
        found
            ? 'Professional found! Assigning...'
            : 'Looking for professionals nearby...',
      );
    });
  }

  @override
  void dispose() {
    _sub?.cancel();
    _liveTimer?.cancel();
    _reassignTimer?.cancel();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, String success) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted) toast(context, success);
    } catch (e) {
      if (mounted) toast(context, errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _setStatus(BookingStatus s) async {
    final b = _booking!;
    if (s == BookingStatus.inProgress && !b.otpVerified) return _askOtp();
    if (s == BookingStatus.accepted) {
      return _run(
        () => BookingService.accept(b, _me),
        'Booking accepted successfully!',
      );
    }
    if (s == BookingStatus.rejected) {
      return _run(() => BookingService.decline(b, _me), 'Request declined.');
    }
    await _run(
      () => BookingService.updateStatus(b, s),
      'Booking ${s.label.toLowerCase()} successfully!',
    );
  }

  Future<void> _askOtp() async {
    final ctrl = TextEditingController();
    final code = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Verify Service OTP'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Ask the customer for the 4-digit OTP to start the service.',
            ),
            const SizedBox(height: 16),
            TextField(
              controller: ctrl,
              autofocus: true,
              maxLength: 4,
              keyboardType: TextInputType.number,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 28,
                letterSpacing: 16,
                fontWeight: FontWeight.w900,
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Verify & Start'),
          ),
        ],
      ),
    );
    ctrl.dispose();
    if (code == null || code.length != 4) return;
    await _run(
      () => BookingService.verifyOtpAndStart(_booking!, code),
      'OTP Verified! Service started.',
    );
  }

  Future<void> _bookAgain() async {
    setState(() => _busy = true);
    try {
      final id = await BookingService.bookAgain(_booking!, _me);
      if (!mounted) return;
      toast(
        context,
        'Repeat service request sent! We are finding professionals near you.',
      );
      context.pushReplacement('/bookings/$id');
    } catch (e) {
      if (mounted) {
        toast(context, 'Failed to create repeat booking', error: true);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final b = _booking;
    return Scaffold(
      appBar: AppBar(title: const Text('Booking')),
      body: _loading || b == null
          ? const Center(child: CircularProgressIndicator())
          : _body(context, b),
    );
  }

  Widget _body(BuildContext context, Booking b) {
    final t = Theme.of(context);
    final me = context.watch<AuthService>().profile!;
    final isCustomer = me.role == UserRole.customer;
    final isProvider = me.role == UserRole.provider;
    final target = b.customerLiveLocation ?? b.location;
    final providerDist = b.providerLocation == null
        ? null
        : distanceKm(
            target.lat,
            target.lng,
            b.providerLocation!.lat,
            b.providerLocation!.lng,
          );

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    b.title,
                    style: t.textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  Text(
                    'Booking ID: ${b.id}',
                    style: t.textTheme.bodySmall?.copyWith(
                      color: t.colorScheme.outline,
                    ),
                  ),
                ],
              ),
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                StatusBadge(b.status),
                if (b.isPaid) ...[
                  const SizedBox(height: 4),
                  Pill(
                    'PAID',
                    background: Colors.green.shade100,
                    foreground: Colors.green.shade800,
                  ),
                ],
              ],
            ),
          ],
        ),
        const SizedBox(height: 16),
        if (BookingStatus.tracking.contains(b.status)) ...[
          Row(
            children: [
              const Icon(Icons.navigation, color: brandOrange, size: 18),
              const SizedBox(width: 6),
              Text(
                'Live Tracking',
                style: t.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Stack(
            children: [
              LiveMap(
                destination: b.location,
                provider: b.providerLocation,
                customerLive: b.customerLiveLocation,
              ),
              if (providerDist != null)
                Positioned(
                  left: 12,
                  right: 12,
                  bottom: 24,
                  child: Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Row(
                        children: [
                          const CircleAvatar(
                            backgroundColor: brandOrange,
                            child: Icon(Icons.navigation, color: Colors.white),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'ESTIMATED ARRIVAL',
                                  style: t.textTheme.labelSmall,
                                ),
                                Text(
                                  '${etaMinutes(providerDist)} mins',
                                  style: t.textTheme.titleLarge?.copyWith(
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text('DISTANCE', style: t.textTheme.labelSmall),
                              Text(
                                '${providerDist.toStringAsFixed(1)} km',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 16),
        ],
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Service Details',
                  style: t.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 12),
                _kv(
                  Icons.calendar_today_outlined,
                  'Date',
                  formatDate(b.timestamp),
                ),
                _kv(Icons.schedule, 'Time', formatTime(b.timestamp)),
                _kv(
                  Icons.work_outline,
                  'Provider',
                  isCustomer && b.status == BookingStatus.pending
                      ? 'Matching with Professional...'
                      : (b.providerName ?? 'Assigning...'),
                ),
                _kv(Icons.person_outline, 'Customer', b.customerName ?? '-'),
                _kv(
                  Icons.location_on_outlined,
                  'Address',
                  b.location.address.isEmpty ? '-' : b.location.address,
                ),
                const Divider(height: 24),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Total Amount',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    Text(
                      rupees(b.totalAmount),
                      style: t.textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.w900,
                        color: brandOrange,
                      ),
                    ),
                  ],
                ),
                Text(
                  b.isPaid ? 'Paid' : 'Payment pending',
                  style: t.textTheme.bodySmall,
                ),
              ],
            ),
          ),
        ),
        if (isProvider &&
            b.status == BookingStatus.pending &&
            me.location != null) ...[
          const SizedBox(height: 12),
          Builder(
            builder: (_) {
              final d = distanceKm(
                b.location.lat,
                b.location.lng,
                me.location!.lat,
                me.location!.lng,
              );
              return Card(
                child: ListTile(
                  leading: const Icon(
                    Icons.navigation_outlined,
                    color: brandOrange,
                  ),
                  title: Text('${d.toStringAsFixed(1)} km to customer'),
                  subtitle: Text('~${(d * 4).ceil()} mins travel'),
                ),
              );
            },
          ),
        ],
        if (isCustomer &&
            b.otp != null &&
            !b.otpVerified &&
            b.status != BookingStatus.cancelled &&
            b.status != BookingStatus.rejected) ...[
          const SizedBox(height: 12),
          Card(
            color: brandOrange.withValues(alpha: 0.08),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  const Icon(Icons.lock_outline, color: brandOrange),
                  const SizedBox(width: 12),
                  const Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Service OTP',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                        Text(
                          'Share this with the provider to start service',
                          style: TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                  Text(
                    b.otp!,
                    style: t.textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.w900,
                      letterSpacing: 6,
                      color: brandOrange,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
        if (isProvider &&
            (b.providerId == me.uid || b.providerId == null) &&
            !{
              BookingStatus.completed,
              BookingStatus.rejected,
              BookingStatus.cancelled,
            }.contains(b.status)) ...[
          const SizedBox(height: 12),
          _providerActions(b),
        ],
        const SizedBox(height: 12),
        _timeline(context, b),
        if (isCustomer &&
            (b.status == BookingStatus.completed ||
                b.status == BookingStatus.rejected)) ...[
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Book Again?',
                    style: t.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const Text(
                    'Need this service again? Send a new request to professionals near you.',
                  ),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: _busy ? null : _bookAgain,
                    icon: const Icon(Icons.refresh),
                    label: Text(_busy ? 'Re-booking...' : 'Book Service Again'),
                  ),
                ],
              ),
            ),
          ),
        ],
        const SizedBox(height: 12),
        Card(
          child: ListTile(
            leading: const Icon(Icons.help_outline),
            title: const Text(
              'Need Help?',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            subtitle: const Text(
              'If you have any issues with this booking, contact our support team.',
            ),
            trailing: OutlinedButton(
              onPressed: () {},
              child: const Text('Support'),
            ),
          ),
        ),
        const SizedBox(height: 24),
      ],
    );
  }

  Widget _kv(IconData icon, String k, String v) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 16, color: Theme.of(context).colorScheme.outline),
        const SizedBox(width: 8),
        SizedBox(
          width: 80,
          child: Text(
            k,
            style: TextStyle(color: Theme.of(context).colorScheme.outline),
          ),
        ),
        Expanded(
          child: Text(v, style: const TextStyle(fontWeight: FontWeight.w700)),
        ),
      ],
    ),
  );

  Widget _providerActions(Booking b) {
    final buttons = <Widget>[
      if (b.status == BookingStatus.pending) ...[
        Expanded(
          child: OutlinedButton.icon(
            onPressed: _busy ? null : () => _setStatus(BookingStatus.rejected),
            icon: const Icon(Icons.close),
            label: const Text('Decline'),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: FilledButton.icon(
            onPressed: _busy ? null : () => _setStatus(BookingStatus.accepted),
            icon: const Icon(Icons.check),
            label: const Text('Accept'),
          ),
        ),
      ],
      if (b.status == BookingStatus.accepted)
        _wide(Icons.location_on, 'I Have Arrived', BookingStatus.arrived),
      if (b.status == BookingStatus.arrived)
        _wide(
          Icons.play_circle_outline,
          'Start Service (OTP)',
          BookingStatus.inProgress,
        ),
      if (b.status == BookingStatus.inProgress)
        _wide(
          Icons.payments_outlined,
          'Request Payment',
          BookingStatus.paymentPending,
        ),
      if (b.status == BookingStatus.paymentPending)
        _wide(
          Icons.check_circle_outline,
          'Payment Received - Complete',
          BookingStatus.completed,
        ),
    ];
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'MANAGE BOOKING',
              style: Theme.of(context).textTheme.labelSmall
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 12),
            Row(children: buttons),
          ],
        ),
      ),
    );
  }

  Widget _wide(IconData icon, String label, BookingStatus s) => Expanded(
    child: FilledButton.icon(
      onPressed: _busy ? null : () => _setStatus(s),
      icon: Icon(icon),
      label: Text(label),
    ),
  );

  Widget _timeline(BuildContext context, Booking b) {
    final s = b.status;
    bool reached(Set<BookingStatus> set) => set.contains(s);
    const afterAccept = {
      BookingStatus.accepted,
      BookingStatus.arrived,
      BookingStatus.inProgress,
      BookingStatus.paymentPending,
      BookingStatus.completed,
    };
    const afterArrive = {
      BookingStatus.arrived,
      BookingStatus.inProgress,
      BookingStatus.paymentPending,
      BookingStatus.completed,
    };
    const afterStart = {
      BookingStatus.inProgress,
      BookingStatus.paymentPending,
      BookingStatus.completed,
    };
    const afterPay = {BookingStatus.paymentPending, BookingStatus.completed};

    final steps = <(String, String, bool)>[
      ('Booking Created', formatDate(b.timestamp), true),
      if (s == BookingStatus.cancelled)
        (
          'Booking Cancelled',
          b.cancellationReason ?? 'The booking was cancelled.',
          true,
        )
      else if (s == BookingStatus.rejected)
        (
          'Request Declined',
          b.cancellationReason ?? 'No professionals available.',
          true,
        )
      else ...[
        (
          'Provider Accepted',
          s == BookingStatus.pending
              ? 'Waiting for response...'
              : 'Provider is ready',
          reached(afterAccept),
        ),
        (
          'Provider Arrived',
          s == BookingStatus.arrived
              ? 'Provider is at your location'
              : (reached(afterArrive)
                    ? 'Provider arrived'
                    : 'Awaiting arrival'),
          reached(afterArrive),
        ),
        (
          'Service In Progress',
          s == BookingStatus.inProgress
              ? 'Work is currently being done'
              : (reached(afterStart)
                    ? 'Work was completed'
                    : 'Not started yet'),
          reached(afterStart),
        ),
        (
          'Payment Requested',
          s == BookingStatus.paymentPending
              ? 'Provider is waiting for payment'
              : (s == BookingStatus.completed
                    ? 'Payment was processed'
                    : 'Pending completion'),
          reached(afterPay),
        ),
        (
          'Service Completed',
          s == BookingStatus.completed
              ? 'Service finalized and closed'
              : 'Awaiting completion',
          s == BookingStatus.completed,
        ),
      ],
    ];
    final scheme = Theme.of(context).colorScheme;
    final failed = s == BookingStatus.cancelled || s == BookingStatus.rejected;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Status Timeline',
              style: Theme.of(context).textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 12),
            for (var i = 0; i < steps.length; i++)
              IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Column(
                      children: [
                        Container(
                          width: 14,
                          height: 14,
                          margin: const EdgeInsets.only(top: 3),
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: !steps[i].$3
                                ? scheme.surfaceContainerHighest
                                : (failed && i == steps.length - 1
                                      ? scheme.error
                                      : brandOrange),
                          ),
                        ),
                        if (i < steps.length - 1)
                          Expanded(
                            child: Container(
                              width: 2,
                              color: scheme.outlineVariant,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: 16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              steps[i].$1,
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: steps[i].$3 ? null : scheme.outline,
                              ),
                            ),
                            Text(
                              steps[i].$2,
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}
