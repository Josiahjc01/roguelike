# Gemini stills (Art source plates)

640×360 PNG plates adapted from the TapKeep Gemini UI stills (project store `media/gemini-stills/` 01–06). Palette and chrome rules: project `docs/ui-cohesion.md`.

Regenerate game assets:

```bash
python3 tools/art/gemini_pack.py
```

Outputs land under `public/assets/` (menu layers, tavern/dice hubs, `dice_props`, chrome, crown-tree icons, `logo_still`). Source stills stay here — do not reintroduce unused `bg/plates/`, `gemini_npcs`, `gemini_props`, or `gemini_manifest.json` into the shipped tree. Runtime loads atlases/images from `BootScene`.
