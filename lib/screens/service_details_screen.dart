import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/constants.dart';
import '../core/theme.dart';
import '../core/utils.dart';
import '../models/geo.dart';
import '../models/service.dart';
import '../services/auth_service.dart';
import '../services/booking_service.dart';
import '../services/db.dart';
import '../services/location_service.dart';
import '../widgets/common.dart';

/// Service info, price breakup and booking (port of `ServiceDetails.tsx`).
class ServiceDetailsScreen extends StatefulWidget {
  const ServiceDetailsScreen({super.key, required this.templateId});
  final String templateId;

  @override
  State<ServiceDetailsScreen> createState() => _ServiceDetailsScreenState();
}

class _ServiceDetailsScreenState extends State<ServiceDetailsScreen> {
  ServiceTemplate? _template;
  bool _loading = true;
  bool _busy = false;
  final _address = TextEditingController();
  GeoPoint2? _point;

  @override
  void initState() {
    super.initState();
    final loc = context.read<AuthService>().profile?.location;
    if (loc != null) {
      _point = loc;
      _address.text = loc.address;
    }
    _load();
  }

  Future<void> _load() async {
    try {
      final snap = await Db.templates.doc(widget.templateId).get();
      if (!mounted) return;
      if (!snap.exists) {
        toast(context, 'Service not found', error: true);
        context.go('/explore');
        return;
      }
      setState(() => _template = ServiceTemplate.fromDoc(snap));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  num get _visiting => _template?.baseVisitingCharge ?? defaultVisitingCharge;
  num get _total => (_template?.basePrice ?? 0) + _visiting;

  Future<void> _useGps() async {
    final loc = await context.read<LocationService>().refresh();
    if (!mounted) return;
    if (loc == null) {
      toast(
        context,
        'Could not get GPS location. Please enter your address manually.',
        error: true,
      );
      return;
    }
    setState(() {
      _point = loc.copyWith(address: 'Current GPS Location');
      _address.text = 'Current GPS Location';
    });
    toast(context, 'Location fetched from GPS!');
  }

  Future<void> _book() async {
    final tpl = _template!;
    final customer = context.read<AuthService>().profile!;
    final locSvc = context.read<LocationService>();
    setState(() => _busy = true);
    try {
      final fresh = await locSvc.refresh();
      final base = _point ?? fresh;
      if (base == null) {
        throw BookingException('Please set your service location first.');
      }
      final near = fresh ?? base;
      final match = await BookingService.findNearestProvider(
        serviceName: tpl.name,
        near: near,
      );
      if (!mounted) return;
      final ok = await _confirmDialog(match);
      if (ok != true || !mounted) return;
      final id = await BookingService.createBooking(
        customer: customer,
        provider: match,
        serviceName: tpl.name,
        category: tpl.category,
        subCategory: tpl.subCategory,
        location: GeoPoint2(
          lat: near.lat,
          lng: near.lng,
          address: _address.text.trim(),
        ),
        totalAmount: _total,
      );
      if (!mounted) return;
      toast(context, 'Professional assigned! ETA: ${match.eta} mins');
      context.pushReplacement('/bookings/$id');
    } catch (e) {
      if (mounted) toast(context, errorText(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<bool?> _confirmDialog(MatchedProvider m) => showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: const Text('Professional Found!'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text("We've found a professional nearby who can help you."),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: _InfoTile(
                  icon: Icons.navigation_outlined,
                  label: 'Distance',
                  value: '${m.distanceKm.toStringAsFixed(1)} km away',
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _InfoTile(
                  icon: Icons.schedule,
                  label: 'Est. Arrival',
                  value: '${m.eta} mins',
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ListTile(
            contentPadding: EdgeInsets.zero,
            leading: CircleAvatar(child: Text(m.profile.initial)),
            title: Text(
              m.profile.name ?? 'Verified Professional',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            subtitle: const Text('⭐ 4.9 Rating'),
          ),
        ],
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(ctx, true),
          child: const Text('Confirm Booking'),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final tpl = _template;
    return Scaffold(
      appBar: AppBar(title: const Text('Service Details')),
      body: _loading || tpl == null
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Wrap(
                  spacing: 8,
                  children: [
                    Pill(
                      tpl.category.toUpperCase(),
                      background: brandOrange.withValues(alpha: 0.12),
                      foreground: brandOrange,
                    ),
                    if (tpl.subCategory != null)
                      Pill(tpl.subCategory!.toUpperCase()),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  tpl.name,
                  style: t.textTheme.headlineMedium?.copyWith(
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 8),
                const Row(
                  children: [
                    Icon(Icons.star, color: Colors.amber, size: 18),
                    Text(
                      ' 4.9 ',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                    Text('(120+ reviews)'),
                    SizedBox(width: 16),
                    Icon(Icons.schedule, size: 18),
                    Text(' 45-60 mins'),
                  ],
                ),
                const SizedBox(height: 20),
                Text(
                  'About this service',
                  style: t.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  tpl.description ??
                      'Get professional ${tpl.name} services at your doorstep. Our verified experts ensure high-quality work with guaranteed satisfaction.',
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 16,
                  runSpacing: 8,
                  children: [
                    for (final f in const [
                      'Verified Professionals',
                      'Transparent Pricing',
                      'Quality Guaranteed',
                      '24/7 Support',
                    ])
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.check_circle,
                            color: brandOrange,
                            size: 18,
                          ),
                          const SizedBox(width: 6),
                          Text(f),
                        ],
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                Card(
                  color: brandOrange.withValues(alpha: 0.06),
                  child: const ListTile(
                    leading: Icon(
                      Icons.verified_user_outlined,
                      color: brandOrange,
                    ),
                    title: Text(
                      'Service Guarantee',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(
                      "If you're not satisfied with the work, we'll make it right at no extra cost.",
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          'Booking Summary',
                          style: t.textTheme.titleLarge?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 12),
                        _row('Base Price', rupees(tpl.basePrice)),
                        _row('Visiting Charge', rupees(_visiting)),
                        const Divider(height: 24),
                        _row('Total Amount', rupees(_total), bold: true),
                        const SizedBox(height: 16),
                        Row(
                          children: [
                            const Expanded(
                              child: Text(
                                'Service Location',
                                style: TextStyle(fontWeight: FontWeight.w700),
                              ),
                            ),
                            TextButton.icon(
                              onPressed:
                                  context.watch<LocationService>().locating
                                  ? null
                                  : _useGps,
                              icon: const Icon(Icons.my_location, size: 16),
                              label: const Text('Use GPS'),
                            ),
                          ],
                        ),
                        TextField(
                          controller: _address,
                          onChanged: (_) => setState(() {}),
                          decoration: const InputDecoration(
                            hintText: 'Enter service address',
                            prefixIcon: Icon(Icons.location_on_outlined),
                          ),
                        ),
                        const SizedBox(height: 12),
                        Text(
                          'By booking, you agree to our terms. A professional will be assigned within ${matchRadiusKm.toInt()} km of your location.',
                          style: t.textTheme.bodySmall?.copyWith(
                            color: t.colorScheme.outline,
                          ),
                        ),
                        const SizedBox(height: 16),
                        FilledButton.icon(
                          onPressed: _busy || _address.text.trim().isEmpty
                              ? null
                              : _book,
                          icon: _busy
                              ? const SizedBox.square(
                                  dimension: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Icon(Icons.bolt),
                          label: Text(
                            _busy
                                ? 'Finding Professional...'
                                : 'Confirm Booking',
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 24),
              ],
            ),
    );
  }

  Widget _row(String label, String value, {bool bold = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(fontWeight: bold ? FontWeight.w800 : null),
          ),
        ),
        Text(
          value,
          style: TextStyle(
            fontWeight: FontWeight.w800,
            fontSize: bold ? 20 : null,
            color: bold ? brandOrange : null,
          ),
        ),
      ],
    ),
  );
}

class _InfoTile extends StatelessWidget {
  const _InfoTile({
    required this.icon,
    required this.label,
    required this.value,
  });
  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: Theme.of(context).colorScheme.surfaceContainerHighest
          .withValues(alpha: 0.5),
      borderRadius: BorderRadius.circular(14),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: Theme.of(context).textTheme.labelSmall),
        const SizedBox(height: 4),
        Row(
          children: [
            Icon(icon, size: 16, color: brandOrange),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                value,
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      ],
    ),
  );
}
