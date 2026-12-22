# laufevents-push

Cloudflare Worker: speichert das Push-Abo und sendet Erinnerungen (Cron alle 5 Minuten).
Abhängigkeiten kommen aus dem Wurzelordner (`npm ci` dort).

## Einrichtung

```bash
node worker/scripts/gen-keys.mjs                 # schreibt worker/.dev.vars, zeigt den öffentlichen Schlüssel
npx wrangler login
npx wrangler kv namespace create STATE           # ID in worker/wrangler.toml eintragen
# Öffentlichen Schlüssel als VAPID_PUBLIC_KEY in worker/wrangler.toml eintragen
npx wrangler deploy --config worker/wrangler.toml
npx wrangler secret put PAIRING_CODE --config worker/wrangler.toml
npx wrangler secret put VAPID_PRIVATE_KEY --config worker/wrangler.toml
```

Die Werte für `secret put` stehen in `worker/.dev.vars`. Nie ins Repo, in URLs oder Logs kopieren.

Die App braucht zur Bauzeit `VITE_PUSH_URL` (Worker-Adresse) und `VITE_VAPID_PUBLIC_KEY`.
Danach in der installierten App unter Einstellungen den Kopplungscode einfügen.

## Schnittstelle

Alle Aufrufe mit `Authorization: Bearer <Kopplungscode>`:
`GET|PUT|DELETE /state`, `POST /test`. KV: `user` (HTTP), `runtime` (Cron).

`user` schreibt und löscht nur HTTP. Meldet der Push-Dienst dem Cron 404/410, steht die Adresse in `runtime.goneEndpoint`
und gilt als nicht gekoppelt, bis die App ein neues Abo überträgt. Es gibt einen Platz: ein zweites Gerät überschreibt das erste.
