# Application UI Design

Build compact, consistent, accessible application interfaces: never redesign application screens as marketing/landing pages.

## 1. Stack & Reuse First

1. **Inspect before writing code:** Identify the existing language, framework, styling system, design tokens, shared components, and layouts. Never switch stacks (e.g., JS to TS, Vue to React) for UI work.
2. **Search order:** `existing feature` → `shared components` → `UI primitives / shadcn` → `new component` (only if needed).
3. **Centralize tokens:** Use existing semantic tokens for colors, spacing, typography, radius, borders, shadows, and states. Avoid arbitrary values or duplicate custom primitives.

## 2. Icons (Lucide)

- Use the framework's Lucide package consistently; do not mix with random SVGs, emojis, or other icon sets unless the project already does.
- Pick by semantic meaning and reuse the same icon for the same action everywhere (`Plus` create, `Pencil` edit, `Trash` delete, `Search` search, `Settings` settings, `Ellipsis` more).
- Ensure icon-only controls have accessible labels; skip decorative icons that add clutter.

## 3. Application UI Rules

- **Structure:** `App Shell` → `Sidebar / Nav` → `Page Header` → `Toolbar / Filters` → `Main Content` (`Tables / Lists / Forms / Details`).
- **Tables & lists over card sprawl:** Use tables or lists for structured collections; reserve Cards for genuinely independent containers.
- **Hierarchy order:** `layout` → `spacing` → `typography` → `contrast` → `color` → `decoration`.
- **Use progressive disclosure** (menus, dialogs, sheets, popovers, tabs) for secondary actions.
- **Avoid by default:** gradients, glassmorphism, hero sections, giant headings, excessive border radii/shadows/badges, colored cards everywhere, and unnecessary animation.

## 4. Verification Checklist

Every new UI element must justify its existence: if a card, border, shadow, badge, or wrapper doesn't improve comprehension or hierarchy, remove it. Verify:
- [ ] Tokens, shared components, and Lucide icons reused consistently
- [ ] Loading, empty, error, hover, focus, and disabled states handled
- [ ] Responsive layout and keyboard/assistive accessibility verified
