# MedConnect UI — S1

The web app keeps Tailwind CSS 3 and React 18. shadcn/ui components live in source,
not in an opaque component package. `components.json` configures the shadcn CLI;
`src/lib/utils.ts` provides `cn()`. Button uses Radix Slot and
class-variance-authority. Input, Card and Alert follow the shadcn composition
pattern with MedConnect styling. ErrorMessage is our small field-error component.

Configuration reference: https://ui.shadcn.com/docs/components-json
For additional components, run the shadcn CLI from `apps/web` and review its diff
for Tailwind 3 compatibility. Do not overwrite these customized primitives blindly.

## Use components

```tsx
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/text-input';
import { ErrorMessage } from '@/components/ui/error-message';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/feedback-alert';

<Card>
  <CardHeader><CardTitle>Autentificare</CardTitle></CardHeader>
  <CardContent>
    <label htmlFor="email">Email</label>
    <Input id="email" name="email" type="email" autoComplete="email"
      aria-invalid={!!error} aria-describedby={error ? 'email-error' : undefined} />
    <ErrorMessage id="email-error">{error}</ErrorMessage>
    <Button type="submit">Intră în cont</Button>
  </CardContent>
</Card>
```

`error` is a string provided by the consuming form's validation logic. Input is
a native input: standard props, refs and react-hook-form `register()` work.
Always provide a label. Set `aria-invalid` and connect error IDs as above.
ErrorMessage renders nothing without content and otherwise announces `role="alert"`.
Use Alert with a title and description for page-level failures.

Button variants: default, secondary, outline, ghost, link, destructive.
Sizes: default, sm, lg, icon. Icon-only actions need `aria-label`.
Buttons default to `type="button"`; opt into `type="submit"` in forms.
Use `<Button asChild><a href="/search">Caută</a></Button>` for links instead of
nesting interactive elements. Use native buttons for disabled actions; `disabled`
does not disable an anchor rendered with `asChild`.

Card exports Header, Title, Description, Content and Footer. Pass `className`
to customize layout; `cn()` resolves conflicting Tailwind utilities.

## Theme

`src/styles/globals.css` contains the light/dark tokens. Light-mode values follow
Demo 1: primary #136754, page #F6F9F8, border #DCE6E3, text #152522, muted text
#50625E, secondary #E7F4EF. Cards use white surfaces, 12px corners and no shadow.
Default buttons and inputs are 40px high with 8px corners. These are shared
primitives; screen layouts still belong to their feature tickets.

## Verify locally

Run from the repository root, on `dragos-s1-tailwind-setup`:

```powershell
git branch --show-current
npm install
npm run build:shared
npm run type-check --workspace=@medconnect/web
npm run test --workspace=@medconnect/web
npm run build:web
npm run dev:web
```

Open http://localhost:5173/ui. This is a component showcase, not a real booking
or registration page; it sends no data and needs no backend.

1. Compare the green buttons, background, card borders and corners with the SVG.
2. Resize to 375px and desktop width: cards should stack and controls should wrap.
3. Tab through controls: focus is visible, disabled controls are skipped; Enter
   activates buttons and submits the demo form.
4. Click the Email label: focus moves to the field. Submit an empty/invalid email:
   its error appears and the field is invalid. Enter `ana@example.com` and submit:
   the success message appears and the error clears.
5. The password masks input; the disabled input cannot be edited.
6. Click "Trimite cererea demo": the conflict alert appears and submission is
   disabled. "Resetează exemplul" restores the initial state.
7. Toggle light/dark mode in the header; verify readable text, inputs and focus.

Unit tests cover keyboard/click behavior, disabled controls, form submission,
link composition, input refs/labels/error association, card composition,
general alerts and the interactive showcase. They do not replace browser QA.

## Definition of Done and handoff

- **PR:** push this branch and open a PR against main. Summarize the components,
  theme and tests; include `/ui` screenshots. Request a teammate's review and
  follow up within 24 hours. A local implementation cannot supply peer approval.
- **CI:** `.github/workflows/web-ui.yml` runs web type-checks, tests and build,
  and uploads `web-ui-preview`. The existing repository CI must also be green.
  Check actual GitHub Actions results; local success is not a remote CI result.
- **Test environment:** deploy `apps/web/dist` through the team's existing staging
  process. Configure SPA fallback to `index.html` so `/ui` works on refresh.
  Repeat the browser checklist at the staging URL and record URL, commit, date,
  browser and result in the PR. No staging target is configured by this ticket.
- **Local production preview:** `npm run preview --workspace=@medconnect/web`;
  visit the printed URL with `/ui`. This checks the build locally, not staging.
