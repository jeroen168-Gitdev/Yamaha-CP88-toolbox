# CP88 Live Set – versie 0.2

Leest Live Set Sounds uit een Yamaha CP88, toont ze per pagina en bewaart een backup (.syx). Stuurt alleen leesverzoeken.
De backup bevat alleen Live Set Sounds, geen systeeminstellingen: bewaar daarnaast een .X9A op USB-stick.

## Op GitHub Pages zetten
1. Maak op github.com een publieke repository, bijvoorbeeld `cp88`.
2. Kies "uploading an existing file", sleep alle uitgepakte bestanden erin en commit.
3. Settings → Pages → Source "Deploy from a branch" → `main`, map `/ (root)` → Save.
4. Na een paar minuten staat de app op `https://<gebruikersnaam>.github.io/cp88/`.

## Testen
1. Zonder piano: tik op Demomodus en daarna op Alles.
2. Met piano: verbind USB TO HOST, zet de CP88 aan, tik op Verbinden, sta MIDI toe en lees een pagina uit.
3. Vergelijk de namen met het scherm van de CP88.

## Op de Linux-pc zonder internet
`python3 -m http.server 8000 --bind 127.0.0.1` in deze map, daarna http://localhost:8000 in Chrome.

## Licenties
Het MIDI-protocol komt uit cp-liveset (LICENSE-cp-liveset.txt); het lettertype is Lato (LICENSE-Lato.txt).
