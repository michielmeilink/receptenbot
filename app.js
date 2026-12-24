(function () {
  "use strict";
  var state = { recipes: [], selectedId: "", query: "", filter: "" };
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
  var B = window.Boodschappen;
  function byId(id) { return document.getElementById(id); }
  var shopping = byId("shopping"), message = byId("message");
  var home = location.pathname + location.search;
  var failed = false, loading = true, loaded = false, pending = false;
  var mobile = window.matchMedia("(max-width: 760px)");
  var rendered = null, groups = [], listScroll = 0;
  var basket = B.read(get("boodschappen.v1"));

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function filteredRecipes() {
    var recipes = state.filter ? state.recipes.filter(function (recipe) {
      return B.tags(recipe).indexOf(state.filter) >= 0;
    }) : state.recipes;
    if (!state.query.trim()) return recipes;
    return recipes.filter(function (recipe) {
      return B.matches(recipe, state.query);
    }).sort(function (a, b) { return B.rank(b, state.query) - B.rank(a, state.query); });
  }

  function appendList(lines, ordered, ingredients) {
    if (!lines.length) return;
    var node = el(ordered ? "ol" : "ul");
    lines.forEach(function (line) {
      var item = el("li", "", line);
      if (ingredients) scalable.push({node:item, line:line});
      node.appendChild(item);
    });
    content.appendChild(node);
  }

  // Hoeveelheden per gerecht: op de lijst bewaard, anders alleen zolang de pagina open is.
  var chosenFactors = Object.create(null), scalable = [];
  var scale = byId("scale"), scaleNote = byId("scale-note");
  function factorOf(id) { return basket.recipes[id] ? basket.recipes[id].factor || 1 : chosenFactors[id] || 1; }

  function updateScale() {
    var factor = factorOf(state.selectedId);
    scalable.forEach(function (item) { item.node.textContent = B.scaleLine(item.line, factor); });
    Array.prototype.forEach.call(scale.children, function (node) {
      node.setAttribute("aria-pressed", String(Number(node.dataset.factor) === factor));
    });
    scale.hidden = !scalable.length;
    scaleNote.hidden = !scalable.length || factor === 1;
  }

  B.factors.forEach(function (factor) {
    var node = el("button", "", (factor === 0.5 ? "½" : factor) + "×");
    node.type = "button"; node.dataset.factor = factor;
    node.setAttribute("aria-label", "Hoeveelheden " + (factor === 0.5 ? "gehalveerd" : "keer " + factor));
    node.addEventListener("click", function () {
      latest();
      var id = state.selectedId;
      chosenFactors[id] = factor;
      if (basket.recipes[id]) change({scale:{id:id, factor:factor}});
      updateScale();
    });
    scale.appendChild(node);
  });

  function renderFilters() {
    var bar = byId("filters"), names = B.filters.filter(function (name) {
      return state.recipes.filter(function (recipe) { return B.tags(recipe).indexOf(name) >= 0; }).length > 1;
    });
    if (names.indexOf(state.filter) < 0) state.filter = "";
    bar.textContent = "";
    names.forEach(function (name) {
      var node = el("button", "", name); node.type = "button";
      node.setAttribute("aria-pressed", String(name === state.filter));
      node.addEventListener("click", function () {
        state.filter = state.filter === name ? "" : name;
        Array.prototype.forEach.call(bar.children, function (other) {
          other.setAttribute("aria-pressed", String(other.textContent === state.filter));
        });
        renderList();
      });
      bar.appendChild(node);
    });
  }

  function renderDocument(recipe) {
    var ingredients = false;
    scalable = [];
    title.textContent = recipe.title;
    content.textContent = "";
    if (validPhoto(recipe.image)) {
      var photo = el("img", "recipe-photo");
      photo.src = recipe.image + "=w1200"; photo.alt = "Eindresultaat van " + recipe.title;
      photo.referrerPolicy = "no-referrer";
      photo.addEventListener("error", function () { photo.remove(); });
      content.appendChild(photo);
    }
    var lines = (recipe.text || "").replace(/\r/g, "").split("\n");
    if (lines.length && lines[0].trim().toLocaleLowerCase("nl") === recipe.title.trim().toLocaleLowerCase("nl")) lines.shift();
    var bullets = [];
    var numbers = [];
    function flush() { appendList(bullets, false, ingredients); appendList(numbers, true); bullets = []; numbers = []; }

    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) { flush(); return; }
      if (/^(Ingrediënten|Bereiding|Opmerkingen):$/i.test(line)) {
        flush(); ingredients = /^ingr/i.test(line);
        content.appendChild(el("h2", "", line.replace(/:$/, "")));
        if (ingredients) { content.appendChild(scale); content.appendChild(scaleNote); }
        return;
      }
      if (/^-\s+/.test(line)) { if (numbers.length) flush(); bullets.push(B.cleanLine(line.slice(1))); return; }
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

  function renderList() {
    var recipes = filteredRecipes();
    list.textContent = ""; empty.hidden = recipes.length !== 0;
    count.textContent = recipes.length + (recipes.length === 1 ? " gerecht" : " gerechten");
    count.classList.toggle("all", recipes.length === state.recipes.length);
    recipes.forEach(function (recipe) {
      var button = el("button"); button.type = "button"; button.dataset.id = recipe.id;
      var placeholder = el("span", "recipe-placeholder", recipe.title.charAt(0).toLocaleUpperCase("nl"));
      placeholder.setAttribute("aria-hidden", "true");
      if (validPhoto(recipe.image)) {
        var thumbnail = el("img", "recipe-thumbnail");
        thumbnail.sizes = "(max-width: 760px) 50vw, 64px";
        thumbnail.srcset = recipe.image + "=w160 160w, " + recipe.image + "=w480 480w";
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

  function loadRecipes() {
    var endpoint = window.RECEPTEN_API_URL || "";
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(endpoint)) { showError("De Google Drive-koppeling moet nog één keer worden ingesteld."); return; }
    var callback = "__receiveRecipes";
    var request = document.createElement("script");
    // De web-app is openbaar. Zonder inlogcookies voorkomt dit dat Google bij
    // gebruikers met meerdere accounts naar een ongeldige /macros/u/... URL stuurt.
    request.crossOrigin = "anonymous";
    var timeout = window.setTimeout(function () { request.remove(); window[callback] = function () {}; showError("Google Drive reageert niet. Probeer de pagina later opnieuw te laden."); }, 30000);
    window[callback] = function (data) {
      window.clearTimeout(timeout); request.remove(); delete window[callback];
      if (data && data.error) { showError("De gerechten konden niet worden geladen: " + data.error); return; }
      receive(data);
    };
    request.onerror = function () { window.clearTimeout(timeout); showError("De verbinding met Google Drive is mislukt."); };
    request.src = endpoint + "?callback=" + callback + "&t=" + Date.now(); document.head.appendChild(request);
  }

  function get(key) {
    try { return localStorage.getItem(key); } catch (error) { return null; }
  }

  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (error) { return false; /* Verder in het geheugen. */ }
  }

  function tell(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  function button(text, click, name) {
    var node = el("button", "action", text);
    if (name) node.setAttribute("aria-label", name);
    node.addEventListener("click", click);
    return node;
  }

  var stored = true;
  // Neem eerst wijzigingen uit andere tabbladen over, zodat die niet verloren gaan.
  function latest() {
    var raw = stored ? get("boodschappen.v1") : null;
    if (raw !== null) basket = B.read(raw);
  }

  function persist() {
    stored = save("boodschappen.v1", basket);
    renderBasket();
  }

  function change(action) {
    latest();
    basket = B.change(basket, action);
    persist();
  }

  function updateToggle() {
    byId("toggle").textContent = basket.recipes[state.selectedId] ?
      "✓ Op je lijst" : "Zet op lijst";
    byId("toggle").classList.toggle("on", !!basket.recipes[state.selectedId]);
  }

  function renderItem(g, parent) {
    var row = el("div", "grocery" + (g.checked ? " done" : ""));
    var label = el("label"), box = el("input"), description = el("span", "", B.label(g));
    box.type = "checkbox"; box.checked = g.checked;
    box.addEventListener("change", function () {
      latest();
      if (box.checked) basket.checked[g.key] = true;
      else delete basket.checked[g.key];
      g.checked = box.checked;
      row.classList.toggle("done", g.checked);
      stored = save("boodschappen.v1", basket);
      updateCount();
    });
    var notes = g.notes.map(B.shopNote).filter(Boolean);
    if (notes.length) description.appendChild(el("small", "", notes.join(" · ")));
    label.appendChild(box); label.appendChild(description); row.appendChild(label);
    var link = el("a", "", "Bekijk");
    link.href = "https://www.jumbo.com/producten/?searchType=keyword&searchTerms=" + encodeURIComponent(g.search.replace(/[\ud800-\udfff]/g, ""));
    link.target = "_blank"; link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", "Bekijk " + g.product + " bij Jumbo");
    row.appendChild(link);
    if (g.extras.length) {
      var remove = el("div", "remove");
      g.extras.forEach(function (id) {
        var item = basket.extras.find(function (extra) { return extra.id === id; });
        remove.appendChild(button("×", function () { change({removeExtra:id}); }, "Verwijder " + item.text));
      });
      row.appendChild(remove);
    }
    parent.appendChild(row);
  }

  function updateCount() {
    var open = groups.filter(function (g) { return !g.checked && !g.pantry; }).length;
    byId("shopping-button").textContent = open ? "Lijst " + open : "Lijst";
  }

  function renderBasket() {
    groups = B.merge(B.entries(basket));
    groups.forEach(function (g) { g.checked = !!basket.checked[g.key]; });
    updateCount(); updateToggle(); updateScale();
    var chosen = byId("chosen"), container = byId("groups");
    var expanded = container.querySelector("details[open]");
    chosen.textContent = ""; container.textContent = "";
    if (Object.keys(basket.recipes).length) chosen.appendChild(el("h2", "", "Gerechten"));
    Object.keys(basket.recipes).forEach(function (id) {
      var factor = factorOf(id), name = basket.recipes[id].title + (factor === 1 ? "" : " (" + (factor === 0.5 ? "½" : factor) + "×)"), chip = el("span", "chip");
      chip.appendChild(button(name, function () { openRecipe(id); }));
      chip.appendChild(button("×", function () { change({removeRecipe:id}); }, "Verwijder " + name));
      chosen.appendChild(chip);
    });
    if (!groups.length) container.appendChild(el("p", "hint", "Nog leeg. Open een gerecht en tik op ‘Zet op lijst’."));
    B.sections.concat(["Heb je dit nog in huis?"]).forEach(function (section, i) {
      var pantry = i === B.sections.length;
      var items = groups.filter(function (g) { return pantry ? g.pantry : !g.pantry && g.section === section; });
      if (!items.length) return;
      var block = el(pantry ? "details" : "section"), rows = el("div", "rows");
      if (pantry) block.open = !!expanded;
      block.appendChild(el(pantry ? "summary" : "h2", "", section));
      items.forEach(function (g) { renderItem(g, rows); });
      block.appendChild(rows); container.appendChild(block);
    });
    byId("copy").disabled = !Object.keys(basket.recipes).length;
  }

  function copy(text) {
    if (!navigator.clipboard) { window.prompt("Kopieer deze tekst", text); return; }
    navigator.clipboard.writeText(text).then(function () { tell("Gekopieerd."); },
      function () { window.prompt("Kopieer deze tekst", text); });
  }

  byId("share").onclick = function () {
    var text = B.shareText(groups);
    if (!text) { tell("Geen open boodschappen om te delen."); return; }
    if (!navigator.share) { copy(text); return; }
    navigator.share({text:text}).catch(function (error) { if (error.name !== "AbortError") copy(text); });
  };
  byId("copy").onclick = function () {
    var ids = Object.keys(basket.recipes);
    if (ids.length > 50) { tell("Een link kan maximaal 50 recepten bevatten."); return; }
    copy(location.origin + location.pathname + "#lijst=" + ids.map(function (id) { return factorOf(id) === 1 ? id : id + "~" + factorOf(id); }).join(","));
  };
  byId("clear").onclick = function () {
    if (window.confirm("Wil je de hele boodschappenlijst leegmaken?")) { basket = B.empty(); persist(); tell(""); }
  };
  byId("extra-form").onsubmit = function (event) {
    event.preventDefault();
    var input = byId("extra"), text = input.value.trim();
    if (!text) return;
    if (B.parse(text).key === "water") { tell("Water wordt niet op de lijst gezet."); return; }
    change({extra:{id:Date.now() + "-" + Math.random(), text:text}});
    input.value = ""; input.focus(); tell("");
  };

  function addRecipes(items) {
    var skipped = [], add = [];
    items.forEach(function (item) {
      var id = item.id;
      if (basket.recipes[id]) return;
      var recipe = findRecipe(id);
      if (!recipe) { skipped.push("Onbekend gerecht overgeslagen."); return; }
      var lines = B.ingredientLines(recipe.text);
      if (!lines.length) { skipped.push(recipe.title + " heeft geen ingrediëntregels en is overgeslagen."); return; }
      add.push({id:id, title:recipe.title, lines:lines, factor:item.factor});
    });
    if (add.length) change({add:add});
    tell(skipped.join(" "));
  }
  byId("toggle").onclick = function () {
    tell("");
    if (basket.recipes[state.selectedId]) {
      chosenFactors[state.selectedId] = factorOf(state.selectedId);
      change({removeRecipe:state.selectedId});
    }
    else addRecipes([{id:state.selectedId, factor:factorOf(state.selectedId)}]);
  };
  window.addEventListener("storage", function (event) {
    if (stored && (event.key === "boodschappen.v1" || event.key === null)) {
      basket = B.read(get("boodschappen.v1")); renderBasket();
    }
  });

  function select(recipe) {
    state.selectedId = recipe ? recipe.id : "";
    if (recipe && JSON.stringify(recipe) !== JSON.stringify(rendered)) renderDocument(recipe);
    if (!recipe) title.textContent = content.textContent = updated.textContent = "";
    rendered = recipe || null;
    byId("recipe-detail").hidden = !recipe;
    markSelected(); updateToggle(); updateScale();
    // Altijd de link van de echte site, ook als je lokaal test.
    if (recipe) byId("whatsapp").href = "https://wa.me/?text=" + encodeURIComponent(
      (recipe.title + "\n" + document.querySelector("link[rel=canonical]").href + "#" + encodeURIComponent(recipe.id)).replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, "$1"));
  }

  function openRecipe(id) {
    var url = "#" + encodeURIComponent(id);
    if (history.state && history.state.recipe) history.replaceState({recipe:true, fromList:history.state.fromList}, "", url);
    else { if (shopping.hidden) listScroll = window.scrollY; history.pushState({recipe:true, fromList:!shopping.hidden}, "", url); }
    route();
    window.scrollTo(0, 0);
    if (!pending && findRecipe(id)) title.focus({preventScroll:true});
  }

  function route() {
    pending = false; tell("");
    var id = hashId(), importing = location.hash.indexOf("#lijst=") === 0;
    var onList = id === "boodschappen" || importing;
    shopping.hidden = !onList;
    count.hidden = onList || !loaded;
    byId("filters").hidden = onList || !loaded;
    library.hidden = onList || !loaded;
    status.hidden = onList || (loaded && !failed);
    library.classList.remove("show-detail");
    if (onList) {
      if (importing) {
        var ids = B.linkIds(location.hash);
        if (loading && ids.some(function (key) { return !findRecipe(key) && !basket.recipes[key]; })) {
          pending = true; tell("Gerechten laden…"); return;
        }
        addRecipes(B.linkItems(location.hash));
        history.replaceState({list:true}, "", "#boodschappen");
      }
      return;
    }
    if (id && !findRecipe(id)) {
      if (loading) {
        pending = true; tell("Gerecht laden…"); status.hidden = true;
        byId("recipe-detail").hidden = true; return;
      }
      history.replaceState(null, "", home); tell("Gerecht niet gevonden."); id = "";
    }
    if (id) {
      select(findRecipe(id)); library.classList.add("show-detail");
      updateToggle();
      back.textContent = history.state && history.state.fromList ? "← Boodschappen" : "← Alle gerechten";
    } else {
      select(findRecipe(state.selectedId) || state.recipes[0]);
    }
  }

  function valid(data) {
    return data && Array.isArray(data.recipes) && data.recipes.every(function (r) {
      return r && typeof r.id === "string" && r.id && typeof r.title === "string" && typeof r.text === "string" &&
        (!r.updated || typeof r.updated === "string");
    });
  }

  function display(data) {
    loaded = true;
    state.recipes = data.recipes.slice().sort(function (a, b) { return a.title.localeCompare(b.title, "nl", {sensitivity:"base"}); });
    var focus = document.activeElement, y = window.scrollY;
    var focusedSource = content.contains(focus) && focus.tagName === "A";
    var focusedId = list.contains(focus) && focus.dataset.id;
    var control = scale.contains(focus) || byId("filters").contains(focus) ? focus.getAttribute("aria-label") || focus.textContent : "";
    renderFilters(); renderList();
    select(findRecipe(state.selectedId) || state.recipes[0]);
    if (shopping.hidden) { status.hidden = true; library.hidden = count.hidden = byId("filters").hidden = false; }
    if (focusedId) {
      Array.prototype.some.call(list.querySelectorAll("button"), function (node) {
        if (node.dataset.id !== focusedId) return false;
        node.focus({preventScroll:true}); return true;
      });
    }
    if (control) {
      Array.prototype.some.call(document.querySelectorAll("#filters button, #scale button"), function (node) {
        if ((node.getAttribute("aria-label") || node.textContent) !== control) return false;
        node.focus({preventScroll:true}); return true;
      });
    }
    if (focusedSource && content.querySelector("a")) content.querySelector("a").focus({preventScroll:true});
    window.scrollTo({top:y, behavior:"instant"});
  }

  function receive(data) {
    if (!valid(data)) { showError("De gerechten konden niet worden gelezen."); return; }
    loading = false;
    var removed = library.classList.contains("show-detail") && !data.recipes.some(function (r) {
      return r.id === state.selectedId;
    });
    save("gerechten.v1", data);
    if (!loaded || JSON.stringify(data.recipes) !== previous) display(data);
    if (pending || removed) route();
  }

  function showError(text) {
    failed = true;
    loading = false;
    status.textContent = loaded ? "Verversen mislukt. Je ziet de laatste kopie." : text;
    status.classList.toggle("is-error", !loaded);
    if (pending) route();
    status.hidden = !shopping.hidden;
  }

  byId("shopping-button").onclick = function () {
    if (!shopping.hidden) return;
    if (!hashId()) listScroll = window.scrollY;
    history.pushState({list:true}, "", "#boodschappen");
    route(); window.scrollTo(0, 0); byId("shopping-title").focus({preventScroll:true});
  };
  back.onclick = byId("shopping-back").onclick = function () { history.back(); };
  search.addEventListener("input", function () {
    state.query = search.value;
    if (!shopping.hidden || pending || (mobile.matches && hashId())) {
      history.replaceState(null, "", home);
      route();
    }
    renderList();
  });
  window.addEventListener("popstate", function () {
    route();
    if (!hashId()) {
      var selected = list.querySelector('[aria-current="true"]');
      if (selected) selected.focus({preventScroll:true});
      window.scrollTo(0, listScroll);
    }
  });
  var cached, previous;
  try { cached = JSON.parse(get("gerechten.v1")); } catch (error) { cached = null; }
  if (valid(cached)) { previous = JSON.stringify(cached.recipes); display(cached); }
  var hash = location.hash;
  if (hash && !history.state) {
    history.replaceState(null, "", home);
    history.pushState(/^#(boodschappen$|lijst=)/.test(hash) ? {list:true} : {recipe:true}, "", hash);
  }
  renderBasket(); route(); loadRecipes();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(function () {});
})();
