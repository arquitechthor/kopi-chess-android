# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Kopi Chess for Android: what it is, its structure and commands are in `README.md`; decisions and phases in `docs/plan.md`.

## Versions and releases

Version in `package.json`, `package-lock.json` and `android/app/build.gradle` (`versionName`, and `versionCode` +1 every time).

**Every build or new version publishes both files** (policy "APK y AAB de cada versión en kopi-docs"): whenever the user asks to compile, build an
APK/AAB or release a version, bump the version if anything changed, push, and run `python apps/publicar.py kopi-chess` from `../kopi-docs`. It builds the signed
APK **and** AAB and replaces them in the `kopi-chess` release of that private repo, so the download links never change. Full steps (including the Google Play texts) in
`../kopi-docs/apps/README.md`. Only on the PC that has `kopi-keys`.

The `android-latest` pre-release that the CI rebuilds on every push to `main` is a **debug** build, signed with the public `debug.keystore`: it is for
testing and is not the release. A phone that has it must uninstall it before installing the signed one; export the games as PGN first.
