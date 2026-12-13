import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/theme.dart';
import '../core/utils.dart';
import '../models/user_profile.dart';
import '../services/auth_service.dart';
import '../services/notification_service.dart';
import '../services/theme_controller.dart';
import 'common.dart';

class _NavItem {
  const _NavItem(this.label, this.icon, this.path);
  final String label;
  final IconData icon;
  final String path;
}

/// App bar + bottom navigation shared by the main tabs (port of `Layout.tsx`).
class AppShell extends StatelessWidget {
  const AppShell({super.key, required this.location, required this.child});

  final String location;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final role = auth.profile?.role;
    final items = [
      const _NavItem('Home', Icons.dashboard_outlined, '/'),
      if (role == UserRole.customer) ...const [
        _NavItem('Explore', Icons.search, '/explore'),
        _NavItem('Bookings', Icons.schedule, '/my-bookings'),
      ],
      if (role == UserRole.provider)
        const _NavItem('Services', Icons.work_outline, '/my-services'),
      if (role == UserRole.admin)
        const _NavItem('Admin', Icons.settings_outlined, '/admin'),
      const _NavItem('Profile', Icons.person_outline, '/profile'),
    ];
    final index = items.indexWhere((i) => i.path == location);

    return Scaffold(
      appBar: AppBar(
        title: Text.rich(
          TextSpan(
            children: [
              const TextSpan(
                text: 'Home',
                style: TextStyle(color: brandOrange),
              ),
              const TextSpan(text: 'Service'),
            ],
          ),
          style: const TextStyle(
            fontWeight: FontWeight.w900,
            letterSpacing: -0.5,
          ),
        ),
        actions: [
          IconButton(
            tooltip: 'Toggle theme',
            icon: Icon(
              Theme.of(context).brightness == Brightness.dark
                  ? Icons.light_mode_outlined
                  : Icons.dark_mode_outlined,
            ),
            onPressed: () => context.read<ThemeController>().toggle(
              Theme.of(context).brightness,
            ),
          ),
          const _NotificationBell(),
          IconButton(
            tooltip: 'Sign out',
            icon: const Icon(Icons.logout),
            onPressed: () => auth.signOut(),
          ),
        ],
      ),
      body: SafeArea(child: child),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index < 0 ? 0 : index,
        onDestinationSelected: (i) => context.go(items[i].path),
        destinations: [
          for (final i in items)
            NavigationDestination(icon: Icon(i.icon), label: i.label),
        ],
      ),
    );
  }
}

class _NotificationBell extends StatelessWidget {
  const _NotificationBell();

  @override
  Widget build(BuildContext context) {
    final unread = context.watch<NotificationService>().unreadCount;
    return IconButton(
      tooltip: 'Notifications',
      icon: Badge(
        isLabelVisible: unread > 0,
        label: Text('$unread'),
        child: const Icon(Icons.notifications_none),
      ),
      onPressed: () => showModalBottomSheet(
        context: context,
        isScrollControlled: true,
        showDragHandle: true,
        builder: (_) => const _NotificationSheet(),
      ),
    );
  }
}

class _NotificationSheet extends StatelessWidget {
  const _NotificationSheet();

  @override
  Widget build(BuildContext context) {
    final svc = context.watch<NotificationService>();
    final t = Theme.of(context);
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.7,
      maxChildSize: 0.95,
      builder: (context, scroll) => Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 12, 8),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Notifications',
                        style: t.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      Text(
                        svc.unreadCount > 0
                            ? 'You have ${svc.unreadCount} unread messages'
                            : 'You are all caught up',
                        style: t.textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
                if (svc.unreadCount > 0)
                  TextButton(
                    onPressed: svc.markAllAsRead,
                    child: const Text('Mark all read'),
                  ),
                if (svc.notifications.isNotEmpty)
                  IconButton(
                    tooltip: 'Clear all',
                    onPressed: svc.clearAll,
                    icon: const Icon(Icons.delete_sweep_outlined),
                  ),
              ],
            ),
          ),
          Expanded(
            child: svc.notifications.isEmpty
                ? const EmptyState(
                    icon: Icons.notifications_none,
                    title: 'No notifications yet',
                    message: "We'll keep you posted on your bookings and account activity.",
                  )
                : ListView.separated(
                    controller: scroll,
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    itemCount: svc.notifications.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 8),
                    itemBuilder: (context, i) {
                      final n = svc.notifications[i];
                      return Card(
                        color: n.read
                            ? null
                            : t.colorScheme.primary.withValues(alpha: 0.06),
                        child: ListTile(
                          leading: Icon(
                            n.read
                                ? Icons.notifications_none
                                : Icons.notifications_active,
                            color: n.read
                                ? t.colorScheme.outline
                                : t.colorScheme.primary,
                          ),
                          title: Text(
                            n.title,
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            '${n.message}\n${formatTime(n.timestamp)} • ${formatShortDate(n.timestamp)}',
                          ),
                          isThreeLine: true,
                          trailing: IconButton(
                            icon: const Icon(Icons.delete_outline),
                            onPressed: () => svc.delete(n.id),
                          ),
                          onTap: () {
                            if (!n.read) svc.markAsRead(n.id);
                            if (n.link != null) {
                              Navigator.pop(context);
                              context.push(n.link!);
                            }
                          },
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
