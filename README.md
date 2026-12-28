# Home visualiser

Turn a floor plan into a 3D home you can furnish and walk through, in the browser.

- **Trace a floor plan** from a JPG, PNG or PDF, or draw one from measurements: walls at any angle, doors, windows, kitchen, bathroom, stairs, fireplace, rooms.
- **Furnish it** with two suggested layouts, five interior styles, or your own arrangement. Drag, resize, recolour and measure everything.
- **Look around** in plan, model and walk views, by day, at sunset and at night. Compare with photos of the real rooms.
- **Share a home** as one file. The other person opens it in the app and gets their own copy.

There is no server, account or tracking, and nothing to build. Homes, floor plans and photos stay in the visitor's browser.

## Put it online with GitHub Pages

1. Create a new repository on GitHub. On the free plan it has to be public for Pages to work.
2. Upload everything in this folder: **Add file → Upload files**, drag it all in, then **Commit changes**. Upload what is *inside* the folder, so `index.html` is at the top level.
3. Go to **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then `main` and `/ (root)`, and save.
4. After a minute or two the site is at `https://YOUR-NAME.github.io/REPOSITORY/`. Send people that link.

With git instead of the website:

```sh
git init -b main
git add .
git commit -m "Home visualiser"
git remote add origin https://github.com/YOUR-NAME/REPOSITORY.git
git push -u origin main
```

If this computer is set up for work, check `git config user.email` first and set your personal address for this folder with `git config user.email you@example.com`.

Any other static host works as well. The files are used as they are.

## Try it on your own computer

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` directly also works, except for PDF floor plans.

## Where homes are kept

- Each browser keeps its own homes. Another device or browser starts empty.
- Clearing browsing data deletes them, and some browsers clear sites you have not visited for a while. Use **Save as file** for anything you want to keep.
- A home file (`something.home.json`) contains the floor plan, photos and layouts, so share it only with people who may see them. `.gitignore` keeps these files out of git, but it does not apply to files you drag into the GitHub website.
- Photos are made smaller when added, which also removes hidden data such as the location where they were taken.

## Files

| File | What it does |
| --- | --- |
| `js/plan.js` | Geometry: finds rooms from walls, collisions, free space |
| `js/editor.js` | Floor plan editor |
| `js/arrange.js` | Suggested layouts for any home |
| `js/styles.js` | The five interior styles |
| `js/catalog.js` | Furniture and fixed units |
| `js/textures.js`, `js/scene.js` | Materials, light and the 3D model |
| `js/pictures.js` | Icons, and the small pictures of furniture, styles and layouts |
| `js/store.js` | Saving, home files, picture and PDF import |
| `js/app.js` | The rest of the interface |
| `js/sample.js` | The made-up sample home |

## Other people's work in this project

- [three.js](https://threejs.org) 0.147, MIT
- [PDF.js](https://mozilla.github.io/pdf.js/) 6.5, Apache 2.0, with its bundled fonts and decoders (licences in `vendor/`)
- [Figtree](https://fonts.google.com/specimen/Figtree), SIL Open Font Licence
