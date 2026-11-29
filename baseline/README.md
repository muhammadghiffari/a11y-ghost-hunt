# baseline/

`demos.json` is created once, after the three demo pages in `src/demo/` are final:

```bash
npm run cli -- audit "src/demo/*.html" --write-baseline baseline/demos.json --allow-growth
```

Review the file, commit it. From then on CI runs the demo audit with `--exact`, so the demos must keep producing exactly these ghosts. If you upgrade `axe-core` or edit a demo on purpose, re-record the baseline and say why in the commit message.

Do not create `demos.json` by hand.
