# React Composition Patterns

Patterns for building flexible, maintainable React component APIs that scale without boolean prop proliferation.

## 1. Component Architecture (High Impact)

- **Avoid boolean prop proliferation:** Never add boolean flags (`isCompact`, `withHeader`, `showFooter`, `isEditable`) to customize behavior-each flag multiplies possible states. Compose explicit sub-components or slots instead.
- **Compound components:** Structure complex components with shared React Context so sub-components (`Card.Header`, `Card.Body`, `Composer.Input`, `Composer.Submit`) coordinate implicitly while giving callers full layout control.

```tsx
// Bad: boolean prop proliferation
<ThreadComposer showAttachments isCompact allowVoice={false} />

// Good: compound composition
<ThreadComposer.Root>
  <ThreadComposer.Input />
  <ThreadComposer.Actions>
    <ThreadComposer.Attachments />
    <ThreadComposer.Submit />
  </ThreadComposer.Actions>
</ThreadComposer.Root>
```

## 2. State Management

- **Decouple state implementation:** The Provider is the only place that knows how state is stored (local `useState`, URL params, Zustand, server state). Consumers read a stable context contract.
- **Generic context interface (dependency injection):** Define `{ state, actions, meta }` on the context so different providers (e.g., `LocalDraftProvider` vs `SyncedDraftProvider`) can power the exact same UI sub-components.
- **Lift state into providers:** Move shared state into a parent provider component so sibling sub-components (e.g., a header status badge and a footer submit button) can access it without prop drilling.

## 3. Implementation Patterns

- **Explicit variant components over boolean modes:** Create `<PrimaryActionButton />` or `<ModalConfirmDialog />` rather than `<Button primary />` or `<Dialog mode="confirm" />` when behavior diverges meaningfully.
- **Children over `renderX` props:** Prefer `children` (or named slot sub-components) for composition instead of `renderHeader`, `renderEmpty`, or `renderItem` props whenever JSX structure is static or context-driven.

## 4. React 19 APIs

> **React 19+ only.** Skip this section for React 18 or earlier.

- **No `forwardRef`:** Pass `ref` directly as a standard prop to function components.
- **Use `use()` instead of `useContext()`:** `use(Context)` can be called conditionally (inside `if` blocks or after early returns), unlike `useContext()`.
