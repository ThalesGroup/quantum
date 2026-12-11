---
component: checkbox-group
title: Checkbox group
summary: Lets people pick any number of options from a short, visible set, under one legend.
order: 20
---

## Overview

A checkbox group is the grouped form of the Checkbox: a legend names the set, each option has
its own label and can be checked independently, and the group carries the shared help text and
the message. It is built like the Radio group, with one difference that matters: any
number of options can be on, including none.

This page applies to every platform. Where a platform differs, the difference sits under a
sub-heading named after it (Web, iOS, Android, Desktop); everything else holds everywhere.

## When to use

- Several options can be chosen at once from a short list (notification channels, columns to
  show, days of the week).
- The options need a common name that one checkbox alone would not carry.

The group has no option that checks or unchecks all the others. When people need one, place a
Checkbox above the group: the application sets it indeterminate while only some options are
checked, and activating it checks or unchecks them all
([Apple HIG: Toggles, checkboxes](https://developer.apple.com/design/human-interface-guidelines/toggles#Checkboxes),
[APG: Checkbox example (mixed-state)](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/examples/checkbox-mixed/)).

## When not to use

- **Exactly one option.** Use a Radio group.
- **One option on its own.** Use a Checkbox.
- **Many options.** Use a Select with multiple selection, or a searchable list.

## Orientation and sizes

Orientation is the Radio group's: vertical by default, horizontal for two or three short options.
The sizes are the Checkbox's: small (16 px boxes), medium (20 px boxes, the default) or large
(24 px boxes, next to large fields; the Radio group has no large yet). The description sits 2 px under
the legend, and the heading, the legend with or without its description, 6 px above the options
([Forms: spacing](/foundations/forms#spacing)). In a column, options that are labels alone stand 4 px
apart, close enough to read as one list; as soon as one option has a description, every option is 6 px
apart, so each help stays closer to its own label than to the next option. The message sits 8 px under the
last option, further than the options from each other, so it reads as the whole group's and not as the
last option's. In a row, options stand 16 px apart side by side; when the row wraps, its lines are as
close as a column's options, so they still read as one list. The Radio group still spaces its options 4 px
apart, its description 4 px above them, its message 6 px under them and its wrapped lines 16 px apart.

When people raise the text size (Dynamic Type on iOS, the font size on Android, text scaling on
Windows), the label grows and the box grows with it, as an icon next to its text: at twice the text
size a medium box is 40 px beside a 38 px line, still centred on the first line. The border, the gaps
and the minimum target stay as they are. The legend, the option labels and descriptions, the description and the message wrap onto as many lines as they need, and a word
longer than the line, such as an email address, breaks instead of spilling out
([WCAG 1.4.4 Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text),
[Apple HIG: Dynamic Type](https://developer.apple.com/design/human-interface-guidelines/typography#Supporting-Dynamic-Type)).
On the web, text and box are px lengths that zoom enlarges together.

By default the message starts with the severity icon, the Alert's `error` glyph at 16 px, named
"Error", in the message's color: `severityIcon`, a choice the form makes once for all its controls
([Forms foundation](/foundations/forms/guidelines)). With `none` there is no icon and the message's
own words say the error. A checkbox group never draws the icon after its box, where its options follow it: a
form set to `after-control` shows it in the message.

## Intent

The checked boxes are filled with the accent color of the group's `intent`, the Checkbox's: neutral
(the default) for a group among others, brand set on purpose for a group the form wants seen first,
so the brand stays for the one control that should stand out. Every option of a group takes the same intent
([Forms: choice controls take an accent](/foundations/forms#choice-controls-take-an-accent)).

## Required mark

A form says once which of its fields carry a mark (**Marked fields**), the same for all its
controls, and the group draws its own from **Required**, as the Text field does. By default the form
marks the optional ones: a group that is not required ends its legend with "(optional)", a required one carries nothing, and the form says once, before its
first field, "All fields are required unless marked optional." When most fields are optional, the
form marks the required ones with "(required)" instead. A group outside a submitted form, such as a filter applied at once, carries no mark (**Marked fields** none). The rule is the
[Forms foundation](/foundations/forms/guidelines)'s.

The mark follows the legend after a word space, at its size but regular and in the description's
color. On the web its "(required)" stays in the group's name: no state says that a group is required, so the word is the only way to say it. Android and Windows mark a required group with an asterisk instead, in the error
message's red; the web, iOS and macOS keep the words. In Figma the component draws the web's mark:
**Mark** shows it and **Mark text** holds its words.

## States

States belong to the options; the group passes its disabled and severity properties down to
them.

| State | How it happens | What changes |
| --- | --- | --- |
| Default | Resting, unchecked. | An outlined, empty box. |
| Hover | A pointer rests over a box or its label. Needs a pointing device: there is no hover on touch. | The empty box takes a light tint. A checked box does not change. |
| Focus visible | Keyboard focus on a box. | The shared focus ring appears 2 px outside it, inside the gap between two options. Pointer focus shows no ring. |
| Checked | The option's `checked` property, or activation. | The box fills with the accent color of the group's intent and shows a check mark. |
| Error | The group's `severity` property set to error, after validation. | Every box border takes the error color, every unchecked box the subtle error fill (a checked box keeps the fill of its intent); the message is shown, in the error color. A group of choices has no warning or success. |
| Disabled | The group's `disabled` property, or an option's. | Box, label and description drop to the shared disabled colors, and the legend and the group's description with a disabled group; a message keeps its color. |

## Content

- The legend names the set: **Notifications**, **Which days suit you?**
- Option labels are short, parallel and positive: **Email**, **Push**, **Text message**.
- Say when a choice is required or limited in the description: **Choose at least one**,
  **Choose up to three**. The message of an error says what to do.
- A required group asks for at least one option, never all of them. A set of consents that must
  all be accepted (**I accept the terms**, **I accept the privacy policy**) is not a group: each
  is a separate required Checkbox.

## Accessibility

The Specification tab lists the full accessibility contract, grouped into what holds on every
platform and what is specific to one. Each statement there links the source it comes from.
This section explains the decisions behind it.

- **The platform's own checkboxes in a named group.** Each option exposes its role and checked
  state, and the group exposes its legend first. iOS and iPadOS have no checkbox control: there
  each option is the platform's toggle drawn as a box, never a switch (see the Checkbox)
  ([WCAG 4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html),
  [APG Checkbox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/),
  [WAI tutorial: Grouping controls](https://www.w3.org/WAI/tutorials/forms/grouping/)).
- **Every box is a tab stop, on every platform.** Unlike radios, checkboxes are independent: on
  every platform that names a key, each option is its own stop, and the native checkboxes provide
  it, so the keys are the platform's ([WCAG 2.1.1 Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html), [EN 301 549, 11.2.1.1.1](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/03.02.01_60/en_301549v030201p.pdf#page=70) for native software). On the web, Tab visits each one
  and Space toggles it ([APG keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/#keyboardinteraction)); the other platforms' keys are listed below, from each
  platform's own documentation.
- **Labels, descriptions and errors** work as in the Radio group: the visible legend and labels
  are the names, descriptions and the message are read as descriptions
  ([WCAG 3.3.2 Labels or Instructions](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html),
  [WCAG 1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html),
  [WCAG 3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html),
  [WAI tutorial: Labeling controls](https://www.w3.org/WAI/tutorials/forms/labels/)).
- **The box is the boundary**, with the same contrast reasoning and ratios as the Checkbox
  ([WCAG 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html#boundaries),
  [WCAG 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html),
  [WCAG 1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)).
- **Focus, target size and motion** follow the Checkbox: each option is one target, its hit
  region at least 24 px tall, and each option at least 20 px tall with 4 px between options (18 px
  with 6), so small options stand 24 px apart and two regions never overlap
  ([WCAG 2.4.7 Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html),
  [WCAG 2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html),
  [WCAG 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html),
  [WCAG 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)).

### Web

- The implementation renders a `<fieldset>` with a `<legend>` and `<input type="checkbox">`
  elements sharing one `name`, each with a `<label for>`; help text and the message are
  referenced by `aria-describedby`, and a group in error sets `aria-invalid="true"` on the boxes
  ([ARIA in HTML: fieldset](https://www.w3.org/TR/html-aria/#el-fieldset),
  [ARIA in HTML: input type=checkbox](https://www.w3.org/TR/html-aria/#el-input-checkbox),
  [ARIA1](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA1),
  [ARIA21](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA21)).
- A required group puts `required` on no box: on a checkbox it requires that very box, so the
  browser would ask for one given option, or for all of them, never for one of several
  ([HTML: Checkbox state](https://html.spec.whatwg.org/multipage/input.html#checkbox-state-(type=checkbox))).
  The product checks the group when the form is submitted and says "Choose at least one" in its
  message. A "(required)" in the legend stays in the group's name: no state says that a group is
  required, since `aria-required` is not supported on the `group` role of a fieldset
  ([WAI-ARIA 1.2: aria-required](https://www.w3.org/TR/wai-aria-1.2/#aria-required),
  [HTML-AAM: fieldset](https://www.w3.org/TR/html-aam-1.0/#el-fieldset)).
- Disabling the group uses the fieldset's `disabled` attribute
  ([HTML: fieldset disabled](https://html.spec.whatwg.org/multipage/form-elements.html#attr-fieldset-disabled));
  the focus ring uses `:focus-visible`
  ([MDN: :focus-visible](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:focus-visible)).
- The color transitions of the boxes are switched off under
  [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion).

### iOS

- iOS and iPadOS have no checkbox control: each option is a toggle drawn as a box, a SwiftUI
  `Toggle` with a toggle style that draws the box, or in UIKit a control with the `toggleButton`
  trait and its state in `accessibilityValue`
  ([Apple HIG: Toggles, iOS and iPadOS](https://developer.apple.com/design/human-interface-guidelines/toggles#iOS-iPadOS),
  [SwiftUI: isToggle](https://developer.apple.com/documentation/swiftui/accessibilitytraits/istoggle),
  [UIKit: toggleButton](https://developer.apple.com/documentation/uikit/uiaccessibilitytraits/togglebutton)).
- Full Keyboard Access reaches and activates each option: use the native toggle and test with it on. On iPadOS, add no
  keyboard navigation of your own to the control. Apple names no key for a toggle, so none is named here
  ([Apple HIG: Keyboards, best practices](https://developer.apple.com/design/human-interface-guidelines/keyboards#Best-practices),
  [Apple HIG: Accessibility, speech](https://developer.apple.com/design/human-interface-guidelines/accessibility#Speech)).
- Each option keeps its drawn row and its hit region, the whole option, reaches the 44 by 44 pt
  default control size, centred on the row; the state is never shown by color alone. Each option
  is at least 40 pt tall with 4 pt between options, so two hit regions meet in the middle of the
  gap and never overlap: options stand 44 pt apart
  ([Apple HIG: Toggles, best practices](https://developer.apple.com/design/human-interface-guidelines/toggles#Best-practices),
  [Apple HIG: Accessibility, mobility](https://developer.apple.com/design/human-interface-guidelines/accessibility#Mobility)).

### Android

- Each option is Compose's `Checkbox`, its row carrying `toggleable` with the `Checkbox` role
  ([Jetpack Compose: Checkbox](https://developer.android.com/develop/ui/compose/components/checkbox)).
- With a hardware keyboard, a D-pad or Switch Access, focus navigation reaches each option, one focus target each, in a logical
  order: Tab and Shift+Tab move forward and back in appearance order, the arrow keys and the D-pad
  move in two dimensions. No activation key is named: Compose names Space and Enter for clickable
  elements only ([Orange: Android keyboard navigation](https://a11y-guidelines.orange.com/en/mobile/android/development/focus-navigation/#keyboard-navigation-order),
  [Jetpack Compose: focus traversal order](https://developer.android.com/develop/ui/compose/touch-input/focus/change-focus-traversal-order#one-dimensional-focus-traversal),
  [two-dimensional traversal](https://developer.android.com/develop/ui/compose/touch-input/focus/change-focus-traversal-order#two-dimensional-focus-traversal)).
- Lift the toggle to each option's row with the `toggleable` modifier and the `Checkbox` role;
  Compose extends the row's touch target outside its bounds to 48 dp, and each option is at least
  44 dp tall with 4 dp between options, so the touch areas meet and never overlap
  ([Jetpack Compose: interactive elements](https://developer.android.com/develop/ui/compose/accessibility/api-defaults#interactive-elements),
  [Jetpack Compose: minimum touch target sizes](https://developer.android.com/develop/ui/compose/accessibility/api-defaults#minimum-target-sizes),
  [Android accessibility: use large, simple controls](https://developer.android.com/guide/topics/ui/accessibility/apps#large-controls)).

### Desktop

- On macOS each option is the native checkbox, SwiftUI's `Toggle` with the `checkbox` toggle
  style or AppKit's checkbox button; on Windows the WinUI `CheckBox`, exposed to UI Automation as
  the CheckBox control type with the Toggle pattern
  ([Apple HIG: Toggles, macOS](https://developer.apple.com/design/human-interface-guidelines/toggles#macOS),
  [SwiftUI: checkbox toggle style](https://developer.apple.com/documentation/swiftui/togglestyle/checkbox),
  [Windows: CheckBox](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/checkbox),
  [WinUI: CheckBoxAutomationPeer](https://learn.microsoft.com/en-us/windows/windows-app-sdk/api/winrt/microsoft.ui.xaml.automation.peers.checkboxautomationpeer)).
- On macOS, Full Keyboard Access lets people navigate to each option and toggle it with the keyboard
  alone; Tab and Shift-Tab move through the key view loop. Use the native control and keep the standard
  keyboard shortcuts ([Apple HIG: Keyboards, best practices](https://developer.apple.com/design/human-interface-guidelines/keyboards#Best-practices),
  [Apple HIG: standard keyboard shortcuts](https://developer.apple.com/design/human-interface-guidelines/keyboards#Standard-keyboard-shortcuts),
  [AppKit: nextKeyView](https://developer.apple.com/documentation/appkit/nsview/nextkeyview)).
- On Windows, Tab visits each check box in the tab order and skips a disabled one: a single tab
  stop is for radio buttons, not check boxes; Shift+Tab goes back; Space toggles the focused option
  ([Windows: keyboard interactions, tab stops](https://learn.microsoft.com/en-us/windows/apps/develop/input/keyboard-interactions#tab-stops),
  [single tab stop](https://learn.microsoft.com/en-us/windows/apps/develop/input/keyboard-interactions#assign-single-tab-stop-to-familiar-ui-patterns),
  [navigation](https://learn.microsoft.com/en-us/windows/apps/develop/input/keyboard-interactions#navigation),
  [Space key](https://learn.microsoft.com/en-us/windows/apps/develop/input/keyboard-interactions#space-key)).
- On macOS each option's hit region reaches Apple's 20 by 20 pt minimum control size, so the
  options keep their 4 pt ([Apple HIG: Accessibility, mobility](https://developer.apple.com/design/human-interface-guidelines/accessibility#Mobility)).
- On Windows with touch each option's hit region reaches Microsoft's 7.5 mm touch target, 40 by
  40 epx, the same way ([Windows: guidelines for touch targets](https://learn.microsoft.com/en-us/windows/apps/develop/input/guidelines-for-targeting)).
- On Windows the asterisk of a required group stays in its UI Automation Name, the legend as
  shown ("Notify me by*")
  ([UI Automation: Name property](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-automation-element-propids)).

## Related

- Checkbox (one option on its own)
- Radio group (exactly one option)
