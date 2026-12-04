const assert = require("node:assert/strict");
const fs = require("node:fs");

const html = fs.readFileSync("entregadorSemLogin.html", "utf8");
const css = fs.readFileSync("entregadorSemLogin.css", "utf8");
const js = fs.readFileSync("entregadorSemLogin.js", "utf8");

for (const id of ["inicio", "vantagens", "requisitos", "passos", "ganhos", "depoimentos", "estatisticas"]) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
}

assert.match(html, /(entregadorIndex|bannerEntregador)\.png/);
assert.match(html, /data-abrir-cadastro/);
assert.match(html, /footer\.css/);
assert.match(html, /entregadorSemLogin\.css/);
assert.match(html, /entregadorSemLogin\.js/);
assert.match(css, /@media/);
assert.match(js, /scrollIntoView/);

console.log("Estrutura da página pública aprovada.");
