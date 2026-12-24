# Mijn gerechten

Openbare receptenbibliotheek die de Google Docs-documenten uit de Drive-map `Gerechten` toont.

## Eenmalige Google-koppeling

1. Open <https://script.google.com/> en maak een nieuw project `Gerechten website`.
2. Vervang `Code.gs` door [`apps-script/Code.gs`](apps-script/Code.gs).
3. Open de projectinstellingen, toon `appsscript.json` en vervang het manifest door [`apps-script/appsscript.json`](apps-script/appsscript.json).
4. Kies **Implementeren → Nieuwe implementatie → Web-app**.
5. Kies **Uitvoeren als: Ikzelf** en **Wie heeft toegang: Iedereen**.
6. Geef toestemming en kopieer de URL die eindigt op `/exec`.
7. Plak die URL in [`config.js`](config.js) bij `window.RECEPTEN_API_URL`.

De website toont eerst de laatste lokale kopie en leest op de achtergrond de map opnieuw. Nieuwe en verwijderde documenten zijn na een geslaagde verversing verwerkt. Offline blijft de laatste kopie zichtbaar.

Publiceer het gewijzigde `Code.gs` handmatig opnieuw via de bestaande implementatie (zie hieronder). De map wordt bij elk verzoek gecontroleerd. De tekst van ongewijzigde documenten kan zes uur in de Apps Script-cache blijven staan.

## Boodschappen

Kies bij een gerecht **Zet op lijst**. Open **Lijst** om per afdeling af te vinken, eigen producten toe te voegen of met **Bekijk** een product op jumbo.com te zoeken. Na een eerste online bezoek kan de lijst ook offline worden geopend.

De lijst bewaart op dit apparaat een eigen momentopname van de ingrediënten. Wijzigingen of verwijderingen in Drive veranderen die lijst niet. Verwijder een gerecht en voeg het opnieuw toe om de ingrediënten bij te werken. De lijst staat los van Google Tasks van de bot.

Bij een gerecht opent **WhatsApp** een bericht met de naam en de link. **Deel** deelt open boodschappen als tekst. **Link voor ander apparaat** deelt de gekozen recept-id’s met hun vermenigvuldiging (maximaal 50 recepten). De ontvanger voegt de beschikbare recepten toe aan de eigen lijst. Eigen producten en vinkjes gaan niet mee.

Met **Leegmaken** wis je de boodschappen. Wis de websitegegevens in je browser om ook de lokale recepten en offline bestanden te verwijderen.

## Hoeveelheden, filters en beginscherm

Met **½×**, **1×**, **2×** en **3×** reken je de ingrediënten om, ook op de boodschappenlijst. Hoeveelheden in de bereiding blijven zoals ze zijn. De filters (kip, rund, …) worden uit de recepttekst afgeleid in `tags` in `lijst.js`; een filter verschijnt bij minstens twee gerechten. Via het deelmenu van je browser zet je de site als app op je beginscherm (`manifest.webmanifest` en `icons/`).

## Tests

Voer `node --test` uit in de hoofdmap. De tests gebruiken alleen Node.js en de lokale receptfixture. Werk bij wijzigingen aan de bestanden voor offline gebruik de versies in `index.html` en de cachenaam en bestandslijst in `sw.js` bij.

## Foto's en HTTPS

De bot slaat gerechtfoto's op in Drive en koppelt ze via de documentbeschrijving
`receptenbot-foto:BESTAND_ID`. Apps Script geeft de foto-URL terug; de site toont
een kleine foto in de lijst en een grote foto bij het recept. Recepten zonder foto
en niet-beschikbare foto's blijven leesbaar.

Bij een update van `Code.gs`: open de bestaande Apps Script-implementatie via
**Implementeren → Implementaties beheren → Bewerken → Nieuwe versie → Implementeren**.
Behoud dezelfde /exec-URL en bestaande toegangsinstellingen.

GitHub Pages moet onder **Settings → Pages → Enforce HTTPS** ingeschakeld staan.
Het domein is `recepten.michielmeilink.com`, met CNAME naar `michielmeilink.github.io`.

## Ontbrekende foto's aanvullen

Gerechten zonder foto kunnen eenmalig worden aangevuld. Zet per gerecht een
afbeelding in `fotos-import/<document-id>.jpg`, push, en voer daarna
[`apps-script/FotosAanvullen.gs`](apps-script/FotosAanvullen.gs) uit in een los
Apps Script-project. Het script zet de foto's in Drive en koppelt ze aan het
document. Daarna mag de map `fotos-import/` weer weg.
