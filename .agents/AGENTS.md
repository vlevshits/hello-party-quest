# Quest Hub Agent Guidelines & Rules Index

This directory defines the structured visual rules, coding standards, localization requirements, and iOS deployment pipelines for the **Quest Hub** application.

---

## Modular Rule Documents

1. [UI & Design Guidelines](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/rules/ui-design-guidelines.md)
   - Dark mode base palette, frosted glass card aesthetics, and mode accent color tokens.
   - Corner radii rules (`rounded-2xl`, `rounded-xl`, `rounded-full`).
   - Typography hierarchy (`font-sans`, `font-mono`) and tactile button interaction states.
   - Bento grid rhythms and viewport stability (`min-h-[100dvh]`).

2. [Code Standards & Type Safety](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/rules/code-standards.md)
   - Mandatory localization (`t('key')`) and zero raw string literals in UI.
   - TypeScript `enum` enforcement (`src/types/enums.ts`) and zero magic strings in logic or props.

3. [iOS Build, Deployment & Native Best Practices](file:///Users/levshitsvv/Projects/SmartThings/InteractiveButton/.agents/rules/ios-deployment.md)
   - DerivedData build target path verification (`debug-iphoneos` vs `release-iphoneos`).
   - Target device UDID and `devicectl` installation and process launch commands.
   - CoreBluetooth notification task abort patterns and multi-WKWebView `postMessage` synchronization.
