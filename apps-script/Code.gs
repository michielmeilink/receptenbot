const FOLDER_ID = "1w0yE_lxSmbBUTbbf9SuEKu-MTzScibVY";

function doGet(request) {
  const callback = String((request && request.parameter.callback) || "");
  if (!/^[$A-Z_a-z][$\w]*$/.test(callback)) {
    return ContentService.createTextOutput(JSON.stringify({ error: "Ongeldige aanvraag" })).setMimeType(ContentService.MimeType.JSON);
  }
  try {
    return ContentService.createTextOutput(`${callback}(${JSON.stringify({ recipes: readRecipes() })});`).setMimeType(ContentService.MimeType.JAVASCRIPT);
  } catch (error) {
    const message = error && error.message ? error.message : "Onbekende fout";
    return ContentService.createTextOutput(`${callback}(${JSON.stringify({ error: message })});`).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
}

function readRecipes() {
  const files = DriveApp.getFolderById(FOLDER_ID).getFilesByType(MimeType.GOOGLE_DOCS);
  const recipes = [];
  const keys = [];
  while (files.hasNext()) {
    const file = files.next();
    if (file.isTrashed()) continue;
    const id = file.getId(), updated = file.getLastUpdated();
    keys.push(id + ":" + updated.getTime());
    const photo = /^receptenbot-foto:([A-Za-z0-9_-]+)$/.exec(file.getDescription() || "");
    recipes.push({ id: id, title: file.getName(), text: "", updated: updated.toISOString(), image: photo ? "https://lh3.googleusercontent.com/d/" + photo[1] : "" });
  }
  let cache, cached = {};
  try {
    cache = CacheService.getScriptCache();
    if (keys.length) cached = cache.getAll(keys) || {};
  } catch (error) { /* Zonder cache alle documenten lezen. */ }
  const fresh = {};
  recipes.forEach((recipe, index) => {
    const key = keys[index];
    if (typeof cached[key] === "string") {
      recipe.text = cached[key];
      return;
    }
    recipe.text = DocumentApp.openById(recipe.id).getBody().getText();
    try {
      if (cache && Utilities.newBlob(recipe.text).getBytes().length <= 90 * 1024) fresh[key] = recipe.text;
    } catch (error) { /* Deze waarde overslaan. */ }
  });
  try {
    if (Object.keys(fresh).length) cache.putAll(fresh, 21600);
  } catch (error) { /* Het antwoord is ook zonder cache compleet. */ }
  recipes.sort((a, b) => a.title.localeCompare(b.title));
  return recipes;
}
