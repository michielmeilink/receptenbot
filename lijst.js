(function () {
  "use strict";
  var sections = ["Groente & fruit", "Vlees & vis", "Zuivel, kaas & eieren", "Brood",
    "Pasta, rijst & granen", "Blik, saus & bouillon", "Kruiden & bakken", "Overig"];

  function fold(s) {
    return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function cleanLine(line) { return line.trim().replace(/^None\s+/i, ""); }

  function ingredientLines(text) {
    var lines = text.split(/\r?\n/), result = [], active = false;
    lines.some(function (line) {
      line = line.trim();
      if (!active) active = /^ingrediënten:$/i.test(line);
      else if (/^-\s+/.test(line)) result.push(cleanLine(line.slice(1)));
      else if (/^[^:]+:/.test(line)) return true;
      return false;
    });
    return result;
  }

  var units = {
    g: "gram g kg", ml: "ml liter l", el: "el eetlepel eetlepels", tl: "tl theelepel theelepels",
    teen: "teen tenen teentje teentjes", blik: "blik blikje blikjes blikken", stuk: "stuk stuks",
    takje: "takje takjes", blaadje: "blaadje blaadjes", plak: "plak plakken plakje plakjes",
    stengel: "stengel stengels", zak: "zak zakken", pot: "pot potten", bol: "bol bollen",
    doosje: "doosje doosjes", bakje: "bakje bakjes"
  };
  var unitMap = Object.create(null);
  Object.keys(units).forEach(function (unit) {
    units[unit].split(" ").forEach(function (word) { unitMap[word] = unit; });
  });
  var synonyms = { uien: "ui", tomaten: "tomaat", sjalotjes: "sjalot", sjalotten: "sjalot",
    wortels: "wortel", aardappelen: "aardappel", aardappels: "aardappel", eieren: "ei",
    laurierbladen: "laurier", laurierblad: "laurier", laurierblaadjes: "laurier",
    cherrytomaten: "cherrytomaat", cherrytomaatjes: "cherrytomaat", zalmfilets: "zalmfilet",
    chilivlokjes: "chilivlokken", "paprika’s": "paprika", "paprika's": "paprika" };
  function productKey(product) {
    var name = fold(product).replace(/\b(grote|kleine|middelgrote|flinke|verse)\s+/g, "")
      .replace(/cherry tomaten$/, "cherrytomaten");
    return name.split(" ").map(function (word) {
      return Object.prototype.hasOwnProperty.call(synonyms, word) ? synonyms[word] : word;
    }).join(" ");
  }

  function pantry(key) {
    return /^(water|olie|olijfolie|zonnebloemolie|suiker|bloem)$/.test(key) ||
      key.split(/\s+en\s+|\s*[&,/]\s*/).every(function (word) {
        return /^(zout|zeezout|grof zeezout|zeezoutvlokken|peper|zwarte peper)$/.test(word);
      });
  }

  function section(key) {
    if (/bloemkool/.test(key)) return sections[0];
    if (/pindakaas/.test(key)) return sections[5];
    if (/puree|passata|tomatenblokjes|gepelde tomaat|gepureerde tomaat|zongedroogde tomaat|bouillon|saus|bonen|^mais$|pesto|mosterd|azijn|ketjap|sambal|mayonaise|balsamico|olie|uitjes/.test(key)) return sections[5];
    if (/poeder|granulaat|gedroogde|chilivlok|kruiden|zout\b|^(zwarte )?peper|laurier|oregano|kaneel|kruidnagel|steranijs|jeneverbessen|suiker|bloem|meel|pitten|zaad|noten|honing/.test(key)) return sections[6];
    if (/kaas|cheese|mozzarella|burrata|feta|padano|paturain|room|creme fraiche|boter|melk|yoghurt|^ei(dooi(er)?)?$/.test(key)) return sections[2];
    if (/brood|pistolet|ontbijtkoek/.test(key)) return sections[3];
    if (/pasta|penne|tagliatelle|spaghetti|rijst|gnocchi|couscous|havervlokken/.test(key)) return sections[4];
    if (/kip|rund|gehakt\b|spek|zwijn|chorizo|guanciale|pancetta|prosciutto|shortrib|zalm|vis/.test(key)) return sections[1];
    if (/aardappel|knoflook|ui\b|sjalot|wortel|bospeen|pastinaak|selderij|tomaat|trostomaten|paprika|peper|komkommer|mais|spinazie|champignon|courgette|aubergine|sla\b|groenten|kool|rucola|avocado|citroen|limoen|nectarine|appel|banaan|bieslook|tijm|rozemarijn|salie|dille|peterselie|koriander|basilicum/.test(key)) return sections[0];
    return sections[7];
  }

  var number = "(?:\\d+\\s*[½¼¾]|\\d+\\s+\\d+/[1-9]\\d*|\\d+/[1-9]\\d*|\\d+(?:[.,]\\d+)?|[½¼¾])";
  var quantity = new RegExp("^(" + number + ")(?:\\s*[-–]\\s*(" + number + "))?\\s*");
  function value(s) {
    var mixed = /^(\d+)\s*([½¼¾])$/.exec(s) || /^(\d+)\s+(\d+\/\d+)$/.exec(s);
    if (mixed) return Number(mixed[1]) + value(mixed[2]);
    var parts = s.split("/");
    if (parts.length === 2) return parts[0] / parts[1];
    return {"½": .5, "¼": .25, "¾": .75}[s] || Number(s.replace(",", "."));
  }

  function parse(line) {
    var raw = cleanLine(line), notes = [], depth = 0, rest = "", note = "";
    raw.split("").forEach(function (c) {
      if (c === "(") { if (depth > 0) note += c; else rest += " "; depth++; }
      else if (c === ")" && depth) {
        depth--;
        if (depth) note += c;
        else { notes.push(note); note = ""; }
      } else if (depth) note += c;
      else rest += c;
    });
    if (note) notes.push(note);
    rest = rest.trim().replace(/\s+/g, " ").replace(/^rasp van /i, function () { notes.push("rasp"); return ""; });
    var amount = null, unit = "", vague = [];
    rest = rest.replace(/^(?:(?:naar smaak|(?:een )?(?:snufje|scheut(?:je)?|handje(?:vol)?|handvol|beetje|paar|aantal|klontje)|klein klontje|wat|ruime?|evt\.) )+/i,
      function (prefix) { vague.push(prefix.trim()); return ""; });
    var match = quantity.exec(rest);
    if (match && vague.length) {
      vague.push(match[0].trim()); rest = rest.slice(match[0].length);
    } else if (match) {
      amount = { min: value(match[1]), max: value(match[2] || match[1]) };
      rest = rest.slice(match[0].length);
    }
    var measure = /^(?:(grote|kleine|klein|flinke|hele) )?(\S+) /i.exec(rest);
    if (measure && unitMap[measure[2].toLowerCase()]) {
      var word = measure[2].toLowerCase();
      unit = unitMap[word];
      if (measure[1]) notes.push(measure[1]);
      if (amount && /^(kg|liter|l)$/.test(word)) { amount.min *= 1000; amount.max *= 1000; }
      if (!amount) vague.push(measure[2]);
      rest = rest.slice(measure[0].length);
      if (unit === "stuk") unit = ""; // "1 stuk ui" en "1 ui" zijn hetzelfde.
    }
    if (!rest || (amount && (unitMap[rest.toLowerCase()] || !isFinite(amount.min) || !isFinite(amount.max)))) {
      rest = raw; amount = null; unit = ""; notes = []; vague = [];
    }
    var product = rest.replace(/^komkommer komkommer$/i, "komkommer");
    var key = productKey(product);
    if (unit === "blaadje" && key === "laurier") unit = "";
    return { raw: raw, amount: amount, unit: unit, product: product, note: [vague.join(" ")].concat(notes).filter(Boolean).join(", "),
      key: key, section: section(key), pantry: pantry(key), search: product.split(/ of /i)[0] };
  }

  var plural = {teen:"tenen", blik:"blikken", stuk:"stuks", takje:"takjes", blaadje:"blaadjes",
    plak:"plakken", stengel:"stengels", zak:"zakken", pot:"potten", bol:"bollen", doosje:"doosjes", bakje:"bakjes"};
  var factors = [0.5, 1, 2, 3];

  // Past alleen de hoeveelheid vooraan de regel aan; notities en tekst blijven staan.
  function scaleLine(line, factor) {
    line = cleanLine(line);
    if (!factor || factor === 1) return line;
    var prefix = (/^(?:rasp van |evt\. |ruim )/i.exec(line) || [""])[0];
    var rest = line.slice(prefix.length), match = quantity.exec(rest);
    if (!match) return line;
    var min = value(match[1]) * factor, max = value(match[2] || match[1]) * factor;
    if (!isFinite(min) || !isFinite(max)) return line;
    function show(n) {
      n = Math.round(n * 1000) / 1000;
      return {0.5: "½", 0.25: "¼", 0.75: "¾"}[n] || String(n).replace(".", ",");
    }
    rest = rest.slice(match[0].length).replace(/^\S+/, function (word) {
      var unit = unitMap[word.toLowerCase()];
      return !plural[unit] ? word : max > 1 ? plural[unit] : unit;
    });
    return prefix + show(min) + (min === max ? "" : "-" + show(max)) + " " + rest;
  }

  var filters = ["Kip", "Rund", "Gehakt", "Pasta", "Stoof", "Oven"];
  function tags(recipe) {
    var products = ingredientLines(recipe.text).map(function (line) { return parse(line).key; })
      .filter(function (key) { return !/bouillon|kruiden|(tomaten|curry|sesam|pinda|knoflook)pasta|(fijn|grof)gehakt/.test(key); });
    function has(pattern) { return products.some(function (key) { return pattern.test(key); }); }
    var text = fold(recipe.title + "\n" + recipe.text);
    var found = {Kip:has(/\bkip/), Rund:has(/rund|sukade|shortrib/), Gehakt:has(/gehakt$/),
      Pasta:has(/pasta$|penne|tagliatelle|spaghetti|gnocchi/), Stoof:/stoof|stoven|slow.?cook/.test(text), Oven:/\boven/.test(text)};
    return filters.filter(function (name) { return found[name]; });
  }

  function format(amount, unit) {
    if (!amount) return "";
    var scale = amount.min >= 1000 && (unit === "g" || unit === "ml") ? 1000 : 1;
    if (scale === 1000) unit = unit === "g" ? "kg" : "l";
    function display(n) {
      n = Number((n / scale).toFixed(6));
      return {0.5: "½", 0.25: "¼", 0.75: "¾"}[n] || String(n).replace(".", ",");
    }
    return display(amount.min) + (amount.max === amount.min ? "" : "-" + display(amount.max)) +
      (unit ? " " + (amount.max > 1 && plural[unit] || unit) : "");
  }

  function merge(entries) {
    var groups = Object.create(null);
    entries.forEach(function (entry) {
      var p = parse(scaleLine(entry.line, entry.factor)), exact = parse(entry.line).amount;
      // Reken met de exacte waarde, niet met de afgeronde weergave.
      if (p.amount && exact) p.amount = {min:exact.min * (entry.factor || 1), max:exact.max * (entry.factor || 1)};
      if (p.key === "water") return;
      var group = groups[p.key];
      if (!group) {
        group = groups[p.key] = { key:p.key, product:p.product, search:p.search, section:p.section,
          pantry:p.pantry, totals:{}, recipes:[], notes:[], extras:[], lines:[] };
      }
      group.lines.push(p.raw);
      if (entry.extra !== undefined) group.extras.push(entry.extra);
      if (entry.title && group.recipes.indexOf(entry.title) < 0) group.recipes.push(entry.title);
      if (p.note && group.notes.indexOf(p.note) < 0) group.notes.push(p.note);
      if (p.amount) {
        var sum = group.totals[p.unit] || {min:0, max:0};
        sum.min += p.amount.min; sum.max += p.amount.max;
        group.totals[p.unit] = sum;
      } else group.unmeasured = true;
    });
    return Object.keys(groups).map(function (key) {
      var group = groups[key];
      group.quantity = Object.keys(group.totals).map(function (unit) {
        return format(group.totals[unit], unit);
      }).join(" + ");
      // "250 ml melk" plus een losse "melk" wordt "250 ml + wat melk".
      if (group.quantity && group.unmeasured) group.quantity += " + wat";
      return group;
    });
  }

  function label(group) {
    return (group.quantity ? group.quantity + " " : "") + group.product;
  }

  // Snij-instructies horen bij het koken, niet in de winkel. Ze blijven in het recept staan.
  function shopNote(note) {
    return note.split(/,\s+/).filter(function (part) {
      if (/vervang|anders|optione|weggelaten|kant-en-klaar|handje|handvol|^of (?!naar smaak)|^\(?\d+(-\d+)? ?g\b/i.test(part)) return true;
      return !/^(wat|beetje|flinke|hele|(evt\. )?snufje|klein klontje|maximaal)$|gesnipperd|gehakt$|gesneden|geperst|geplet|geraspt|gerist|gekneusd|verkruimeld|gehalveerd|geschild|afgeborsteld|uitgelekt|blokjes|partjes|plakjes|stukken|dobbelsteentjes|versgemalen|^rasp$|^sap van$|naar smaak|garnering|topping|om in te bakken|^\(?voor /i.test(part);
    }).join(", ");
  }

  function shareText(groups) {
    var lines = [], home = [];
    groups.forEach(function (g) {
      if (g.checked) return;
      var notes = g.notes.map(shopNote).filter(Boolean);
      if (g.pantry) home.push(g.product);
      else lines.push(label(g) + (notes.length ? " (" + notes.join(", ") + ")" : ""));
    });
    if (home.length) lines.push("Check thuis: " + home.join(", "));
    return lines.join("\n");
  }

  function words(query) { return fold(query).trim().split(/\s+/); }
  function matches(recipe, query) {
    var text = fold(recipe.title + "\n" + recipe.text);
    return words(query).every(function (word) { return text.indexOf(word) >= 0; });
  }
  function rank(recipe, query) {
    var title = fold(recipe.title);
    return words(query).filter(function (word) { return title.indexOf(word) >= 0; }).length;
  }

  function empty() { return {recipes:Object.create(null), checked:Object.create(null), extras:[]}; }
  function entries(state) {
    var result = [];
    Object.keys(state.recipes).forEach(function (id) {
      var recipe = state.recipes[id];
      recipe.lines.forEach(function (line) { result.push({line:line, title:recipe.title, factor:recipe.factor}); });
    });
    return result.concat(state.extras.map(function (item) { return {line:item.text, extra:item.id}; }));
  }

  function change(state, action) {
    var next = empty(), added = [];
    Object.keys(state.recipes).forEach(function (id) {
      if (id !== action.removeRecipe) next.recipes[id] = state.recipes[id];
    });
    next.extras = state.extras.filter(function (item) { return item.id !== action.removeExtra; });
    (action.add || []).forEach(function (recipe) {
      if (!recipe.lines.length || next.recipes[recipe.id]) return;
      next.recipes[recipe.id] = {title:recipe.title, lines:recipe.lines.slice(), factor:recipe.factor || 1};
      added = added.concat(recipe.lines);
    });
    var scaled = action.scale && next.recipes[action.scale.id];
    if (scaled && factors.indexOf(action.scale.factor) >= 0) {
      // Meer nodig dan eerst: dan is het vinkje niet meer waar.
      if (action.scale.factor > (scaled.factor || 1)) added = added.concat(scaled.lines);
      next.recipes[action.scale.id] = {title:scaled.title, lines:scaled.lines, factor:action.scale.factor};
    }
    if (action.extra) { next.extras.push(action.extra); added.push(action.extra.text); }
    entries(next).forEach(function (entry) {
      var key = parse(entry.line).key;
      if (state.checked[key] === true) next.checked[key] = true;
    });
    added.forEach(function (line) { delete next.checked[parse(line).key]; });
    return next;
  }

  function read(raw) {
    try {
      var data = JSON.parse(raw);
      function record(obj) { return obj && typeof obj === "object" && !Array.isArray(obj); }
      function valid(s) { return typeof s === "string" && s.trim().length > 0; }
      if (!record(data.recipes) || !record(data.checked) || !Array.isArray(data.extras) ||
          !Object.keys(data.recipes).every(function (id) {
            var r = data.recipes[id];
            return valid(r.title) && Array.isArray(r.lines) && r.lines.every(valid);
          }) || !data.extras.every(function (item) { return (valid(item.id) || Number.isFinite(item.id)) && valid(item.text); })) return empty();
      Object.keys(data.recipes).forEach(function (id) {
        if (!data.recipes[id].lines.length) delete data.recipes[id];
        else if (factors.indexOf(data.recipes[id].factor) < 0) data.recipes[id].factor = 1;
      });
      return change(data, {});
    } catch (error) { return empty(); }
  }

  // Een deellink is "#lijst=id,id~2": het getal na ~ is de vermenigvuldiging.
  function linkItems(hash) {
    if (hash.indexOf("#lijst=") !== 0) return [];
    var seen = Object.create(null), result = [];
    hash.slice(7, 5000).split(",").forEach(function (part) {
      var match = /^([\w-]+)(?:~([\d.]+))?$/.exec(part);
      if (!match || seen[match[1]] || result.length === 50) return;
      seen[match[1]] = true;
      var factor = Number(match[2] || 1);
      result.push({id:match[1], factor:factors.indexOf(factor) < 0 ? 1 : factor});
    });
    return result;
  }
  function linkIds(hash) { return linkItems(hash).map(function (item) { return item.id; }); }

  var api = {sections:sections, ingredientLines:ingredientLines, cleanLine:cleanLine, parse:parse,
    merge:merge, format:format, label:label, shareText:shareText, shopNote:shopNote, matches:matches, rank:rank,
    empty:empty, entries:entries, change:change, read:read, linkIds:linkIds, linkItems:linkItems,
    factors:factors, scaleLine:scaleLine, filters:filters, tags:tags};
  if (typeof window !== "undefined") window.Boodschappen = api;
  if (typeof module !== "undefined") module.exports = api;
})();
