---
component: checkbox
title: Checkbox
summary: Lets people turn one option on or off, or pick any number of options from a list.
order: 10
---

## Overview

A checkbox is a binary choice with a visible label. Alone, it confirms a statement (accepting
terms, remembering a device). In a list, several checkboxes let people pick any number of
options, including none. The box shows the state with a mark, never with color alone: a check
when the option is on, a bar when the box stands for a group whose options disagree.

This page applies to every platform. Where a platform differs, the difference sits under a
sub-heading named after it (Web, iOS, Android, Desktop); everything else holds everywhere.

## When to use

- Choosing any number of options from a short list (filters, permissions, notification topics).
- Confirming a statement before continuing (terms of service, consent).
- A setting that is saved with the rest of a form, when people submit it.

## When not to use

- **Exactly one choice among several.** Use a Radio group: it says that the options exclude each
  other.
- **A setting that takes effect immediately**, without a Save button. Use a Switch.
- **A long list of options.** Use a Select with multiple selection, or a searchable list.

## Sizes

| Size | Use for |
| --- | --- |
| Small | Dense lists, tables and filter panels, with a 14 px label. |
| Medium | Forms and settings, the default, with a 16 px label. |
| Large | Large forms, a sign-in or a search page, with a 24 px box and the large field's text. |

The box, its corner radius, the label, the description and the message scale together. The exact values
are tokens (Tokens tab). Never mix sizes within one list.

Take the size of the fields and Buttons around the checkbox: small next to small ones, medium next to
medium ones, large next to large ones. The box grows with the field's icons (16, 20 and 24 px) and
the text follows the field's label, help and message at each size. The Radio group and the Switch
have two sizes today, small and medium.

When people raise the text size (Dynamic Type on iOS, the font size on Android, text scaling on
Windows), the label grows and the box grows with it, as an icon next to its text: at twice the text
size a medium box is 40 px beside a 38 px line, still centred on the first line. The border, the gaps
and the minimum target stay as they are. The label, the description and the message wrap onto as many lines as they need, and a word
longer than the line, such as an email address, breaks instead of spilling out
([WCAG 1.4.4 Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text),
[Apple HIG: Dynamic Type](https://developer.apple.com/design/human-interface-guidelines/typography#Supporting-Dynamic-Type)).
On the web, text and box are px lengths that zoom enlarges together.

## Intent

A checked or indeterminate box is filled with an accent color, chosen with `intent`, as a Button's:

| Intent | Use for |
| --- | --- |
| Neutral | A checkbox among others: lists of options, settings, filters, table rows, so the brand stays for what stands out. The default, as for the Button. |
| Brand | Set on purpose on the control the form wants people to see first, or a checkbox alone that carries the main path (accepting the terms before the submit Button). |

Within one form, pick the intent once for its choice controls and keep brand for the one that should
stand out, if any: every checkbox neutral and one Switch brand, say
([Forms: choice controls take an accent](/foundations/forms#choice-controls-take-an-accent)). Both
fills keep the box and its mark well above the 3:1 a state needs on every surface, in both modes
([WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast)). The empty box, the
error border and the disabled box are the same for both.

## Label and description

The label names the option and is the accessible name of the control. Activating it toggles
the box, so the whole row is the target. The description adds help under the label: what
checking the box does, or why it cannot change. It is read by assistive technology as the
control's description, after the name.

## Required mark

A form says once which of its fields carry a mark (**Marked fields**), the same for all its
controls, and the checkbox draws its own from **Required**, as the Text field does. By default the form
marks the optional ones: a checkbox that is not required ends its label with "(optional)", since its value waits for the form's submit button like a field's, a required one carries nothing, and the form says once, before its
first field, "All fields are required unless marked optional." When most fields are optional, the
form marks the required ones with "(required)" instead. A checkbox outside a submitted form, such as a table's row selection or a setting applied at once, carries no mark (**Marked fields** none). The rule is the
[Forms foundation](/foundations/forms/guidelines)'s.

The mark follows the label after a word space, at its size but regular and in the description's
color. Android and Windows mark a required checkbox with an asterisk instead, in the error
message's red; the web, iOS and macOS keep the words. In Figma the component draws the web's mark:
**Mark** shows it and **Mark text** holds its words.

## Message

With a severity, a message says what is wrong and what to do, under the description (or under
the label when there is none), aligned with the label, 6 px after it. It takes the size and the
weight of every form control's message, larger than the description, so the fix reads as easily
as the option. Assistive technology reads it after the description. A checkbox shows only the
error: a single choice has nothing to warn about or to confirm.

By default the message starts with the severity icon, the Alert's `error` glyph at 16 px, named
"Error", in the message's color: `severityIcon`, a choice the form makes once for all its controls
([Forms foundation](/foundations/forms/guidelines)). With `none` there is no icon and the message's
own words say the error. A checkbox never draws the icon after its box, where its label follows it: a
form set to `after-control` shows it in the message.

## States

| State | How it happens | What changes |
| --- | --- | --- |
| Default | Resting, unchecked. | An outlined, empty box. |
| Hover | A pointer rests over the box or the label. Needs a pointing device: there is no hover on touch. | The empty box takes a light tint. A checked box does not change. |
| Focus visible | Keyboard focus on the box. | The shared focus ring appears 2 px outside the box, so it fits between two options. Pointer focus shows no ring. |
| Checked | `checked` property. | The box fills with the accent color of its intent and shows a check mark. |
| Indeterminate | Set by the application when the box stands for a group of options of which some are on. | The box fills and shows a bar instead of a check. Toggling it checks or unchecks the whole group. |
| Error | `severity` property set to error, after validation. | The box border takes the error color and, while unchecked, the box the subtle error fill (checked or indeterminate, it keeps the fill of its intent); the message says the error in text. A single choice has no warning or success. |
| Disabled | `disabled` property. | Box, label, required mark and description drop to the shared disabled colors, checked or not; a message keeps its color. |

A checkbox cannot be in two states at once from the tokens' point of view: a checked box keeps
its checked colors on hover, and a disabled box keeps its disabled colors whether it is
checked or not. The states matrix shows every combination the design decides.

### Web

The indeterminate state has no HTML attribute: it is the `indeterminate` property of the
input, set by script. The reference implementation styles the state; the application sets it.

## Content

- State the option positively, as what happens when the box is checked: **Send me a weekly
  summary**, never **Do not send me a summary**.
- Sentence case, no trailing punctuation. Keep the label to one line; details go to the
  description.
- A required checkbox says what is agreed to in its label (**I accept the terms of service**),
  and the message of its error says what to do (**Check the box to continue**).

## Accessibility

The Specification tab lists the full accessibility contract, grouped into what holds on every
platform and what is specific to one. Each statement there links the source it comes from.
This section explains the decisions behind it.

- **The platform's own control first.** The web, Android, macOS and Windows have a checkbox
  control that exposes the role, the name and the checked, unchecked or mixed state to assistive
  technology; a custom view has to rebuild all of it. iOS and iPadOS have none: Apple gives the
  checkbox style to macOS only, so there the Checkbox is the platform's toggle drawn as a box,
  never a switch, which cannot show the mixed state
  ([WCAG 4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html),
  [APG Checkbox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/),
  [Apple HIG: Toggles, checkboxes](https://developer.apple.com/design/human-interface-guidelines/toggles#Checkboxes)).
  The mixed state says that some but not all of the options it governs are on; each platform
  exposes it its own way, listed below.
- **A visible, associated label.** The label is the name of the control, and activating it
  toggles the box, which makes the target larger than the box alone. The association is
  programmatic, not just visual, so the name is announced with the state
  ([WCAG 3.3.2 Labels or Instructions](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html),
  [WCAG 1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html),
  [WAI tutorial: Labeling controls](https://www.w3.org/WAI/tutorials/forms/labels/)).
  Help text is a description, not part of the name: it is announced after the name, and it
  does not make the name longer for speech-input users
  ([APG: describing with aria-describedby](https://www.w3.org/WAI/ARIA/apg/practices/names-and-descriptions/#describing_with_aria-describedby)).
- **Groups have a name.** Related checkboxes sit under a visible group name, so people hear
  what the set is about before the first option
  ([WAI tutorial: Grouping controls](https://www.w3.org/WAI/tutorials/forms/grouping/)).
- **The box is the boundary.** Unlike a button, a checkbox is identified by its box, so the box
  border, its fill and its mark need 3:1 against the colors next to them, in both modes: an
  empty box has nothing else that shows it is there. The unchecked box takes the border of
  every form field, the mid-grey base neutral border, which keeps 3:1 on every surface level in
  both modes, and on the hover tint
  ([WCAG 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html#boundaries)).
  Label, description and message need 4.5:1 as text
  ([WCAG 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)).
- **State and errors are never color alone.** The check and the bar show the state; an error is
  stated in text, in the message next to the box, not only by a red border
  ([WCAG 1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html),
  [WCAG 3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html)).
- **Visible focus.** Keyboard focus shows the shared ring outside the box; pointer focus shows
  none ([WCAG 2.4.7 Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html),
  [WCAG 2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html)).
- **Target size.** The whole Checkbox is one target: the box, the space between the box and the
  label, the label and the side of its description. The drawn row stays 17, 20 or 24 px tall;
  its hit region reaches 24 px around it, as a field's does, and the layout keeps that space
  clear of other targets
  ([WCAG 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
  On the web the label's `::after` draws that region, so a click on it is a click on the label,
  with no script.
- **Keyboard on every platform.** People reach and toggle the box from a keyboard, physical or
  assistive, on every platform: the native checkbox provides it, so the keys are the platform's
  ([WCAG 2.1.1 Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html), [EN 301 549, 11.2.1.1.1](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf#page=70) for native software). On the web, Tab moves to and from the box and Space toggles it
  ([APG keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/#keyboardinteraction)); the other platforms' keys are listed below,
  from each platform's own documentation.
- **Motion.** The color transition is dropped when people ask their system for less motion
  ([WCAG 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html),
  a AAA criterion adopted as extra quality).

### Web

- The implementation renders an `<input type="checkbox">` in a wrapper, with a `<label for>`
  pointing at it, an optional description and, with a severity, the message, referenced in that
  order by `aria-describedby`
  ([ARIA1](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA1)). It never sets
  `aria-checked`, which ARIA in HTML forbids on a native checkbox
  ([ARIA in HTML: input type=checkbox](https://www.w3.org/TR/html-aria/#el-input-checkbox),
  [HTML-AAM: input type=checkbox](https://www.w3.org/TR/html-aam-1.0/#el-input-checkbox)).
- The partially checked state is the `indeterminate` property, which the browser exposes as the
  mixed checked state
  ([MDN: indeterminate state](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/checkbox#indeterminate_state_checkboxes)).
- A box in error carries `aria-invalid="true"`
  ([ARIA21](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA21)); a required box the
  `required` attribute, with a label or description that says so
  ([H90](https://www.w3.org/WAI/WCAG22/Techniques/html/H90)).
- The focus ring uses `:focus-visible`
  ([MDN: :focus-visible](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:focus-visible)),
  and the transition is switched off under
  [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion).
- The native `disabled` attribute removes the box from the focus order
  ([APG: focusability of disabled controls](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/#kbd_disabled_controls)).

### iOS

- iOS and iPadOS have no checkbox control: outside a list, Apple asks for a button that behaves
  like a toggle, not a switch. Build the Checkbox as a toggle drawn as a box. In SwiftUI, a
  `Toggle` with a toggle style that draws the box, exposed as a toggle, and
  `Toggle(sources:isOn:)` for the mixed state; in UIKit, a control with the `toggleButton` trait
  (on, off or mixed, iOS 17) and its state in `accessibilityValue`
  ([Apple HIG: Toggles, iOS and iPadOS](https://developer.apple.com/design/human-interface-guidelines/toggles#iOS-iPadOS),
  [SwiftUI: isToggle](https://developer.apple.com/documentation/swiftui/accessibilitytraits/istoggle),
  [SwiftUI: Toggle(sources:isOn:)](https://developer.apple.com/documentation/swiftui/toggle/init%28sources:ison:label:%29),
  [SwiftUI: accessibilityValue](https://developer.apple.com/documentation/swiftui/view/accessibilityvalue%28_:%29),
  [UIKit: toggleButton](https://developer.apple.com/documentation/uikit/uiaccessibilitytraits/togglebutton)).
- Full Keyboard Access reaches and activates the box: use the native toggle and test with it on. On iPadOS, add no
  keyboard navigation of your own to the control. Apple names no key for a toggle, so none is named here
  ([Apple HIG: Keyboards, best practices](https://developer.apple.com/design/human-interface-guidelines/keyboards#Best-practices),
  [Apple HIG: Accessibility, speech](https://developer.apple.com/design/human-interface-guidelines/accessibility#Speech)).
- Apple's guidance on toggles asks to identify clearly what the control affects and never to
  rely on color alone for the state
  ([Apple HIG: Toggles, best practices](https://developer.apple.com/design/human-interface-guidelines/toggles#Best-practices)).
- The Checkbox keeps its drawn row and its hit region reaches Apple's 44 by 44 pt default control
  size, centred on the row, over the space around it, which the layout keeps clear of other
  controls ([Apple HIG: Accessibility, mobility](https://developer.apple.com/design/human-interface-guidelines/accessibility#Mobility)).

### Android

- The Checkbox is Compose's `Checkbox`; for the mixed state, `TriStateCheckbox` with
  `ToggleableState.Indeterminate`, the row carrying `triStateToggleable` with the `Checkbox` role
  and the box's `onClick` set to `null`. With Views, the node's checked state is
  `CHECKED_STATE_PARTIAL`
  ([Jetpack Compose: Checkbox](https://developer.android.com/develop/ui/compose/components/checkbox),
  [TriStateCheckbox](https://developer.android.com/reference/kotlin/androidx/compose/material3/TriStateCheckbox.composable),
  [ToggleableState](https://developer.android.com/reference/kotlin/androidx/compose/ui/state/ToggleableState),
  [AccessibilityNodeInfo: CHECKED_STATE_PARTIAL](https://developer.android.com/reference/android/view/accessibility/AccessibilityNodeInfo#CHECKED_STATE_PARTIAL)).
- With a hardware keyboard, a D-pad or Switch Access, focus navigation reaches the box in a logical
  order: Tab and Shift+Tab move forward and back in appearance order, the arrow keys and the D-pad
  move in two dimensions. No activation key is named: Compose names Space and Enter for clickable
  elements only ([Orange: Android keyboard navigation](https://a11y-guidelines.orange.com/en/mobile/android/development/focus-navigation/#keyboard-navigation-order),
  [Jetpack Compose: focus traversal order](https://developer.android.com/develop/ui/compose/touch-input/focus/change-focus-traversal-order#one-dimensional-focus-traversal),
  [two-dimensional traversal](https://developer.android.com/develop/ui/compose/touch-input/focus/change-focus-traversal-order#two-dimensional-focus-traversal)).
- Lift the toggle to the row with the `toggleable` modifier and the `Checkbox` role, so the
  label and the box form one element whose state is announced; Compose extends that row's touch
  target outside its bounds to 48 dp, and the layout keeps it clear of other targets so touch
  areas never overlap
  ([Jetpack Compose: interactive elements](https://developer.android.com/develop/ui/compose/accessibility/api-defaults#interactive-elements),
  [Jetpack Compose: minimum touch target sizes](https://developer.android.com/develop/ui/compose/accessibility/api-defaults#minimum-target-sizes),
  [Jetpack Compose: state description](https://developer.android.com/develop/ui/compose/accessibility/semantics#state-description),
  [Android accessibility: use large, simple controls](https://developer.android.com/guide/topics/ui/accessibility/apps#large-controls)).

### Desktop

- On macOS the Checkbox is the native checkbox: SwiftUI's `Toggle` with the `checkbox` toggle
  style, `Toggle(sources:isOn:)` for the mixed state, or AppKit's `NSButton` with
  `allowsMixedState` and the `mixed` state
  ([Apple HIG: Toggles, macOS](https://developer.apple.com/design/human-interface-guidelines/toggles#macOS),
  [SwiftUI: checkbox toggle style](https://developer.apple.com/documentation/swiftui/togglestyle/checkbox),
  [AppKit: allowsMixedState](https://developer.apple.com/documentation/appkit/nsbutton/allowsmixedstate),
  [AppKit: mixed](https://developer.apple.com/documentation/appkit/nscontrol/statevalue/mixed)).
- On Windows it is the WinUI `CheckBox`, with `IsThreeState` set and `IsChecked` null for the
  mixed state, which UI Automation exposes as the CheckBox control type, its Toggle pattern in
  `ToggleState_Indeterminate`. Microsoft keeps that state for some but not all sub-items, never
  a third choice of its own
  ([Windows: CheckBox](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/checkbox),
  [WinUI: CheckBoxAutomationPeer](https://learn.microsoft.com/en-us/windows/windows-app-sdk/api/winrt/microsoft.ui.xaml.automation.peers.checkboxautomationpeer),
  [ToggleState](https://learn.microsoft.com/en-us/windows/windows-app-sdk/api/winrt/microsoft.ui.xaml.automation.togglestate)).
- On macOS, Full Keyboard Access lets people navigate to the box and toggle it with the keyboard
  alone; Tab and Shift-Tab move through the key view loop. Use the native control and keep the standard
  keyboard shortcuts ([Apple HIG: Keyboards, best practices](https://developer.apple.com/design/human-interface-guidelines/keyboards#Best-practices),
  [Apple HIG: standard keyboard shortcuts](https://developer.apple.com/design/human-interface-guidelines/keyboards#Standard-keyboard-shortcuts),
  [AppKit: nextKeyView](https://developer.apple.com/documentation/appkit/nsview/nextkeyview)).
- On Windows, Tab follows the tab order, the order the controls are added, and skips a disabled box;
  Shift+Tab goes back; Space toggles the focused box, as it invokes any focused control
  ([Windows: keyboard accessibility](https://learn.microsoft.com/en-us/windows/apps/design/accessibility/keyboard-accessibility#keyboard-navigation-among-ui-elements),
  [Windows: keyboard interactions, navigation](https://learn.microsoft.com/en-us/windows/apps/develop/input/keyboard-interactions#navigation),
  [Space key](https://learn.microsoft.com/en-us/windows/apps/develop/input/keyboard-interactions#space-key)).
- On macOS the row's hit region reaches Apple's 20 by 20 pt minimum control size: it grows to
  20 pt at small and is the row itself at medium and large ([Apple HIG: Accessibility, mobility](https://developer.apple.com/design/human-interface-guidelines/accessibility#Mobility)).
- On Windows with touch it reaches Microsoft's 7.5 mm touch target, 40 by 40 epx, the same way
  ([Windows: guidelines for touch targets](https://learn.microsoft.com/en-us/windows/apps/develop/input/guidelines-for-targeting)).
- On Windows the asterisk of a required checkbox stays in its UI Automation Name, the label as
  shown ("I accept the terms*")
  ([UI Automation: Name property](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-automation-element-propids)).

## Related

- Switch (a setting that takes effect immediately)
- Radio group (exactly one choice)
- Select (one choice among many options)
