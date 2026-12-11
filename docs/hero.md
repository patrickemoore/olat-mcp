# Hero image

`docs/hero.png` is a real screenshot of the setup page (`web/setup/index.html`) in a window frame
with the project name and a tagline, 1280 x 640 px at 2x.

To redo it: serve `web/setup/` (`python3 -m http.server` there), screenshot the page at
760 x 560 with Playwright at `deviceScaleFactor: 2`, then screenshot a 1280 x 640 page that
shows the name, the tagline and that image inside a rounded window with a soft shadow, on a
two-tone `#EEF3FF` / `#DCE6FB` background. Palette: ink `#1B1F2A`, muted `#64748B`.
Retake it when the setup page changes.
