# Stand 22.12.2026 (Übergabe)

Nichts gepusht oder veröffentlicht, kein GitHub-Repo angelegt. Plan: `docs/superpowers/plans/2026-12-22-laufevents.md`.

- `feat/v1` (Hauptordner): Tasks 1–6 und 9 fertig, laut Agent 104 Tests grün; letztes Gate vom Coordinator noch nicht wiederholt.
- `feat/app` (`.worktrees/app`): Tasks 7 und 8 fertig. Die Verfeinerung der Oberfläche brach vor der Sichtprüfung ab (Ruhezustand);
  der Stand ist als `wip:` committet, Gate danach: grün. Sichtprüfung bei 375 px mit echten Daten steht aus.
- Review Task 8 liegt vor (`review-task-8.md`): nichts blockierend, S1–S5 vor dem Livegang beheben.

## Nächste Schritte
1. Funde aus `review-task-8.md` beheben, `feat/v1` und `feat/app` zusammenführen, Gate selbst ausführen, `/code-review` auf den Gesamt-Diff.
2. München: Katalog-Links zeigen laut Agent auf den alten Veranstalter; richtige Seite klären.
3. Merge nach `main`, öffentliches Repo `laufevents-pwa` anlegen, pushen, Pages aktivieren, `deploy.yml` und `collect.yml` echt testen.
4. Worker (`worker/README.md`): KV anlegen, `gen-keys.mjs`, ID und öffentlichen Schlüssel in `wrangler.toml`, Secrets setzen, deployen;
   Repo-Variablen `VITE_PUSH_URL` und `VITE_VAPID_PUBLIC_KEY`. Wrangler war am 22.12. angemeldet, Konto hat noch keinen KV-Speicher.
5. User: App auf den Home-Bildschirm, Kopplungscode einfügen, eigene Läufe markieren, Test-Push.
6. Workspace: Zeile in `../README.md`, `../hub/projects.json`, `check.py`; Worktree entfernen; Learner-Lauf.
