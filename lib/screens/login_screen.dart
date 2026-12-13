import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../widgets/common.dart';

/// Email, Google and phone OTP sign in (port of `Login.tsx`).
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  UserRole _role = UserRole.customer;
  bool _busy = false;
  Future<void> Function(String code)? _confirmOtp;

  @override
  void dispose() {
    for (final c in [_email, _password, _name, _phone, _otp]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, {String? success}) async {
    setState(() => _busy = true);
    try {
      await action();
      if (mounted && success != null) toast(context, success);
    } catch (e) {
      if (mounted) toast(context, _friendly(e), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _friendly(Object e) {
    final s = e.toString();
    final i = s.indexOf('] ');
    return i >= 0 ? s.substring(i + 2) : errorText(e);
  }

  AuthService get _auth => context.read<AuthService>();

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                children: [
                  Container(
                    width: 72,
                    height: 72,
                    decoration: BoxDecoration(
                      color: brandOrange,
                      borderRadius: BorderRadius.circular(22),
                      boxShadow: [
                        BoxShadow(
                          color: brandOrange.withValues(alpha: 0.35),
                          blurRadius: 24,
                          offset: const Offset(0, 8),
                        ),
                      ],
                    ),
                    child: const Icon(
                      Icons.home_repair_service,
                      color: Colors.white,
                      size: 36,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text.rich(
                    const TextSpan(
                      children: [
                        TextSpan(
                          text: 'Home',
                          style: TextStyle(color: brandOrange),
                        ),
                        TextSpan(text: 'Service'),
                      ],
                    ),
                    style: t.textTheme.displaySmall?.copyWith(
                      fontWeight: FontWeight.w900,
                      letterSpacing: -1,
                    ),
                  ),
                  Text(
                    'Your all-in-one service marketplace',
                    style: t.textTheme.bodyMedium?.copyWith(
                      color: t.colorScheme.outline,
                    ),
                  ),
                  const SizedBox(height: 24),
                  DefaultTabController(
                    length: 3,
                    child: Column(
                      children: [
                        const TabBar(
                          tabs: [
                            Tab(text: 'Login'),
                            Tab(text: 'Sign Up'),
                            Tab(text: 'Phone'),
                          ],
                        ),
                        const SizedBox(height: 16),
                        SizedBox(
                          height: 460,
                          child: TabBarView(
                            children: [_loginTab(), _signupTab(), _phoneTab()],
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _card({
    required String title,
    required String subtitle,
    required List<Widget> children,
  }) {
    final t = Theme.of(context);
    return SingleChildScrollView(
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                title,
                style: t.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                subtitle,
                style: t.textTheme.bodySmall?.copyWith(
                  color: t.colorScheme.outline,
                ),
              ),
              const SizedBox(height: 20),
              ...children,
            ],
          ),
        ),
      ),
    );
  }

  Widget _loginTab() => _card(
    title: 'Welcome Back',
    subtitle: 'Enter your credentials to access your account',
    children: [
      TextField(
        controller: _email,
        keyboardType: TextInputType.emailAddress,
        decoration: const InputDecoration(
          labelText: 'Email',
          prefixIcon: Icon(Icons.mail_outline),
        ),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: _password,
        obscureText: true,
        decoration: const InputDecoration(
          labelText: 'Password',
          prefixIcon: Icon(Icons.lock_outline),
        ),
      ),
      const SizedBox(height: 20),
      FilledButton(
        onPressed: _busy
            ? null
            : () => _run(
                () => _auth.signInWithEmail(_email.text, _password.text),
                success: 'Welcome back!',
              ),
        child: Text(_busy ? 'Logging in...' : 'Login'),
      ),
      const SizedBox(height: 16),
      const Row(
        children: [
          Expanded(child: Divider()),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 8),
            child: Text('OR CONTINUE WITH', style: TextStyle(fontSize: 11)),
          ),
          Expanded(child: Divider()),
        ],
      ),
      const SizedBox(height: 16),
      OutlinedButton.icon(
        onPressed: _busy
            ? null
            : () => _run(
                _auth.signInWithGoogle,
                success: 'Logged in with Google!',
              ),
        icon: const Icon(Icons.g_mobiledata, size: 28),
        label: const Text('Google'),
      ),
    ],
  );

  Widget _signupTab() => _card(
    title: 'Create an Account',
    subtitle: 'Join our community of customers and providers',
    children: [
      TextField(
        controller: _name,
        decoration: const InputDecoration(labelText: 'Full Name'),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: _email,
        keyboardType: TextInputType.emailAddress,
        decoration: const InputDecoration(labelText: 'Email'),
      ),
      const SizedBox(height: 12),
      TextField(
        controller: _password,
        obscureText: true,
        decoration: const InputDecoration(labelText: 'Password'),
      ),
      const SizedBox(height: 16),
      const Text('I am a...', style: TextStyle(fontWeight: FontWeight.w600)),
      const SizedBox(height: 8),
      SegmentedButton<UserRole>(
        segments: const [
          ButtonSegment(
            value: UserRole.customer,
            label: Text('Customer'),
            icon: Icon(Icons.person_outline),
          ),
          ButtonSegment(
            value: UserRole.provider,
            label: Text('Provider'),
            icon: Icon(Icons.handyman_outlined),
          ),
        ],
        selected: {_role},
        onSelectionChanged: (s) => setState(() => _role = s.first),
      ),
      const SizedBox(height: 20),
      FilledButton(
        onPressed: _busy
            ? null
            : () => _run(
                () => _auth.signUpWithEmail(
                  name: _name.text.trim(),
                  email: _email.text,
                  password: _password.text,
                  role: _role,
                ),
                success: 'Account created successfully!',
              ),
        child: Text(_busy ? 'Creating account...' : 'Sign Up'),
      ),
    ],
  );

  Widget _phoneTab() => _card(
    title: 'Phone Authentication',
    subtitle: 'Login securely with a one-time password',
    children: _confirmOtp == null
        ? [
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: const InputDecoration(
                labelText: 'Phone Number',
                hintText: '+919876543210',
                prefixIcon: Icon(Icons.phone_outlined),
                helperText: 'Include country code (e.g. +91 for India)',
              ),
            ),
            const SizedBox(height: 20),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () => _run(
                      () => _auth.startPhoneSignIn(
                        phoneNumber: _phone.text.trim(),
                        onCodeSent: (confirm) {
                          if (!mounted) return;
                          setState(() => _confirmOtp = confirm);
                          toast(context, 'OTP sent to your phone!');
                        },
                        onError: (m) =>
                            mounted ? toast(context, m, error: true) : null,
                      ),
                    ),
              child: Text(_busy ? 'Sending OTP...' : 'Send Verification Code'),
            ),
          ]
        : [
            TextField(
              controller: _otp,
              keyboardType: TextInputType.number,
              maxLength: 6,
              decoration: const InputDecoration(
                labelText: 'Verification Code',
                hintText: '123456',
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: _busy
                        ? null
                        : () => setState(() => _confirmOtp = null),
                    child: const Text('Back'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  flex: 2,
                  child: FilledButton(
                    onPressed: _busy
                        ? null
                        : () => _run(
                            () => _confirmOtp!(_otp.text.trim()),
                            success: 'Logged in successfully!',
                          ),
                    child: Text(_busy ? 'Verifying...' : 'Verify & Login'),
                  ),
                ),
              ],
            ),
          ],
  );
}
