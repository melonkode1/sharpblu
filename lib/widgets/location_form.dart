import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../models/geo.dart';
import '../services/location_service.dart';
import 'common.dart';

/// Address + latitude/longitude fields with a "Fetch GPS" button.
class LocationFields extends StatefulWidget {
  const LocationFields({
    super.key,
    required this.initial,
    required this.onChanged,
    this.addressLabel = 'Service Address',
  });

  final GeoPoint2? initial;
  final ValueChanged<GeoPoint2?> onChanged;
  final String addressLabel;

  @override
  State<LocationFields> createState() => _LocationFieldsState();
}

class _LocationFieldsState extends State<LocationFields> {
  late final _address = TextEditingController(
    text: widget.initial?.address ?? '',
  );
  late final _lat = TextEditingController(
    text: widget.initial?.lat.toString() ?? '',
  );
  late final _lng = TextEditingController(
    text: widget.initial?.lng.toString() ?? '',
  );

  @override
  void dispose() {
    _address.dispose();
    _lat.dispose();
    _lng.dispose();
    super.dispose();
  }

  void _emit() {
    final lat = double.tryParse(_lat.text.trim());
    final lng = double.tryParse(_lng.text.trim());
    widget.onChanged(
      lat == null || lng == null
          ? null
          : GeoPoint2(lat: lat, lng: lng, address: _address.text.trim()),
    );
  }

  Future<void> _gps() async {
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
    _lat.text = loc.lat.toStringAsFixed(6);
    _lng.text = loc.lng.toStringAsFixed(6);
    if (_address.text.trim().isEmpty) _address.text = 'Current GPS Location';
    _emit();
    toast(context, 'Location fetched from GPS!');
  }

  @override
  Widget build(BuildContext context) {
    final locating = context.watch<LocationService>().locating;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            const Expanded(
              child: Text(
                'Location Settings',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
            OutlinedButton.icon(
              onPressed: locating ? null : _gps,
              icon: const Icon(Icons.my_location, size: 16),
              label: Text(locating ? 'Locating...' : 'Fetch GPS'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        TextField(
          controller: _address,
          onChanged: (_) => _emit(),
          decoration: InputDecoration(
            labelText: widget.addressLabel,
            hintText: '123 Street Name, City',
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _lat,
                onChanged: (_) => _emit(),
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                  signed: true,
                ),
                decoration: const InputDecoration(labelText: 'Latitude'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: TextField(
                controller: _lng,
                onChanged: (_) => _emit(),
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                  signed: true,
                ),
                decoration: const InputDecoration(labelText: 'Longitude'),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
