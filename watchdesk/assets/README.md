# WatchDesk Vault assets

The WatchDesk name and logo belong to ICON. The GPL covers the code, not the right to use them as a brand.

- `browser/` replaces `apps/browser/src/images/` (same file names). `_gray` = signed out (desaturated, faded); `_locked` = desaturated.
- `desktop/` replaces `apps/desktop/resources/` (`icon.png` 1024 is upscaled from 512 until a larger master exists).
- `svg/` replaces the in-app logo components in `libs/assets/src/svg/svgs/`.

`desktop/` also holds the installer sidebar and the Windows passkey logos and name. The pictures inside the desktop
app (`apps/desktop/src/images/`: window, tray and welcome images) are not covered by `rebrand.mjs`, so the WatchDesk
versions are committed there directly. After an upstream merge, check that they were not brought back.
