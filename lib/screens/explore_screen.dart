import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/constants.dart';
import '../core/theme.dart';
import '../models/service.dart';
import '../services/db.dart';
import '../widgets/common.dart';
import 'customer_dashboard_screen.dart';

/// Browse service templates by category and sub-category (port of `Explore.tsx`).
class ExploreScreen extends StatefulWidget {
  const ExploreScreen({
    super.key,
    this.initialCategory,
    this.initialSubCategory,
    this.initialQuery,
  });

  final String? initialCategory;
  final String? initialSubCategory;
  final String? initialQuery;

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  late final _search = TextEditingController(text: widget.initialQuery ?? '');
  final _subs = <StreamSubscription<Object?>>[];
  List<Category> _categories = [];
  List<ServiceTemplate> _templates = [];
  bool _loading = true;

  String get _category => widget.initialCategory ?? 'all';
  String get _sub => widget.initialSubCategory ?? 'all';

  @override
  void initState() {
    super.initState();
    _subs.add(
      Db.categories.snapshots().listen(
        (s) =>
            setState(() => _categories = s.docs.map(Category.fromDoc).toList()),
      ),
    );
    _subs.add(
      Db.templates.snapshots().listen(
        (s) => setState(() {
          _templates = s.docs.map(ServiceTemplate.fromDoc).toList();
          _loading = false;
        }),
        onError: (_) => setState(() => _loading = false),
      ),
    );
    _search.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    _search.dispose();
    super.dispose();
  }

  void _go({String? category, String? sub}) {
    final params = <String, String>{
      if (category != null && category != 'all') 'category': category,
      if (category != null && category != 'all' && sub != null && sub != 'all')
        'subcategory': sub,
    };
    context.go(
      Uri(
        path: '/explore',
        queryParameters: params.isEmpty ? null : params,
      ).toString(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final q = _search.text.toLowerCase();
    final catNames = _categories.isEmpty
        ? fallbackCategories
        : _categories.map((c) => c.name).toList();
    if (_category != 'all' && !catNames.contains(_category)) {
      catNames.add(_category);
    }

    final showSubGrid = _category != 'all' && _sub == 'all';
    final subs = (subCategories[_category] ?? const <String>[])
        .where((s) => s.toLowerCase().contains(q))
        .toList();

    final results = _templates.where((tpl) {
      final matchesSearch =
          _category != 'all' ||
          tpl.name.toLowerCase().contains(q) ||
          (tpl.description?.toLowerCase().contains(q) ?? false);
      final matchesCat = _category == 'all' || tpl.category == _category;
      final matchesSub =
          _sub == 'all' || tpl.subCategory == _sub || tpl.name.contains(_sub);
      return matchesSearch && matchesCat && matchesSub;
    }).toList();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'Explore Services',
          style: t.textTheme.headlineSmall?.copyWith(
            fontWeight: FontWeight.w900,
          ),
        ),
        Text(
          'Find and book the best professionals for your needs.',
          style: t.textTheme.bodyMedium?.copyWith(color: t.colorScheme.outline),
        ),
        const SizedBox(height: 16),
        TextField(
          controller: _search,
          decoration: InputDecoration(
            prefixIcon: const Icon(Icons.search),
            hintText: _category == 'all'
                ? 'Search for services...'
                : 'Search in $_category...',
          ),
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 40,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              for (final c in ['all', ...catNames])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(c == 'all' ? 'All' : c),
                    selected: _category == c,
                    onSelected: (_) => _go(category: c),
                  ),
                ),
            ],
          ),
        ),
        if (_category != 'all' && _sub != 'all') ...[
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerLeft,
            child: InputChip(
              label: Text(_sub),
              onDeleted: () => _go(category: _category),
            ),
          ),
        ],
        const SizedBox(height: 16),
        if (showSubGrid) ...[
          Row(
            children: [
              Expanded(
                child: Text(
                  'Sub-categories in $_category',
                  style: t.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              Pill('${subs.length} items'),
            ],
          ),
          const SizedBox(height: 12),
          if (subs.isEmpty)
            EmptyState(
              icon: Icons.search_off,
              title: 'No sub-categories found matching "${_search.text}"',
            )
          else
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 2.4,
              children: [
                for (final s in subs)
                  Card(
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: () {
                        _search.clear();
                        _go(category: _category, sub: s);
                      },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.bolt,
                              color: brandOrange,
                              size: 18,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                s,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                ),
                                maxLines: 2,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
        ] else if (_loading)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(32),
              child: CircularProgressIndicator(),
            ),
          )
        else if (results.isEmpty)
          const EmptyState(
            icon: Icons.search_off,
            title: 'No services found',
            message: "Try adjusting your search or filters to find what you're looking for.",
          )
        else
          for (final tpl in results) ...[
            TemplateCard(template: tpl, rating: '4.9'),
            const SizedBox(height: 12),
          ],
      ],
    );
  }
}
