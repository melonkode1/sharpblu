import 'package:flutter_test/flutter_test.dart';
import 'package:sanket_home_service/core/utils.dart';
import 'package:sanket_home_service/models/booking.dart';
import 'package:sanket_home_service/models/geo.dart';
import 'package:sanket_home_service/services/auth_service.dart';

void main() {
  group('distanceKm', () {
    test('is zero for the same point', () {
      expect(distanceKm(28.6, 77.2, 28.6, 77.2), 0);
    });

    test('Delhi to Mumbai is about 1150 km', () {
      final d = distanceKm(28.6139, 77.2090, 19.0760, 72.8777);
      expect(d, closeTo(1150, 15));
    });
  });

  test('etaMinutes uses 4 min per km plus 2', () {
    expect(etaMinutes(0), 2);
    expect(etaMinutes(1.2), 7);
  });

  test('generateOtp makes 4 digits', () {
    for (var i = 0; i < 50; i++) {
      expect(generateOtp(), matches(RegExp(r'^\d{4}$')));
    }
  });

  test('rupees formats whole and decimal amounts', () {
    expect(rupees(450), '₹450');
    expect(rupees(99.5), '₹99.50');
  });

  test('BookingStatus parses Firestore values', () {
    expect(BookingStatus.parse('in-progress'), BookingStatus.inProgress);
    expect(
      BookingStatus.parse('payment-pending'),
      BookingStatus.paymentPending,
    );
    expect(BookingStatus.parse('unknown'), BookingStatus.pending);
  });

  test('GeoPoint2.fromMap reads ints and rejects bad data', () {
    final p = GeoPoint2.fromMap({'lat': 12, 'lng': 77.5, 'address': 'X'});
    expect(p?.lat, 12.0);
    expect(p?.address, 'X');
    expect(GeoPoint2.fromMap({'lat': 'a'}), isNull);
    expect(GeoPoint2.fromMap(null), isNull);
  });

  test('admin email check ignores case', () {
    expect(AuthService.isAdminEmail('SanketSaurabh9@gmail.com'), isTrue);
    expect(AuthService.isAdminEmail('someone@example.com'), isFalse);
  });
}
