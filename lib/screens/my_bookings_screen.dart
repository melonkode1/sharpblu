import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../models/booking.dart';
import '../services/auth_service.dart';
import '../services/db.dart';
import '../widgets/common.dart';
import 'customer_dashboard_screen.dart';

/// All bookings of the signed in customer (port of `MyBookings.tsx`).
class MyBookingsScreen extends StatefulWidget {
  const MyBookingsScreen({super.key});

  @override
  State<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends State<MyBookingsScreen> {
  String _filter = 'all';
  late final Stream<List<Booking>> _stream = Db.bookings
      .where('customerId', isEqualTo: context.read<AuthService>().profile!.uid)
      .orderBy('timestamp', descending: true)
      .snapshots()
      .map((s) => s.docs.map(Booking.fromDoc).toList());

  bool _matches(Booking b) => switch (_filter) {
    'active' =>
      BookingStatus.active.contains(b.status) ||
          b.status == BookingStatus.pending,
    'completed' => b.status == BookingStatus.completed,
    'cancelled' =>
      b.status == BookingStatus.rejected || b.status == BookingStatus.cancelled,
    _ => true,
  };

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return StreamBuilder<List<Booking>>(
      stream: _stream,
      builder: (context, snap) {
        if (!snap.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final list = snap.data!.where(_matches).toList();
        return ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              'My Bookings',
              style: t.textTheme.headlineSmall?.copyWith(
                fontWeight: FontWeight.w900,
              ),
            ),
            Text(
              'Track and manage all your service requests.',
              style: t.textTheme.bodyMedium?.copyWith(
                color: t.colorScheme.outline,
              ),
            ),
            const SizedBox(height: 12),
            SegmentedButton<String>(
              showSelectedIcon: false,
              segments: const [
                ButtonSegment(value: 'all', label: Text('All')),
                ButtonSegment(value: 'active', label: Text('Active')),
                ButtonSegment(value: 'completed', label: Text('Done')),
                ButtonSegment(value: 'cancelled', label: Text('Cancelled')),
              ],
              selected: {_filter},
              onSelectionChanged: (s) => setState(() => _filter = s.first),
            ),
            const SizedBox(height: 16),
            if (list.isEmpty)
              EmptyState(
                icon: Icons.error_outline,
                title: 'No bookings found',
                message: "You haven't made any bookings in this category yet.",
                action: FilledButton(
                  onPressed: () => context.go('/explore'),
                  child: const Text('Explore Services'),
                ),
              )
            else
              for (final b in list) ...[
                BookingTile(booking: b, showProvider: true),
                const SizedBox(height: 8),
              ],
          ],
        );
      },
    );
  }
}
