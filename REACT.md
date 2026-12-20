# moveo create (concept Y): notes for the React build

The site is plain HTML + CSS + three scripts. It is ready to drop into React **as is**, without rewriting the
animation. Keep the experience identical by keeping these files and rules together.

## Files

| File | What it is |
|---|---|
| `index.html` | The markup: nav, story section, clients section (logos in assets/clients), contact section, grain. Becomes the page component's JSX. |
| `css/styles.css` | All styles. Import it globally (it styles `body`, uses `:root` tokens). |
| `js/ribbon.js` | Path maths (loops, colour ramp). Must load **before** `main.js`; sets `window.Ribbon`. |
| `js/main.js` | The story, the line canvas (marker pen), the burst (broad tape-like bands sweep in from the sides with the capabilities sliding along them), scroll steps, contact haze, form, buttons. Sets `window.MoveoCreate`. |
| `js/trail.js` | The quiet mouse trail. Sets `window.MoveoTrail`. |
| `assets/fonts/` | Ulm Grotesk (Moveo's licensed font). Google Fonts: DM Mono, Instrument Serif, Unbounded `wght@400..700` (variable: the sentences use 450). |
| `../logo/` | The wordmark as SVG + PNG (horizontal / stacked, black / white), in the `logo` folder next to this one. |

## Mounting in React

Both scripts start themselves unless `window.MOVEO_MANUAL_MOUNT = true` is set before they load. In React, set
that flag and mount from an effect. `mount()` returns a cleanup that removes **everything** it started:
listeners, observers, timers, animation frames, and the layers it adds (logo layer, captions, words on the line,
the fade veil). It is safe under StrictMode's double mount; calling `mount()` again while mounted returns the same
cleanup.

```jsx
// once, before the scripts load (e.g. in index.html or the entry file)
window.MOVEO_MANUAL_MOUNT = true;

// the page component renders the markup from index.html (same class names, same structure)
useEffect(() => {
  const stopSite = window.MoveoCreate.mount();
  const stopTrail = window.MoveoTrail.mount();
  return () => { stopSite(); stopTrail(); };
}, []);
```

`mount(root)` takes an optional root element (default `document`); every lookup is scoped to it.

## Rules that keep the experience the same

- **One page, owns the scroll.** The story drives the window scroll (wheel / swipe / keys step between stops,
  "let's create" and the logo fade-jump). Mount it on a route that is the whole page, not inside a scroll container.
- **Markup is the contract.** Keep the class names and nesting from `index.html` (`.story`, `.story__sticky`,
  `.story__canvas`, `.story__track`, `.story__words` with `#story-clip`, `.clients`, `.end`, `.fog`, `.contact` + field names
  `name company email phone request`, `.nav__cta`, `.nav__brand`). React must not re-render these nodes' children
  while mounted (render them once, static; no keys that change).
- **Body classes.** The script sets `is-intro` and `at-logo` on `<body>`; don't overwrite `body.className` from React.
- **Fonts before measuring.** The script rebuilds when `document.fonts.ready` resolves, so font loading order is safe.
- **Contact form.** It validates and shows "Got it". Put the real endpoint in `data-endpoint` on the form
  (it POSTs JSON), or replace the submit handler in `initEnd()` with your API call.
- **Copy and path** live at the top of `main.js` (`SAYS`, `ONLINE`, `LOOPS`, `PATH`, `COLOR`): change words there.

## Phones

Checked at 375×812: the stacked logo (both words the same width), touch swipes step through every stop and back,
the contact page, both fade buttons, and no sideways scroll. The canvas skips redrawing when nothing moves,
to save battery. Contact inputs are 16px or larger, so iOS doesn't zoom in on them.
