---
name: judge-accessibility-fix
description: Use when you edit markup to fix an accessibility issue (aria-label, alt text, roles, aria-hidden, tabindex, lang, label associations). Judge the changed page with Hexorcist before you say the fix is done.
---

# Judge an accessibility fix before you call it done

An accessibility fix can satisfy an automated checker and still leave a screen reader announcing something wrong or useless. Hexorcist shows both views for the page you changed. Use it every time you edit markup for accessibility.

## When to use

You changed HTML for accessibility: an `aria-label` or `aria-labelledby`, an `alt`, a `role`, `aria-hidden`, a `tabindex`, a `lang`, a `label[for]`, or a link or button name.

## Steps

1. Finish the edit.
2. Call the `hexorcist-judge` server on the changed page:
   - `check` with `path` (the file, relative to the repository root), or
   - `check_html` with `html` (the full changed markup), or
   - `check` with `html` for a fragment.
   Pass `lang` only if the user reads another language.
3. Read each finding in two views:
   - **What the checker sees**: why an automated checker is satisfied (for example "has an accessible name").
   - **What a screen reader would say (approximate)**: what a person would hear (for example "Send, button" when the screen shows "Submit").
4. For a finding with `"verdict": "possessed"`, call `explain` with its `rule` to get the fix hint, change the markup, and call `check` again.
5. Optionally call `speak` with the changed `html` (and a `selector`) to read the approximate spoken lines before and after.
6. Report the result to the user with the remaining findings, if any.

## Rules

- Never say a fix is done while a possessed finding remains. Fix the markup and judge again. Do not delete a rule, lower a threshold or change a test to make a finding go away.
- A page with no possessed finding is not proof of conformance. Do not claim WCAG conformance.
- The spoken text is approximate. It is built from role and accessible name. It is not a recording of NVDA, VoiceOver or JAWS, so never present it as one. Say "approximate" whenever you quote it.
- Prefer the visible text as the accessible name. An `aria-label` that does not contain the visible text (WCAG 2.5.3) is the most common possessed fix.
- The tools only read. They send nothing over the network.
