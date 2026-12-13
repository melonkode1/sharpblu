import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../core/utils.dart';
import '../models/geo.dart';
import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../widgets/common.dart';
import '../widgets/location_form.dart';

/// Account details and default location (port of `Profile.tsx`).
class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late final AuthService _auth = context.read<AuthService>();
  late final _name = TextEditingController(text: _auth.profile?.name ?? '');
  late GeoPoint2? _location = _auth.profile?.location;
  bool _saving = false;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await _auth.updateProfile({
        'name': _name.text.trim(),
        if (_location != null) 'location': _location!.toMap(),
      });
      if (mounted) toast(context, 'Profile updated successfully!');
    } catch (_) {
      if (mounted) toast(context, 'Failed to update profile', error: true);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.watch<AuthService>().profile;
    final t = Theme.of(context);
    if (p == null) return const Center(child: CircularProgressIndicator());
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'My Profile',
          style: t.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
        Text(
          'Manage your account settings and preferences.',
          style: t.textTheme.bodyMedium?.copyWith(color: t.colorScheme.outline),
        ),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                CircleAvatar(
                  radius: 40,
                  backgroundColor: brandOrange.withValues(alpha: 0.15),
                  foregroundImage: p.profilePic != null
                      ? NetworkImage(p.profilePic!)
                      : null,
                  child: Text(
                    p.initial,
                    style: const TextStyle(
                      fontSize: 32,
                      fontWeight: FontWeight.w900,
                      color: brandOrange,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  p.name ?? 'User',
                  style: t.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                Text(p.email),
                const SizedBox(height: 8),
                Pill(
                  (p.role?.name ?? 'user').toUpperCase(),
                  background: brandOrange,
                  foreground: Colors.white,
                ),
                const Divider(height: 32),
                _info(Icons.mail_outline, 'Email', p.email),
                _info(Icons.shield_outlined, 'Role', p.role?.name ?? '-'),
                _info(
                  Icons.calendar_today_outlined,
                  'Joined',
                  p.createdAt == null ? 'Recently' : formatDate(p.createdAt),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Display Name'),
                ),
                const SizedBox(height: 20),
                LocationFields(
                  initial: p.location,
                  onChanged: (g) => _location = g,
                ),
                const SizedBox(height: 8),
                Text(
                  'Your location is used to match you with nearby ${p.role == UserRole.provider ? 'jobs' : 'service providers'}.',
                  style: t.textTheme.bodySmall,
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _saving ? null : _save,
                  child: Text(_saving ? 'Saving...' : 'Save Changes'),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        OutlinedButton.icon(
          onPressed: _auth.signOut,
          icon: const Icon(Icons.logout),
          label: const Text('Sign Out'),
        ),
        const SizedBox(height: 24),
      ],
    );
  }

  Widget _info(IconData icon, String k, String v) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      children: [
        Icon(icon, size: 18, color: Theme.of(context).colorScheme.outline),
        const SizedBox(width: 8),
        Text(
          '$k: ',
          style: TextStyle(color: Theme.of(context).colorScheme.outline),
        ),
        Expanded(
          child: Text(
            v,
            style: const TextStyle(fontWeight: FontWeight.w700),
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    ),
  );
}
