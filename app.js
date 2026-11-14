(function () {
  "use strict";
  var state = { recipes: [], selectedId: "", query: "" };
  var list = document.getElementById("recipe-list");
  var library = document.getElementById("library");
  var status = document.getElementById("status");
  var search = document.getElementById("search");
  var count = document.getElementById("recipe-count");
  var empty = document.getElementById("empty-state");
  var title = document.getElementById("recipe-title");
  var content = document.getElementById("recipe-content");
  var updated = document.getElementById("recipe-updated");
  var back = document.getElementById("back-button");
  var listScroll = 0;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function filteredRecipes() {
    var needle = state.query.trim().toLocaleLowerCase("nl");
    if (!needle) return state.recipes;
    return state.recipes.filter(function (recipe) {
      return (recipe.title + "\n" + recipe.text).toLocaleLowerCase("nl").indexOf(needle) !== -1;
    });
  }

  function appendList(lines, ordered) {
    if (!lines.length) return;
    var node = el(ordered ? "ol" : "ul");
    lines.forEach(function (line) { node.appendChild(el("li", "", line)); });
    content.appendChild(node);
  }

  function renderDocument(recipe) {
    title.textContent = recipe.title;
    content.textContent = "";
    if (validPhoto(recipe.image)) {
      var photo = el("img", "recipe-photo");
      photo.src = recipe.image; photo.alt = "Eindresultaat van " + recipe.title;
      photo.referrerPolicy = "no-referrer";
      photo.addEventListener("error", function () { photo.remove(); });
      content.appendChild(photo);
    }
    var lines = (recipe.text || "").replace(/\r/g, "").split("\n");
    if (lines.length && lines[0].trim().toLocaleLowerCase("nl") === recipe.title.trim().toLocaleLowerCase("nl")) lines.shift();
    var bullets = [];
    var numbers = [];
    function flush() { appendList(bullets, false); appendList(numbers, true); bullets = []; numbers = []; }

    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) { flush(); return; }
      if (/^(Ingrediënten|Bereiding|Opmerkingen):$/i.test(line)) {
        flush(); content.appendChild(el("h2", "", line.replace(/:$/, ""))); return;
      }
      if (/^-\s+/.test(line)) { if (numbers.length) flush(); bullets.push(line.replace(/^-\s+/, "")); return; }
      if (/^\d+[.)]\s+/.test(line)) { if (bullets.length) flush(); numbers.push(line.replace(/^\d+[.)]\s+/, "")); return; }
      flush();
      if (/^Bron:\s*/i.test(line)) {
        var source = el("p", "source");
        source.appendChild(document.createTextNode("Bron: "));
        var url = line.replace(/^Bron:\s*/i, "");
        if (/^https?:\/\//i.test(url)) {
          var link = el("a", "", url); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; source.appendChild(link);
        } else source.appendChild(document.createTextNode(url));
        content.appendChild(source);
      } else content.appendChild(el("p", "", line));
    });
    flush();
    var date = recipe.updated ? new Date(recipe.updated) : null;
    updated.textContent = date && !isNaN(date.getTime()) ? "Laatst gewijzigd op " + new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric" }).format(date) : "";
  }

  function findRecipe(id) {
    return state.recipes.find(function (item) { return item.id === id; });
  }

  function hashId() {
    try { return decodeURIComponent(location.hash.slice(1)); } catch (error) { return ""; }
  }

  function markSelected() {
    Array.prototype.forEach.call(list.querySelectorAll("button"), function (button) {
      button.setAttribute("aria-current", button.dataset.id === state.selectedId ? "true" : "false");
    });
  }

  // Toont een gerecht zonder de browsergeschiedenis aan te passen.
  function selectRecipe(id, showDetail) {
    var recipe = findRecipe(id);
    if (!recipe) return;
    if (state.selectedId !== id) { state.selectedId = id; renderDocument(recipe); markSelected(); }
    library.classList.toggle("show-detail", showDetail);
  }

  // Opent een gerecht na een klik. Vanaf de homepage komt er één stap in de
  // geschiedenis bij, zodat 'terug' in de browser naar de homepage gaat. Wisselen
  // tussen gerechten vervangt die stap, zodat 'terug' nooit een rij gerechten afloopt.
  function openRecipe(id) {
    if (!findRecipe(id)) return;
    var url = "#" + encodeURIComponent(id);
    if (history.state && history.state.recipe) history.replaceState({ recipe: true }, "", url);
    else { listScroll = window.scrollY; history.pushState({ recipe: true }, "", url); }
    selectRecipe(id, true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    title.focus({ preventScroll: true });
  }

  function showHome() {
    library.classList.remove("show-detail");
    var selected = list.querySelector('[aria-current="true"]');
    if (selected) selected.focus({ preventScroll: true });
    window.scrollTo({ top: listScroll, behavior: "instant" });
  }

  // Volgt de adresbalk bij terug/vooruit in de browser.
  function applyLocation() {
    var id = hashId();
    if (findRecipe(id)) { selectRecipe(id, true); window.scrollTo({ top: 0, behavior: "instant" }); }
    else showHome();
  }

  function renderList() {
    var recipes = filteredRecipes();
    list.textContent = ""; empty.hidden = recipes.length !== 0;
    count.textContent = recipes.length + (recipes.length === 1 ? " gerecht" : " gerechten");
    recipes.forEach(function (recipe) {
      var button = el("button"); button.type = "button"; button.dataset.id = recipe.id;
      var placeholder = el("span", "recipe-placeholder", recipe.title.charAt(0).toLocaleUpperCase("nl"));
      placeholder.setAttribute("aria-hidden", "true");
      if (validPhoto(recipe.image)) {
        var thumbnail = el("img", "recipe-thumbnail");
        thumbnail.src = recipe.image + "=w160"; thumbnail.alt = "";
        thumbnail.loading = "lazy"; thumbnail.referrerPolicy = "no-referrer";
        thumbnail.width = 64; thumbnail.height = 64;
        thumbnail.addEventListener("error", function () { thumbnail.replaceWith(placeholder); });
        button.appendChild(thumbnail);
      } else button.appendChild(placeholder);
      button.appendChild(el("span", "recipe-name", recipe.title));
      var chevron = el("span", "recipe-chevron", "›"); chevron.setAttribute("aria-hidden", "true"); button.appendChild(chevron);
      button.setAttribute("aria-current", recipe.id === state.selectedId ? "true" : "false");
      button.addEventListener("click", function () { openRecipe(recipe.id); });
      var item = el("li"); item.appendChild(button); list.appendChild(item);
    });
  }

  function validPhoto(url) {
    return typeof url === "string" && /^https:\/\/lh3\.googleusercontent\.com\/d\/[A-Za-z0-9_-]+$/.test(url);
  }

  function showRecipes(data) {
    if (!data || !Array.isArray(data.recipes)) { showError("De gerechten konden niet worden gelezen."); return; }
    state.recipes = data.recipes.slice().sort(function (a, b) { return a.title.localeCompare(b.title, "nl", { sensitivity: "base" }); });
    status.hidden = true; library.hidden = false; renderList();
    if (!state.recipes.length) { title.textContent = "Nog geen gerechten"; content.textContent = "De map Gerechten bevat momenteel geen Google Docs-documenten."; return; }
    var id = hashId();
    if (!findRecipe(id)) { selectRecipe(state.recipes[0].id, false); return; }
    // Rechtstreeks op een gerecht binnengekomen: zet de homepage eronder in de
    // geschiedenis, zodat 'terug' daar uitkomt en niet op de vorige website.
    if (!(history.state && history.state.recipe)) {
      history.replaceState(null, "", location.pathname + location.search);
      history.pushState({ recipe: true }, "", "#" + encodeURIComponent(id));
    }
    selectRecipe(id, true);
  }

  function showError(message) { status.textContent = message; status.classList.add("is-error"); status.hidden = false; library.hidden = true; }

  function loadRecipes() {
    var endpoint = window.RECEPTEN_API_URL || "";
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(endpoint)) { showError("De Google Drive-koppeling moet nog één keer worden ingesteld."); return; }
    var callback = "__receiveRecipes";
    var request = document.createElement("script");
    // De web-app is openbaar. Zonder inlogcookies voorkomt dit dat Google bij
    // gebruikers met meerdere accounts naar een ongeldige /macros/u/... URL stuurt.
    request.crossOrigin = "anonymous";
    var timeout = window.setTimeout(function () { request.remove(); showError("Google Drive reageert niet. Probeer de pagina later opnieuw te laden."); }, 15000);
    window[callback] = function (data) {
      window.clearTimeout(timeout); request.remove(); delete window[callback];
      if (data.error) { showError("De gerechten konden niet worden geladen: " + data.error); return; }
      showRecipes(data);
    };
    request.onerror = function () { window.clearTimeout(timeout); showError("De verbinding met Google Drive is mislukt."); };
    request.src = endpoint + "?callback=" + callback + "&t=" + Date.now(); document.head.appendChild(request);
  }

  search.addEventListener("input", function () { state.query = search.value; renderList(); });
  back.addEventListener("click", function () {
    if (history.state && history.state.recipe) { history.back(); return; }
    history.replaceState(null, "", location.pathname + location.search);
    showHome();
  });
  window.addEventListener("popstate", function () { if (state.recipes.length) applyLocation(); });
  loadRecipes();
})();
