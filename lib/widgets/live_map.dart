import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../core/theme.dart';
import '../models/geo.dart';

/// OpenStreetMap view with the service address, the customer's live position
/// and the provider's live position (port of `LiveMap.tsx`).
class LiveMap extends StatefulWidget {
  const LiveMap({
    super.key,
    required this.destination,
    this.provider,
    this.customerLive,
    this.height = 320,
  });

  final GeoPoint2 destination;
  final GeoPoint2? provider;
  final GeoPoint2? customerLive;
  final double height;

  @override
  State<LiveMap> createState() => _LiveMapState();
}

class _LiveMapState extends State<LiveMap> {
  final _controller = MapController();
  bool _ready = false;

  LatLng _ll(GeoPoint2 p) => LatLng(p.lat, p.lng);

  List<LatLng> get _points => [
    if (widget.provider != null) _ll(widget.provider!),
    if (widget.customerLive != null) _ll(widget.customerLive!),
    _ll(widget.destination),
  ];

  void _fit() {
    if (!_ready) return;
    final pts = _points;
    if (pts.length == 1) {
      _controller.move(pts.first, 15);
    } else {
      _controller.fitCamera(
        CameraFit.coordinates(
          coordinates: pts,
          padding: const EdgeInsets.all(48),
          maxZoom: 15,
        ),
      );
    }
  }

  @override
  void didUpdateWidget(covariant LiveMap old) {
    super.didUpdateWidget(old);
    WidgetsBinding.instance.addPostFrameCallback((_) => _fit());
  }

  Marker _marker(GeoPoint2 p, IconData icon, Color color) => Marker(
    point: _ll(p),
    width: 36,
    height: 36,
    child: Container(
      decoration: BoxDecoration(
        color: Colors.white,
        shape: BoxShape.circle,
        border: Border.all(color: color, width: 2),
        boxShadow: const [BoxShadow(blurRadius: 6, color: Colors.black26)],
      ),
      child: Icon(icon, size: 20, color: color),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final target = widget.customerLive ?? widget.destination;
    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: SizedBox(
        height: widget.height,
        child: FlutterMap(
          mapController: _controller,
          options: MapOptions(
            initialCenter: _ll(widget.provider ?? widget.destination),
            initialZoom: 13,
            onMapReady: () {
              _ready = true;
              _fit();
            },
          ),
          children: [
            TileLayer(
              urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
              userAgentPackageName: 'com.sanket.sanket_home_service',
            ),
            if (widget.provider != null)
              PolylineLayer(
                polylines: [
                  Polyline(
                    points: [_ll(widget.provider!), _ll(target)],
                    color: brandOrange.withValues(alpha: 0.7),
                    strokeWidth: 4,
                    pattern: StrokePattern.dashed(segments: const [10, 10]),
                  ),
                ],
              ),
            MarkerLayer(
              markers: [
                _marker(widget.destination, Icons.location_on, brandOrange),
                if (widget.customerLive != null)
                  _marker(widget.customerLive!, Icons.person, brandOrange),
                if (widget.provider != null)
                  _marker(widget.provider!, Icons.navigation, brandInk),
              ],
            ),
            SimpleAttributionLayer.singleLink(
              text: '© OpenStreetMap contributors',
            ),
          ],
        ),
      ),
    );
  }
}
