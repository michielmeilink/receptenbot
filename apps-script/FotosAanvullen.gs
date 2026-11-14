// Eenmalig hulpscript: geeft gerechten zonder foto alsnog een foto.
//
// Gebruik: maak op https://script.google.com/ een NIEUW, los project, plak dit
// bestand erin en voer `fotosAanvullen` uit. Niet toevoegen aan het project van
// de website: dat hoeft alleen te kunnen lezen.
//
// Het script haalt per gerecht zonder foto de afbeelding op van
// https://recepten.michielmeilink.com/fotos-import/<document-id>.jpg, slaat die
// op in dezelfde Drive-map als de bestaande foto's en koppelt hem via de
// documentbeschrijving `receptenbot-foto:BESTAND_ID`, net als de bot doet.
// Gerechten die al een foto hebben blijven ongemoeid; opnieuw uitvoeren is veilig.

const FOLDER_ID = "1w0yE_lxSmbBUTbbf9SuEKu-MTzScibVY";
const IMPORT_URL = "https://recepten.michielmeilink.com/fotos-import/";
const PHOTO_PATTERN = /^receptenbot-foto:([A-Za-z0-9_-]+)$/;

function fotosAanvullen() {
  const recipeFolder = DriveApp.getFolderById(FOLDER_ID);
  const missing = [];
  let photoFolder = null;

  const files = recipeFolder.getFilesByType(MimeType.GOOGLE_DOCS);
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;
    const photo = PHOTO_PATTERN.exec(file.getDescription() || "");
    if (!photo) { missing.push(file); continue; }
    if (!photoFolder) {
      try {
        const parents = DriveApp.getFileById(photo[1]).getParents();
        if (parents.hasNext()) photoFolder = parents.next();
      } catch (error) { /* foto niet (meer) bereikbaar: probeer de volgende */ }
    }
  }
  if (!photoFolder) photoFolder = recipeFolder;

  missing.forEach(function (file) {
    const response = UrlFetchApp.fetch(IMPORT_URL + file.getId() + ".jpg", { muteHttpExceptions: true });
    if (response.getResponseCode() !== 200) { Logger.log("Geen foto beschikbaar: " + file.getName()); return; }
    const image = photoFolder.createFile(response.getBlob().setName(file.getName() + ".jpg"));
    image.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    file.setDescription("receptenbot-foto:" + image.getId());
    Logger.log("Foto toegevoegd: " + file.getName());
  });
}
