# Gemini stills (Art source plates)

640×360 PNG plates adapted from the TapKeep Gemini UI stills (project store `media/gemini-stills/` 01–06). Palette and chrome rules: project `docs/ui-cohesion.md`.

Regenerate game assets:

```bash
python3 tools/art/gemini_pack.py
```

Outputs land under `public/assets/` (see `public/assets/gemini_manifest.json` for path → still mapping). Code loads new atlases/images from `BootScene`.
