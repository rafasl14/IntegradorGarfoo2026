const entregadorSalvo = localStorage.getItem("garfooUsuarioLogado");
let sessaoEntregador = {};
let dadosEntregador = {};

if (entregadorSalvo) {
    try {
        sessaoEntregador = JSON.parse(entregadorSalvo) || {};
        dadosEntregador = { ...(sessaoEntregador.perfilEntregador || {}), ...(sessaoEntregador.dados || {}) };
    } catch (erro) {
        console.error("Não foi possível carregar o entregador:", erro);
    }
}

document.querySelectorAll("[data-entregador-nav]").forEach(item => {
    item.addEventListener("click", () => {
        document.querySelectorAll("[data-entregador-nav]").forEach(navItem => navItem.classList.remove("ativo"));
        item.classList.add("ativo");
    });
});

const painelPedidosDisponiveis = document.querySelector(".entregador-disponiveis");
const botaoTodosPedidos = document.querySelector("[data-toggle-pedidos]");
botaoTodosPedidos?.addEventListener("click", () => {
    const mostrandoTodos = painelPedidosDisponiveis?.classList.toggle("mostrar-todos") || false;
    botaoTodosPedidos.setAttribute("aria-expanded", String(mostrandoTodos));
    botaoTodosPedidos.textContent = mostrandoTodos ? "Ver menos" : "Ver todos";
});

const coordenadasRota = {
    entregador: { lat: -18.9078, lng: -48.2824 },
    restaurante: { lat: -18.9146, lng: -48.2750 },
    cliente: { lat: -18.9228, lng: -48.2638 }
};

const pontosRota = [
    coordenadasRota.entregador,
    coordenadasRota.restaurante,
    coordenadasRota.cliente
];

const mapaRota = document.querySelector("[data-mapa-rota]");
const mapaFallback = document.querySelector("[data-mapa-fallback]");
const elevacaoRota = document.querySelector("[data-elevacao-rota]");
const tokenMapbox = window.GARFOO_MAPA_CONFIG?.mapboxAccessToken?.trim();
let mapaMapbox;
let mapaAlternativo;
let linhaAlternativa;
let coordenadasAlternativas = pontosRota.map(ponto => [ponto.lat, ponto.lng]);
let corridaAceita = false;
let rotaCalculada;
let geometriaRotaCarregada = false;
let marcadorEntregadorMapbox;
let marcadorEntregadorLeaflet;
let marcadorRestauranteMapbox;
let marcadorClienteMapbox;
let marcadorRestauranteLeaflet;
let marcadorClienteLeaflet;
let animacaoRotaId = null;
let etapaRota = window.GarfooCorridas?.obterAtual()?.status || "";
let simulacaoIniciada = false;
const tipoVeiculo = String(sessaoEntregador.perfilEntregador?.tipoVeiculo || dadosEntregador.tipoVeiculo || "moto").trim().toLocaleLowerCase("pt-BR");
const veiculoBicicleta = tipoVeiculo === "bicicleta";
const linkMapa = document.querySelector("[data-link-mapa]");
if (linkMapa) {
    const origem = `${coordenadasRota.entregador.lat},${coordenadasRota.entregador.lng}`;
    const destino = `${coordenadasRota.cliente.lat},${coordenadasRota.cliente.lng}`;
    const paradaRestaurante = `${coordenadasRota.restaurante.lat},${coordenadasRota.restaurante.lng}`;
    linkMapa.href = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origem)}&destination=${encodeURIComponent(destino)}&waypoints=${encodeURIComponent(paradaRestaurante)}&travelmode=driving`;
}

function mostrarFallbackMapa(mensagem) {
    if (!mapaFallback) {
        return;
    }

    mapaFallback.textContent = mensagem;
    mapaFallback.hidden = false;
}

function atualizarResumoRota(rota) {
    const resumo = document.querySelector("[data-resumo-rota]");
    const tempoAteRestaurante = document.querySelector(".entregador-corrida-restaurante > b");
    if (resumo && rota.distance != null && rota.duration != null) {
        resumo.textContent = `${(rota.distance / 1000).toFixed(1).replace(".", ",")} km · ${Math.max(1, Math.round(rota.duration / 60))} min ◷`;
        window.GarfooCorridas?.registrarRota(rota.distance / 1000, Math.max(1, Math.round(rota.duration / 60)));
    }
    if (tempoAteRestaurante && rota.legs?.[0]?.duration != null) {
        tempoAteRestaurante.textContent = `${Math.max(1, Math.round(rota.legs[0].duration / 60))} min`;
        tempoAteRestaurante.hidden = false;
    }
}

function pararAnimacaoEntregador() {
    if (animacaoRotaId !== null) cancelAnimationFrame(animacaoRotaId);
    animacaoRotaId = null;
}

function indiceMaisProximo(coordenadas, destino) {
    return coordenadas.reduce((melhor, ponto, indice) =>
        distanciaQuadrada(ponto, destino) < distanciaQuadrada(coordenadas[melhor], destino) ? indice : melhor, 0);
}

function criarIconeEntregador() {
    const rodas = '<circle cx="13" cy="39" r="6"/><circle cx="39" cy="39" r="6"/>';
    const veiculo = veiculoBicicleta
        ? '<path d="M13 39h13l9-16 10 16H28l-9-15h10m-3 15 7-16"/>'
        : '<path d="M13 39h15l6-8h9l6 8M34 31l5-9h5m-26 17-3-8h8l5 8m3-8h7"/>';
    return `<svg viewBox="0 0 52 52" aria-hidden="true" fill="none" xmlns="http://www.w3.org/2000/svg"><g stroke="#542818" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${rodas}${veiculo}<circle cx="26" cy="9" r="4" fill="#f26a21" stroke="#542818"/><path d="m25 14-5 9 9 5 6 7m-15-12-8 5m13-6 8-3 7 1m-16 3-5 9 9 4" fill="#f26a21"/></g></svg>`;
}

function animarTrechoRota(percurso, duracao, aoConcluir) {
    if (!Array.isArray(percurso) || percurso.length < 2) { aoConcluir?.(); return; }
    pararAnimacaoEntregador();
    const distancias = [0];
    for (let indice = 1; indice < percurso.length; indice++) {
        distancias.push(distancias[indice - 1] + Math.sqrt(distanciaQuadrada(percurso[indice - 1], percurso[indice])));
    }
    const distanciaTotal = distancias[distancias.length - 1];
    if (!distanciaTotal) return;
    const inicio = performance.now();
    const animar = agora => {
        const progresso = Math.min(1, (agora - inicio) / duracao);
        const alvo = distanciaTotal * progresso;
        let indice = 1;
        while (indice < distancias.length - 1 && distancias[indice] < alvo) indice++;
        const trecho = distancias[indice] - distancias[indice - 1] || 1;
        const fracao = (alvo - distancias[indice - 1]) / trecho;
        const ponto = [
            percurso[indice - 1][0] + (percurso[indice][0] - percurso[indice - 1][0]) * fracao,
            percurso[indice - 1][1] + (percurso[indice][1] - percurso[indice - 1][1]) * fracao
        ];
        marcadorEntregadorMapbox?.setLngLat(ponto);
        marcadorEntregadorLeaflet?.setLatLng([ponto[1], ponto[0]]);
        if (progresso < 1) animacaoRotaId = requestAnimationFrame(animar);
        else { animacaoRotaId = null; aoConcluir?.(); }
    };
    animacaoRotaId = requestAnimationFrame(animar);
}

function animarEntregadorNaRota(coordenadas = rotaCalculada?.coordinates || pontosRota.map(ponto => [ponto.lng, ponto.lat])) {
    if (!corridaAceita || !["aguardando-retirada", "andamento"].includes(etapaRota) || !geometriaRotaCarregada || !Array.isArray(coordenadas) || coordenadas.length < 2 || simulacaoIniciada) return;
    simulacaoIniciada = true;
    const indiceRetirada = indiceMaisProximo(coordenadas, [coordenadasRota.restaurante.lng, coordenadasRota.restaurante.lat]);
    const rotaAteRestaurante = coordenadas.slice(0, indiceRetirada + 1);
    const rotaAteCliente = coordenadas.slice(indiceRetirada);
    if (etapaRota === "andamento") {
        animarTrechoRota(rotaAteCliente, 6500, () => { simulacaoIniciada = false; });
        return;
    }
    animarTrechoRota(rotaAteRestaurante, 4500, () => { simulacaoIniciada = false; });
}

function distanciaQuadrada(a, b) {
    const mediaLatitude = (a[1] + b[1]) / 2 * Math.PI / 180;
    const x = (a[0] - b[0]) * Math.cos(mediaLatitude);
    const y = a[1] - b[1];
    return x * x + y * y;
}

function ativarRotaAceita() {
    corridaAceita = true;
    if (mapaAlternativo) {
        [marcadorEntregadorLeaflet, marcadorRestauranteLeaflet, marcadorClienteLeaflet].forEach(marcador => {
            if (marcador && !mapaAlternativo.hasLayer(marcador)) marcador.addTo(mapaAlternativo);
        });
        if (!linhaAlternativa) {
            linhaAlternativa = L.polyline(coordenadasAlternativas, { color: "#e85c05", weight: 6, opacity: 0.95 }).addTo(mapaAlternativo);
        }
        linhaAlternativa.setLatLngs(coordenadasAlternativas);
        mapaAlternativo.fitBounds(linhaAlternativa.getBounds(), { padding: [35, 35], maxZoom: 16, animate: true });
        animarEntregadorNaRota(coordenadasAlternativas.map(([lat, lng]) => [lng, lat]));
        if (elevacaoRota) elevacaoRota.textContent = "Caminho da corrida aceita exibido no mapa.";
        return;
    }
    if (!mapaMapbox || !mapaMapbox.isStyleLoaded()) return;
    if (!mapaMapbox.getLayer("rota-entrega-linha")) return;

    [marcadorEntregadorMapbox, marcadorRestauranteMapbox, marcadorClienteMapbox].forEach(marcador => {
        if (marcador) marcador.getElement().style.visibility = "visible";
    });
    mapaMapbox.setLayoutProperty("rota-entrega-linha", "visibility", "visible");
    const coordenadas = rotaCalculada?.coordinates || pontosRota.map(ponto => [ponto.lng, ponto.lat]);
    const limites = coordenadas.reduce(
        (bounds, ponto) => bounds.extend(ponto),
        new mapboxgl.LngLatBounds(coordenadas[0], coordenadas[0])
    );
    mapaMapbox.fitBounds(limites, { padding: 50, maxZoom: 15, duration: 800 });
    if (elevacaoRota) elevacaoRota.textContent = "Rota da corrida aceita.";
}

function ocultarMarcadoresERota() {
    etapaRota = "";
    simulacaoIniciada = false;
    pararAnimacaoEntregador();
    corridaAceita = false;
    if (mapaMapbox?.getLayer("rota-entrega-linha")) mapaMapbox.setLayoutProperty("rota-entrega-linha", "visibility", "none");
    [marcadorEntregadorMapbox, marcadorRestauranteMapbox, marcadorClienteMapbox].forEach(marcador => {
        if (marcador) marcador.getElement().style.visibility = "hidden";
    });
    if (mapaAlternativo) {
        if (linhaAlternativa) { mapaAlternativo.removeLayer(linhaAlternativa); linhaAlternativa = null; }
        [marcadorEntregadorLeaflet, marcadorRestauranteLeaflet, marcadorClienteLeaflet].forEach(marcador => {
            if (marcador && mapaAlternativo.hasLayer(marcador)) mapaAlternativo.removeLayer(marcador);
        });
    }
}

function usarCorridaAceitaAtual() {
    const corrida = window.GarfooCorridas?.obterAtual();
    if (!corrida) return;
    etapaRota = corrida.status;
    corridaAceita = true;
    geometriaRotaCarregada = false;
    coordenadasRota.restaurante = corrida.restauranteCoord;
    coordenadasRota.cliente = corrida.clienteCoord;
    pontosRota.splice(0, pontosRota.length, coordenadasRota.entregador, coordenadasRota.restaurante, coordenadasRota.cliente);
    const inicio = [coordenadasRota.entregador.lat, coordenadasRota.entregador.lng];
    const retirada = [coordenadasRota.restaurante.lat, coordenadasRota.restaurante.lng];
    const entrega = [coordenadasRota.cliente.lat, coordenadasRota.cliente.lng];
    marcadorEntregadorMapbox?.setLngLat([inicio[1], inicio[0]]);
    marcadorRestauranteMapbox?.setLngLat([retirada[1], retirada[0]]);
    marcadorClienteMapbox?.setLngLat([entrega[1], entrega[0]]);
    marcadorEntregadorLeaflet?.setLatLng(inicio);
    marcadorRestauranteLeaflet?.setLatLng(retirada);
    marcadorClienteLeaflet?.setLatLng(entrega);
    coordenadasAlternativas = [inicio, retirada, entrega];
    if (linkMapa) {
        const origem = `${coordenadasRota.entregador.lat},${coordenadasRota.entregador.lng}`;
        const destino = `${coordenadasRota.cliente.lat},${coordenadasRota.cliente.lng}`;
        const parada = `${coordenadasRota.restaurante.lat},${coordenadasRota.restaurante.lng}`;
        linkMapa.href = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origem)}&destination=${encodeURIComponent(destino)}&waypoints=${encodeURIComponent(parada)}&travelmode=driving`;
    }
    if (mapaMapbox?.getSource("rota-entrega")) {
        mapaMapbox.getSource("rota-entrega").setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: pontosRota.map(ponto => [ponto.lng, ponto.lat]) } });
    }
    ativarRotaAceita();
    recalcularRotaComLocalizacao();
}

window.addEventListener("garfoo:corrida-aceita", usarCorridaAceitaAtual);
window.addEventListener("garfoo:corrida-iniciada", () => {
    etapaRota = "aguardando-retirada";
    simulacaoIniciada = false;
    animarEntregadorNaRota(mapaAlternativo ? coordenadasAlternativas.map(([lat, lng]) => [lng, lat]) : undefined);
});
window.addEventListener("garfoo:corrida-em-rota", () => {
    etapaRota = "andamento";
    simulacaoIniciada = false;
    animarEntregadorNaRota(mapaAlternativo ? coordenadasAlternativas.map(([lat, lng]) => [lng, lat]) : undefined);
});
window.addEventListener("garfoo:corrida-finalizada", ocultarMarcadoresERota);
window.addEventListener("garfoo:corrida-recusada", ocultarMarcadoresERota);
window.addEventListener("garfoo:corrida-sem-atual", ocultarMarcadoresERota);

async function recalcularRotaComLocalizacao() {
    try {
        const pontos = pontosRota.map(ponto => `${ponto.lng},${ponto.lat}`).join(";");
        if (mapaAlternativo) {
            const resposta = await fetch(`https://router.project-osrm.org/route/v1/driving/${pontos}?overview=full&geometries=geojson`);
            const dados = await resposta.json();
            if (!resposta.ok || !dados.routes?.[0]) throw new Error("Rota indisponível");
            if (corridaAceita) atualizarResumoRota(dados.routes[0]);
            geometriaRotaCarregada = true;
            coordenadasAlternativas = dados.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
            if (corridaAceita) animarEntregadorNaRota(dados.routes[0].geometry.coordinates);
            if (linhaAlternativa) {
                linhaAlternativa.setLatLngs(coordenadasAlternativas);
                mapaAlternativo.fitBounds(linhaAlternativa.getBounds(), { padding: [35, 35], maxZoom: 16, animate: true });
            }
            return;
        }
        if (!mapaMapbox?.getSource("rota-entrega")) return;
        const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${pontos}?geometries=geojson&overview=full&steps=false&access_token=${encodeURIComponent(tokenMapbox)}`;
        const resposta = await fetch(url);
        const dados = await resposta.json();
        if (!resposta.ok || !dados.routes?.[0]) throw new Error(dados.message || "Rota indisponível");
        atualizarResumoRota(dados.routes[0]);
        rotaCalculada = dados.routes[0].geometry;
        geometriaRotaCarregada = true;
        if (corridaAceita) animarEntregadorNaRota(rotaCalculada.coordinates);
        mapaMapbox.getSource("rota-entrega").setData({ type: "Feature", properties: {}, geometry: rotaCalculada });
        const limites = rotaCalculada.coordinates.reduce((bounds, ponto) => bounds.extend(ponto), new mapboxgl.LngLatBounds(rotaCalculada.coordinates[0], rotaCalculada.coordinates[0]));
        mapaMapbox.fitBounds(limites, { padding: 50, maxZoom: 15, duration: 800 });
    } catch (erro) {
        console.warn("Não foi possível atualizar a rota com a localização atual:", erro);
    }
}

function mostrarMapaAlternativo(mensagem) {
    const container = document.getElementById("mapa-rota-mapbox");
    if (!container) return;
    if (mapaMapbox) {
        mapaMapbox.remove();
        mapaMapbox = null;
    }
    container.replaceChildren();
    container.style.background = "#e9e7e2";
    if (!window.L) {
        if (!document.querySelector('link[data-leaflet-css]')) {
            const css = document.createElement("link");
            css.rel = "stylesheet";
            css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
            css.dataset.leafletCss = "";
            document.head.appendChild(css);
        }
        if (document.querySelector('script[data-leaflet-js]')) return;
        const script = document.createElement("script");
        script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
        script.dataset.leafletJs = "";
        script.onload = () => iniciarMapaAlternativo(container, mensagem);
        script.onerror = () => mostrarFallbackMapa("Não foi possível carregar o mapa. Verifique sua conexão.");
        document.head.appendChild(script);
        return;
    }
    iniciarMapaAlternativo(container, mensagem);
}

function iniciarMapaAlternativo(container, mensagem) {
    const mapaDiv = document.createElement("div");
    mapaDiv.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    container.replaceChildren(mapaDiv);
    mapaAlternativo = L.map(mapaDiv).setView([coordenadasRota.restaurante.lat, coordenadasRota.restaurante.lng], 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(mapaAlternativo);
    marcadorEntregadorLeaflet = L.marker([coordenadasRota.entregador.lat, coordenadasRota.entregador.lng], {
        icon: L.divIcon({ className: "marcador-rota-leaflet marcador-motoboy", html: criarIconeEntregador(), iconSize: [40, 40], iconAnchor: [20, 20] })
    }).bindPopup("Entregador");
    marcadorRestauranteLeaflet = L.marker([coordenadasRota.restaurante.lat, coordenadasRota.restaurante.lng]).bindPopup("Restaurante — ponto de coleta");
    marcadorClienteLeaflet = L.marker([coordenadasRota.cliente.lat, coordenadasRota.cliente.lng]).bindPopup("Cliente");
    if (mapaFallback) mapaFallback.hidden = true;
    if (elevacaoRota) elevacaoRota.textContent = corridaAceita ? "Buscando o caminho da corrida aceita..." : mensagem;

    const pontos = pontosRota.map(ponto => `${ponto.lng},${ponto.lat}`).join(";");
    fetch(`https://router.project-osrm.org/route/v1/driving/${pontos}?overview=full&geometries=geojson`)
        .then(resposta => {
            if (!resposta.ok) throw new Error("Serviço de rota indisponível");
            return resposta.json();
        })
        .then(dados => {
            const rota = dados.routes?.[0];
            if (!rota) throw new Error("Rota não encontrada");
            coordenadasAlternativas = rota.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
            atualizarResumoRota(rota);
            if (corridaAceita) ativarRotaAceita();
        })
        .catch(erro => console.warn("Exibindo trajeto aproximado no mapa:", erro));
}

function adicionarCssMapbox() {
    if (document.querySelector('link[data-mapbox-css]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.css";
    link.dataset.mapboxCss = "";
    document.head.appendChild(link);
}

function carregarMapbox() {
    if (!mapaRota) return;
    if (!tokenMapbox) {
        mostrarMapaAlternativo("Mapa alternativo carregado; configure o token Mapbox para traçar a rota viária.");
        return;
    }

    adicionarCssMapbox();
    if (window.mapboxgl) {
        inicializarMapaRota();
        return;
    }
    const script = document.createElement("script");
    script.src = "https://api.mapbox.com/mapbox-gl-js/v3.15.0/mapbox-gl.js";
    script.async = true;
    script.onload = inicializarMapaRota;
    script.onerror = () => mostrarMapaAlternativo("Mapa alternativo carregado; o Mapbox não respondeu.");
    document.head.appendChild(script);
}

function inicializarMapaRota() {
    const container = document.getElementById("mapa-rota-mapbox");
    if (!window.mapboxgl || !container) {
        mostrarFallbackMapa("Não foi possível carregar o mapa.");
        return;
    }

    mapboxgl.accessToken = tokenMapbox;
    mapaMapbox = new mapboxgl.Map({
        container,
        style: "mapbox://styles/mapbox/streets-v12",
        center: [coordenadasRota.restaurante.lng, coordenadasRota.restaurante.lat],
        zoom: 13
    });
    let estiloCarregado = false;
    mapaMapbox.on("error", evento => {
        console.error("Falha ao carregar o mapa Mapbox:", evento.error);
        if (!estiloCarregado) mostrarMapaAlternativo("Mapa alternativo carregado; verifique o token ou a conexão do Mapbox.");
    });
    mapaMapbox.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");

    [
        { ponto: coordenadasRota.entregador, rotulo: "🏍️", titulo: "Entregador — início da rota" },
        { ponto: coordenadasRota.restaurante, rotulo: "R", titulo: "Restaurante — coleta do pedido" },
        { ponto: coordenadasRota.cliente, rotulo: "C", titulo: "Cliente" }
    ].forEach(({ ponto, rotulo, titulo }) => {
        const marcador = document.createElement("div");
        marcador.className = "marcador-rota-mapbox";
        if (titulo.startsWith("Entregador")) marcador.classList.add("marcador-motoboy");
        if (titulo.startsWith("Entregador")) marcador.innerHTML = criarIconeEntregador();
        else marcador.textContent = rotulo;
        marcador.setAttribute("aria-label", titulo);
        marcador.style.visibility = "hidden";
        const instanciaMarcador = new mapboxgl.Marker({ element: marcador })
            .setLngLat([ponto.lng, ponto.lat])
            .setPopup(new mapboxgl.Popup({ offset: 18 }).setText(titulo))
            .addTo(mapaMapbox);
        if (titulo.startsWith("Entregador")) marcadorEntregadorMapbox = instanciaMarcador;
        else if (titulo.startsWith("Restaurante")) marcadorRestauranteMapbox = instanciaMarcador;
        else marcadorClienteMapbox = instanciaMarcador;
    });

    mapaMapbox.on("load", async () => {
        estiloCarregado = true;
        mapaFallback.hidden = true;
        const rotaDireta = {
            type: "Feature",
            properties: {},
            geometry: {
                type: "LineString",
                coordinates: pontosRota.map(ponto => [ponto.lng, ponto.lat])
            }
        };
        mapaMapbox.addSource("rota-entrega", { type: "geojson", data: rotaDireta });
        mapaMapbox.addLayer({
            id: "rota-entrega-linha",
            type: "line",
            source: "rota-entrega",
            layout: { "line-cap": "round", "line-join": "round", "visibility": corridaAceita ? "visible" : "none" },
            paint: { "line-color": "#e85c05", "line-width": 5, "line-dasharray": [2, 1] }
        });
        if (!corridaAceita) {
            if (elevacaoRota) elevacaoRota.textContent = "Aceite uma corrida para exibir os pontos e o caminho.";
            return;
        }
        const pontos = pontosRota.map(ponto => `${ponto.lng},${ponto.lat}`).join(";");
        const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${pontos}?geometries=geojson&overview=full&steps=false&access_token=${encodeURIComponent(tokenMapbox)}`;
        try {
            const resposta = await fetch(url);
            const dados = await resposta.json();
            const rota = dados.routes?.[0];
            if (!resposta.ok || !rota) throw new Error(dados.message || "Rota indisponível");

            mapaMapbox.getSource("rota-entrega").setData({ type: "Feature", properties: {}, geometry: rota.geometry });
            mapaMapbox.setPaintProperty("rota-entrega-linha", "line-dasharray", [1, 0]);
            const coordenadas = rota.geometry.coordinates;
            rotaCalculada = rota.geometry;
            geometriaRotaCarregada = true;
            if (corridaAceita) ativarRotaAceita();
            const resumo = document.querySelector("[data-resumo-rota]");
            if (resumo) resumo.textContent = `${(rota.distance / 1000).toFixed(1).replace(".", ",")} km · ${Math.max(1, Math.round(rota.duration / 60))} min ◷`;
            window.GarfooCorridas?.registrarRota(rota.distance / 1000, Math.max(1, Math.round(rota.duration / 60)));
            if (elevacaoRota) elevacaoRota.textContent = "Rota calculada pelo Mapbox.";
        } catch (erro) {
            console.error("Não foi possível calcular a rota:", erro);
            if (elevacaoRota) elevacaoRota.textContent = corridaAceita
                ? "Trajeto aproximado da corrida aceita."
                : "Aguardando uma corrida para exibir a rota.";
            if (corridaAceita) animarEntregadorNaRota(coordenadas);
        }
    });
}

carregarMapbox();
if (["aceita", "aguardando-retirada", "andamento"].includes(window.GarfooCorridas?.obterAtual()?.status)) {
    usarCorridaAceitaAtual();
}
