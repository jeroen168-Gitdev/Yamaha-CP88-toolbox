# CP88 Live Set – verbindingstest (0.1)

Leest een Live Set Sound uit een Yamaha CP88. Stuurt alleen leesverzoeken.

## Op GitHub Pages zetten
1. Maak op github.com een publieke repository, bijvoorbeeld `cp88`.
2. Kies "uploading an existing file", sleep alle uitgepakte bestanden erin en commit.
3. Settings → Pages → Source "Deploy from a branch" → `main`, map `/ (root)` → Save.
4. Na een paar minuten staat de app op `https://<gebruikersnaam>.github.io/cp88/`.

## Testen
1. Verbind de tablet met USB TO HOST van de CP88 en zet de piano aan.
2. Open de link in Chrome, tik op Verbinden en sta MIDI toe.
3. Lees een klank uit en vergelijk de naam met het scherm van de CP88.
4. Chrome-menu → Toevoegen aan startscherm.

## Op de Linux-pc zonder internet
`python3 -m http.server 8000 --bind 127.0.0.1` in deze map, daarna http://localhost:8000 in Chrome.

## Licenties
Het MIDI-protocol komt uit cp-liveset (LICENSE-cp-liveset.txt); het lettertype is Lato (LICENSE-Lato.txt).
