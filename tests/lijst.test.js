const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../lijst");
const { recipes } = require("./fixtures/recepten.json");

test("Ingrediënten stoppen bij de volgende kop, ook bij CRLF", () => {
  assert.deepEqual(B.ingredientLines("- voor\r\nIngrediënten:\r\n- None zout\r\n- ui\r\nBereiding:\r\n- na"), ["zout", "ui"]);
  assert.equal(B.cleanLine("Nonnetje"), "Nonnetje");
  assert.deepEqual(B.ingredientLines(""), []);
});

test("Hoeveelheden, eenheden, product en notities uit de voorbeeldregels", () => {
  for (const [line, quantity, product, note] of [
    ["250 g spaghetti", "250 g", "spaghetti"],
    ["1mozzarella", "1", "mozzarella"],
    ["1,5 kg kippendijenfilet", "1,5 kg", "kippendijenfilet"],
    ["1.2 kg runderpoulet ((in blokjes))", "1,2 kg", "runderpoulet", "in blokjes"],
    ["½-1 plak ontbijtkoek", "½-1 plak", "ontbijtkoek"],
    ["1/2 limoen (sap van)", "½", "limoen", "sap van"],
    ["None zout en peper", "", "zout en peper"],
    ["naar smaak peper", "", "peper", "naar smaak"],
    ["Paar takjes Verse tijm", "", "Verse tijm", "Paar takjes"],
    ["2 stuks (à 125 g) zalmfilets (bevroren, met huid)", "2", "zalmfilets", "à 125 g, bevroren, met huid"],
    ["1 blik (400g) witte bonen (uitgelekt)", "1 blik", "witte bonen", "400g, uitgelekt"],
    ["50 gram zonnebloempitten (kan vervangen worden door extra noten", "50 g", "zonnebloempitten", "extra noten"],
    ["Rasp van 0,5 Citroen", "½", "Citroen", "rasp"],
    ["evt. snufje zoetstof/suiker", "", "zoetstof/suiker", "evt. snufje"],
    ["1 komkommer komkommer (in dunne plakjes (mandoline/kaasschaaf))", "1", "komkommer", "mandoline/kaasschaaf"],
    ["¼ liter melk", "250 ml", "melk"],
    ["¾ tl oregano", "¾ tl", "oregano"],
    ["(onbekend)", "", "(onbekend)"]
  ]) {
    const p = B.parse(line);
    assert.equal(B.format(p.amount, p.unit), quantity, line);
    assert.equal(p.product, product, line);
    if (note) assert.ok(p.note.includes(note), line);
    if (!quantity) assert.equal(p.amount, null);
  }
  assert.equal(B.parse("1 bol burrata of mozzarella (klein)").search, "burrata");
  for (const prefix of ["snufje", "scheutje", "handjevol", "beetje", "wat", "een aantal", "klontje", "ruime"]) {
    assert.equal(B.parse(prefix + " boter").note, prefix);
  }
});

test("Stuks tellen op bij losse aantallen", () => {
  const [ui] = require("../lijst.js").merge([{line:"1 stuk ui"}, {line:"2 uien"}]);
  require("node:assert").strictEqual(ui.quantity, "3");
});

test("Optellen per eenheid en behoud van bronnen, notities en soorten", () => {
  const groups = B.merge(["2-3 grote uien (gesneden)", "1 ui", "50 gram ui", "rode ui", "gedroogde koriander", "verse koriander"]
    .map((line, i) => ({line, title:"gerecht " + i})));
  assert.equal(groups.length, 4);
  assert.equal(groups[0].quantity, "3-4 + 50 g");
  assert.deepEqual(groups[0].recipes, ["gerecht 0", "gerecht 1", "gerecht 2"]);
  assert.deepEqual(groups[0].notes, ["gesneden"]);
  assert.equal(B.merge([{line:"1 l melk"}, {line:"500 ml melk"}])[0].quantity, "1,5 l");
});

test("Afdelingen en voorraad onderscheiden pepers, sauzen en smaakmakers", () => {
  for (const [i, products] of [
    [0, ["jalapeño peper", "poblano pepers", "paprika", "gehakte knoflook"]],
    [1, ["kipfilet", "zalmfilets"]], [2, ["geraspte kaas", "ongezouten boter"]], [3, ["brood"]], [4, ["rijst"]],
    [5, ["tomatenpuree", "passata", "tomatenblokjes", "kippenbouillon", "chipotle peper in adobo saus"]],
    [6, ["selderijzout", "knoflookpoeder", "paprikapoeder", "gedroogde kruiden", "chilivlokken"]]
  ]) {
    for (const product of products) {
      const p = B.parse(product);
      assert.equal(p.section, B.sections[i], product);
      assert.equal(p.pantry, false, product);
    }
  }
  for (const product of ["water", "grof zeezout", "zeezoutvlokken", "peper en zout", "zwarte peper", "olie", "olijfolie", "zonnebloemolie", "suiker", "bloem"]) {
    assert.ok(B.parse(product).pantry, product);
  }
  const groups = B.merge(["ui", "water", "zout", "1 jalapeño peper", "2 poblano pepers", "4 el chipotle peper in adobo saus", "1 tl selderijzout", "peper"].map(line => ({line})));
  groups[0].checked = true;
  assert.equal(B.shareText(groups), "1 jalapeño peper\n2 poblano pepers\n4 el chipotle peper in adobo saus\n1 tl selderijzout\nCheck thuis: zout, peper");
});

test("Echte recepten behouden alle regels behalve water en alleen goedgekeurde sleutels worden samengevoegd", () => {
  const entries = recipes.flatMap(r => B.ingredientLines(r.text).map(line => ({line, title:r.title})));
  assert.equal(entries.length, 409);
  const groups = B.merge(entries);
  assert.deepEqual(groups.flatMap(g => g.lines).sort(), entries.map(e => e.line).filter(line => line !== "1 eetlepel water").sort());
  assert.doesNotMatch(JSON.stringify(groups), /\bNone\b/);
  assert.ok(groups.every(g => g.key && g.product && g.search));
  assert.ok(groups.filter(g => g.section === "Overig").length <= groups.length * .05);
  const approved = "aardappel|avocado|bieslook|bleekselderij|bloem|boter|burrata|cherrytomaat|chilivlokken|chorizo|citroen|courgette|ei|extra vierge olijfolie|gebakken uitjes|gedroogde koriander|geraspte kaas|gerookt paprikapoeder|gnocchi|italiaanse kruiden|ketjap manis|kipfilet|kippenbouillon|knoflook|knoflookgranulaat|knoflookpoeder|komijnpoeder|komkommer|koriander|laurier|limoen|mayonaise|olie|olijfolie|oregano|paprikapoeder|parmezaanse kaas|peper|peterselie|pompoenpitten|rode paprika|rode pesto|rode ui|rode wijn|rozemarijn|rucola|runderbouillon|rundergehakt|sjalot|slagroom|spinazie|suiker|tijm|tomaat|tomatenblokjes|tomatenpassata|tomatenpuree|ui|uienpoeder|witte ui|witte wijnazijn|wortel|zongedroogde tomaat|zonnebloemolie|zout|zout en peper|zwarte peper";
  assert.deepEqual(groups.filter(g => g.lines.length > 1).map(g => g.key).sort(), approved.split("|"));
});

test("Zoeken met accenten en losse woorden, titel eerst", () => {
  assert.ok(recipes.some(r => /ragù/i.test(r.title) && B.matches(r, "ragu")));
  assert.ok(recipes.some(r => B.matches(r, "kip pasta")));
  assert.ok(!B.matches({title:"kip", text:""}, "kip pasta"));
  assert.ok(B.rank({title:"kip"}, "kip") > B.rank({title:"pasta", text:"kip"}, "kip"));
});

test("Momentopnamen en eigen items delen vinkjes, lege recepten worden overgeslagen", () => {
  const recipe = {id:"a", title:"A", lines:["2 uien", "1 tomaat"]};
  let s = B.change(B.empty(), {add:[recipe, {id:"b", title:"B", lines:[]}]});
  assert.equal(s.recipes.b, undefined);
  s.checked.ui = s.checked.tomaat = true;
  assert.deepEqual(B.change(s, {add:[recipe]}), s);
  s = B.change(s, {extra:{id:"x", text:"1 ui"}});
  assert.equal(s.checked.ui, undefined);
  assert.ok(s.checked.tomaat);
  s.checked.ui = true;
  s = B.change(s, {removeRecipe:"a"});
  assert.ok(s.checked.ui);
  assert.equal(s.checked.tomaat, undefined);
  assert.deepEqual(B.read(JSON.stringify(s)), s);
  assert.deepEqual(B.change(s, {removeExtra:"x"}), B.empty());
  assert.equal(B.change(s, {add:[recipe]}).checked.ui, undefined);
});

test("Kapotte opslag en begrensde deellinks", () => {
  for (const raw of [null, "{", "null", "{}", '{"recipes":{"a":{}},"checked":{},"extras":[]}']) {
    assert.deepEqual(B.read(raw), B.empty());
  }
  assert.deepEqual(B.linkIds("#lijst=a,b_2,a,../bad,,c-3"), ["a", "b_2", "c-3"]);
  assert.equal(B.linkIds("#lijst=" + Array.from({length:60}, (_, i) => i).join(",")).length, 50);
});

test("Vage hoeveelheid met getal houdt het product schoon", () => {
  const p = require("../lijst.js").parse("evt. 2 el olijfolie");
  const assert = require("node:assert");
  assert.strictEqual(p.key, "olijfolie"); assert.strictEqual(p.amount, null);
  assert.strictEqual(p.pantry, true); assert.strictEqual(p.note, "evt. 2 el");
  assert.strictEqual(require("../lijst.js").parse("ruim 1 kg aardappelen").key, "aardappel");
});

test("Extreem lange deellink blijft begrensd", () => {
  const ids = Array.from({length: 1e5}, (_, i) => "id" + i).join(",");
  require("node:assert").strictEqual(require("../lijst.js").linkIds("#lijst=" + ids).length, 50);
});

test("Losse extra blijft zichtbaar naast een gemeten hoeveelheid", () => {
  const B = require("../lijst.js"), assert = require("node:assert");
  const groups = B.merge([{line:"250 ml melk"}, {line:"melk", extra:1}]);
  assert.strictEqual(B.shareText(groups), "250 ml + wat melk");
  assert.strictEqual(B.parse("bloemkool").section, "Groente & fruit");
  assert.strictEqual(B.parse("pindakaas").section, "Blik, saus & bouillon");
});

test("Snij-instructies blijven uit de winkellijst, nuttige notities niet", () => {
  const B = require("../lijst.js"), assert = require("node:assert");
  for (const note of ["gesnipperd", "in blokjes", "naar smaak", "maximaal", "fijngehakt, voor garnering"]) assert.ok(!B.shopNote(note), note);
  for (const note of ["of pancetta", "400 g", "à 125 g", "bevroren, met huid"]) assert.ok(B.shopNote(note), note);
  assert.strictEqual(B.shopNote("versgeraspt, of Pecorino"), "of Pecorino");
  assert.strictEqual(B.shopNote("400g, uitgelekt en afgespoeld"), "400g");
  assert.strictEqual(B.shareText(B.merge([{line:"1 blaadje laurier"}, {line:"1 laurierblad"}, {line:"2 rode uien (gesnipperd)"}])), "2 laurier\n2 rode uien");
});

test("Omrekenen, ook samen met andere recepten en via een deellink", () => {
  const B = require("../lijst.js"), assert = require("node:assert");
  const cases = [["250 g spaghetti", 2, "500 g spaghetti"], ["1,5 kg kip", 0.5, "0,75 kg kip"], ["½-1 plak ontbijtkoek", 2, "1-2 plakken ontbijtkoek"],
    ["2 blikjes mais", 0.5, "1 blik mais"], ["1mozzarella", 3, "3 mozzarella"], ["1 blik (400g) bonen", 2, "2 blikken (400g) bonen"],
    ["naar smaak zout", 2, "naar smaak zout"], ["Rasp van 0,5 Citroen", 2, "Rasp van 1 Citroen"], ["1 ui", 0.5, "½ ui"]];
  for (const [line, factor, expected] of cases) assert.strictEqual(B.scaleLine(line, factor).replace("0,75", "0,75").replace("¾", "0,75"), expected);
  let state = B.change(B.empty(), {add:[{id:"a", title:"A", lines:["250 ml melk"], factor:2}, {id:"b", title:"B", lines:["100 ml melk"]}]});
  assert.strictEqual(B.merge(B.entries(state))[0].quantity, "600 ml");
  state.checked.melk = true;
  state = B.change(state, {scale:{id:"a", factor:1}});
  assert.ok(state.checked.melk);
  state = B.change(state, {scale:{id:"a", factor:3}});
  assert.ok(!state.checked.melk);
  assert.strictEqual(B.change(state, {scale:{id:"a", factor:99}}).recipes.a.factor, 3);
  assert.strictEqual(B.read(JSON.stringify({recipes:{x:{title:"X", lines:["1 ui"]}}, checked:{}, extras:[]})).recipes.x.factor, 1);
  assert.deepStrictEqual(B.linkItems("#lijst=a~2,b,c~7,a"), [{id:"a", factor:2}, {id:"b", factor:1}, {id:"c", factor:1}]);
});

test("Filters letten op producten, niet op bouillon of kruiden", () => {
  const B = require("../lijst.js"), assert = require("node:assert");
  const tags = lines => B.tags({title:"Test", text:"Ingrediënten:\n- " + lines.join("\n- ") + "\n\nBereiding:\n1. Klaar."});
  assert.deepStrictEqual(tags(["1 runderbouillonblokje of -pasta", "200 ml kippenbouillon", "kipkruiden"]), []);
  assert.deepStrictEqual(tags(["500 g rundergehakt", "300 g penne"]), ["Rund", "Gehakt", "Pasta"]);
});

test("Exact rekenen met breuken en gemengde getallen", () => {
  const B = require("../lijst.js"), assert = require("node:assert");
  const half = line => B.merge([{line, factor:0.5}])[0].quantity;
  assert.strictEqual(half("¼ liter melk"), "125 ml");
  assert.strictEqual(half("0,005 kg gist"), "2,5 g");
  assert.strictEqual(B.scaleLine("1½ kg aardappelen", 2), "3 kg aardappelen");
  assert.strictEqual(B.scaleLine("1 1/2 kg aardappelen", 2), "3 kg aardappelen");
  assert.strictEqual(B.merge([{line:"1½ kg aardappelen"}])[0].quantity, "1,5 kg");
  const tags = line => B.tags({title:"", text:"Ingrediënten:\n- " + line});
  assert.deepStrictEqual(tags("2 el rode currypasta"), []); assert.deepStrictEqual(tags("peterselie fijngehakt"), []);
});
