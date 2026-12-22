---
component: radio-group
title: Radio group
summary: Lets people choose exactly one option from a short, visible set.
order: 11
---

## Overview

A radio group shows every option at once under a legend that names the choice, and lets
people check exactly one of them. Checking an option unchecks the previous one, so the group
always has at most one answer. The group is the component: the options are its repeated part,
each with a label, an optional description, a value and its own disabled state.

By default no option is selected. A product may preselect a safe default. Once a person
chooses a radio, selecting it again does not clear it: offer an explicit **None** option
when returning to no preference is needed.

This page applies to every platform. Where a platform differs, the difference sits under a
sub-heading named after it (Web, iOS, Android, Desktop); everything else holds everywhere.
On iOS and iPadOS the choice uses a platform-style list rather than the radio's circle and dot;
the radio-specific appearance and spacing below describe the other platforms.

## When to use

- Exactly one choice among two to about six options that people should read side by side
  (delivery method, plan, frequency).
- The options carry a short explanation each (price, delay) that a dropdown would hide.
- A yes / no / not sure question in a form.

## When not to use

- **Several options can be chosen.** Use Checkboxes.
- **Many options**, or options people already know. Use a Select: it saves space and shows
  the current choice.
- **An on / off setting that applies immediately.** Use a Switch.
- **A single option.** A radio button cannot be unchecked: use a Checkbox.

## Orientation

| Orientation | Use for |
| --- | --- |
| Vertical | The default: one option per line, easy to scan, with room for descriptions. |
| Horizontal | Two or three short options on one line (Yes / No / Not sure). Avoid it when options have descriptions or wrap to several lines. |

## Sizes

| Size | Use for |
| --- | --- |
| Small | Dense panels and tables, with a 14 px label. |
| Medium | Forms and settings, the default, with a 16 px label. |
| Large | Larger radios for spacious forms, with a 16 px label. |

The option descriptions and the group's description use the same text size as the descriptions
of other fields of that size (the Forms foundation's anatomy). The exact values are tokens
(Tokens tab).

Option labels use a tight line height. For wrapped labels with stacked marks on capitals,
such as Vietnamese, a product may use the normal line height to avoid marks touching.

## Intent

The selected radio uses the neutral accent by default. Choose brand to make the group stand
out among other choice controls.

## Legend, descriptions and message

The legend names the choice and is announced first. A description under the legend helps for
the whole choice; a description under an option explains that option. When the group shows
an error, the message appears last and says what to do; every radio is described by it.

By default the message starts with the severity icon, the Alert's `error` glyph at 16 px, named
"Error", in the message's color: `severityIcon`, a choice the form makes once for all its controls
([Forms foundation](/foundations/forms/guidelines)). With `none` there is no icon and the message's
own words say the error. A radio group never draws the icon after its box, where its options follow it: a
form set to `after-control` shows it in the message.

The description sits 2 px under the legend, so the two read as one heading. The heading stands
6 px above the options; the message sits 8 px below them. Label-only options are 4 px apart in a
column at small and 6 px apart at medium and large; if any option has a description, every option
is 6 px apart at every size. In a row, options are 16 px apart; wrapped lines use the column gap
for their size, or 6 px if any option has a description. Each option description sits 2 px under its label
([Forms: spacing](/foundations/forms#spacing)).

## Required mark

A form says once which of its fields carry a mark (**Marked fields**), the same for all its
controls, and the group draws its own from **Required**, as the Text field does. By default the form
marks the optional ones: a group that is not required ends its legend with "(optional)", a required one carries nothing, and the form says once, before its
first field, "All fields are required unless marked optional." When most fields are optional, the
form marks the required ones with "(required)" instead. A group outside a submitted form, such as a time range applied at once, carries no mark (**Marked fields** none). The rule is the
[Forms foundation](/foundations/forms/guidelines)'s.

The mark follows the legend after a word space, at its size but regular and in the description's
color. On the web its "(required)" is hidden from assistive technology, the required radios saying it. Android and Windows mark a required group with an asterisk instead, in the error
message's red; the web, iOS and macOS keep the words. In Figma the component draws the web's mark:
**Mark** shows it and **Mark text** holds its words.

## States

States belong to the options; the group as a whole only passes its disabled and severity
properties down to them. The radio rendering in this table applies outside iOS and iPadOS,
where a selected row shows a checkmark instead.

| State | How it happens | What changes |
| --- | --- | --- |
| Default | Resting, unchecked. | An outlined, empty circle. |
| Hover | A pointer rests over a radio or its label. Needs a pointing device: there is no hover on touch. | The empty circle takes a light tint. A checked radio does not change. |
| Focus visible | Keyboard focus on a radio. | The shared focus ring appears 2 px outside it. Pointer focus shows no ring. |
| Checked | The option's `checked` property, or activation. | The circle fills with the intent's accent color and shows a dot. |
| Error | The group's `severity` property set to error, after validation. | Every radio border takes the error color, every unchecked radio the subtle error fill (a checked radio keeps its intent's fill); the message is shown, in the error color. A group of choices has no warning or success. |
| Disabled | The group's `disabled` property, or an option's. | Radio, label and description drop to the shared disabled colors. |

## Content

- The legend is the question or the thing chosen: **Delivery method**, **How often should
  we email you?**
- Option labels are short, parallel and mutually exclusive: **Standard**, **Express**,
  **Pickup**. Sentence case, no trailing punctuation.
- Costs, delays and consequences go to the option's description.
- Order options logically, and offer a neutral option (**None**, **Not sure**) when people
  may have no preference. Pre-check the most common option only when a default is safe.
- The message of an error says what to do, under the legend it relies on: **Choose one**

## Accessibility

The Specification tab lists the full accessibility contract, grouped into what holds on every
platform and what is specific to one. Each statement there links the source it comes from.
This section explains the decisions behind it.

- **A named group.** The platform's controls expose each option's role
  and selected state, and the group exposes its name, so the first thing people hear is the
  question, then the options
  ([WCAG 4.1.2 Name, Role, Value](https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html),
  [APG Radio group pattern](https://www.w3.org/WAI/ARIA/apg/patterns/radio/),
  [WAI tutorial: Grouping controls](https://www.w3.org/WAI/tutorials/forms/grouping/)).
- **Labels and instructions.** The visible legend and the visible option labels are the
  labels the group needs; descriptions and the message are read as descriptions after an
  option's name, not as part of it
  ([WCAG 3.3.2 Labels or Instructions](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html),
  [WCAG 1.3.1 Info and Relationships](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html),
  [WAI tutorial: Labeling controls](https://www.w3.org/WAI/tutorials/forms/labels/),
  [APG: describing with aria-describedby](https://www.w3.org/WAI/ARIA/apg/practices/names-and-descriptions/#describing_with_aria-describedby)).
- **An initial choice.** A group may start with no option selected. On the web, a required
  group must have a selection to pass form validation; an optional group with no selection
  contributes no value to the form
  ([WAI radio group pattern](https://www.w3.org/WAI/ARIA/apg/patterns/radio/),
  [MDN radio inputs](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/radio)).
- **The radio is the boundary.** On platforms using radios, its border, fill and dot need 3:1 against adjacent colors in
  both modes. The unchecked border uses the same Forms family color as other fields
  ([WCAG 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html#boundaries)).
  Text needs 4.5:1 ([WCAG 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html));
  the error text passes on every surface (5.79:1 on the level 1 surface in light mode, the lowest).
- **Never color alone.** A dot or checkmark shows the choice; the error is text, not only red borders
  ([WCAG 1.4.1 Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html),
  [WCAG 3.3.1 Error Identification](https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html),
  [WAI tutorial: User notifications](https://www.w3.org/WAI/tutorials/forms/notifications/)).
- **Keyboard.** On the web outside a toolbar, Tab enters on the checked option (or the first),
  Space checks the focused option, and the arrow keys move the check through the options,
  wrapping around. When none is checked, some browsers put focus on the last option when
  entering with Shift+Tab. On Windows, RadioButtons does not wrap, and Ctrl+arrows moves focus
  without choosing. Other platforms follow their own keyboard interactions
  ([WCAG 2.1.1 Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html),
  [APG keyboard interaction](https://www.w3.org/WAI/ARIA/apg/patterns/radio/#keyboardinteraction),
  [Windows RadioButtons](https://learn.microsoft.com/en-us/windows/apps/develop/ui/controls/radio-button#navigating-a-radiobuttons-group),
  [Android focus](https://developer.android.com/develop/ui/compose/touch-input/focus),
  [Apple keyboards](https://developer.apple.com/design/human-interface-guidelines/keyboards#Best-practices)).
  Keyboard focus is visible; radio controls show the shared ring
  ([WCAG 2.4.7 Focus Visible](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html),
  [WCAG 2.4.13 Focus Appearance](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html)).
- **Target size.** Each option has a pointer target at least 24 by 24 CSS pixels on the web.
  Adjacent targets do not overlap
  ([WCAG 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- **Text resizing.** Text wraps without clipping, including long words. On platforms where text
  size can be raised, radio circles and dots grow with their labels; the iOS and iPadOS list
  supports Dynamic Type. On the web, browser zoom enlarges text and radios together
  ([WCAG 1.4.4 Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html),
  [Apple typography](https://developer.apple.com/design/human-interface-guidelines/typography#Supporting-Dynamic-Type),
  [Windows text wrapping](https://learn.microsoft.com/en-us/windows/apps/develop/input/text-scaling#use-text-wrapping)).
- **Motion.** The color transition is dropped when people ask for less motion
  ([WCAG 2.3.3 Animation from Interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html),
  a AAA criterion adopted as extra quality).

### Web

- The implementation renders a `<fieldset>` with a `<legend>`, and `<input type="radio">`
  elements sharing one `name`, each with a `<label for>`
  ([ARIA in HTML: fieldset](https://www.w3.org/TR/html-aria/#el-fieldset),
  [ARIA in HTML: input type=radio](https://www.w3.org/TR/html-aria/#el-input-radio),
  [HTML: radio button group](https://html.spec.whatwg.org/multipage/input.html#radio-button-group)).
  The browser keeps one option checked and moves the check with the arrow keys. It never sets
  `aria-checked`, which ARIA in HTML forbids on a native radio.
- Help text and the message are referenced by `aria-describedby` from every radio
  ([ARIA1](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA1)); a group in error sets
  `aria-invalid="true"` on them ([ARIA21](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA21)).
- Disabling the group uses the fieldset's `disabled` attribute, which disables every radio
  ([HTML: fieldset disabled](https://html.spec.whatwg.org/multipage/form-elements.html#attr-fieldset-disabled)).
- The focus ring uses `:focus-visible`
  ([MDN: :focus-visible](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:focus-visible)),
  and the transition is switched off under
  [prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion).
- Each option's pointer target includes its radio, the space next to it, its label and the
  side of its description.

### iOS

- Present the options as an exclusive list with a checkmark on the selected row. Expose the
  selected state to accessibility services; the checkmark is an indicator, not a separate
  touch target. Support Full Keyboard Access
  ([Apple HIG: Lists and tables](https://developer.apple.com/design/human-interface-guidelines/lists-and-tables),
  [UIKit: selection lists](https://developer.apple.com/documentation/uikit/handling-row-selection-in-a-table-view),
  [UIKit: selected accessibility trait](https://developer.apple.com/documentation/uikit/uiaccessibilitytraits/selected),
  [Apple HIG: Keyboards](https://developer.apple.com/design/human-interface-guidelines/keyboards#Best-practices)).
- Each option has a 44 by 44 pt hit region, centred on its drawn row. Adjacent hit regions do
  not overlap, and the state is never shown by color alone
  ([Apple HIG: Toggles, best practices](https://developer.apple.com/design/human-interface-guidelines/toggles#Best-practices),
  [Apple HIG: Accessibility, mobility](https://developer.apple.com/design/human-interface-guidelines/accessibility#Mobility)).

### Android

- Lift the selection to the row with the `selectable` modifier and the `RadioButton` role, so
  the label and the radio form one element whose state is announced. Each option has a 48 dp
  hit region; reserve enough space that adjacent regions do not overlap
  ([Jetpack Compose: interactive elements](https://developer.android.com/develop/ui/compose/accessibility/api-defaults#interactive-elements),
  [Jetpack Compose: minimum touch target sizes](https://developer.android.com/develop/ui/compose/accessibility/api-defaults#minimum-target-sizes),
  [Jetpack Compose: state description](https://developer.android.com/develop/ui/compose/accessibility/semantics#state-description),
  [Android accessibility: use large, simple controls](https://developer.android.com/guide/topics/ui/accessibility/apps#large-controls)).

### Desktop

- On macOS, each option's hit region reaches 20 by 20 pt; on Windows with touch, it reaches
  40 by 40 epx at 1.0x scale. Adjacent regions do not overlap
  ([Apple HIG: Accessibility, mobility](https://developer.apple.com/design/human-interface-guidelines/accessibility#Mobility),
  [Windows: Targeting](https://learn.microsoft.com/en-us/windows/apps/develop/input/guidelines-for-targeting)).

## Related

- Checkbox (any number of options)
- Select (one option among many)
- Switch (an on / off setting applied immediately)
