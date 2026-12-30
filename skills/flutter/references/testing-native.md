# Native Flutter & Dart Testing

Official references:
- **Flutter Testing Overview:** https://docs.flutter.dev/testing/overview
- **Flutter App Architecture Guide:** https://docs.flutter.dev/app-architecture
- **Effective Dart:** https://dart.dev/effective-dart

## Testing pyramid in Flutter

1. **Unit tests (`test/`)**: pure Dart logic, value objects, reducers/notifiers, and repository mapping. Fast, zero emulator required (`dart test` / `flutter test`).
2. **Widget tests (`test/`)**: render individual widgets/screens with `testWidgets`, verify user interactions (`tester.tap`, `tester.enterText`), accessibility semantics, and state transitions using `ProviderScope(overrides: [...])` with hand-written fake repositories.
3. **Integration tests (`integration_test/`)**: critical end-to-end flows on a real device/emulator verifying navigation (`go_router`), persistence, and platform plugins.

## Rules

- Test real domain classes and Riverpod notifiers; override only external I/O boundaries (HTTP `Dio` clients, local storage, clocks).
- Prefer small hand-written fakes implementing the repository interface over mock-heavy setups.
- Use `await tester.pumpAndSettle()` deliberately (avoid infinite animations hanging tests; use `pump(duration)` when testing loading spinners).
- Verify negative paths: validation errors, offline/timeout states, `401`/`403`/`404` responses, and empty states.
- Run `flutter analyze && flutter test` in CI on every PR.
