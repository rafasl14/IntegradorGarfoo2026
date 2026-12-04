(() => {
  const state = {
    restaurant: null,
    menu: [],
    orders: [],
    addresses: [],
    data: null,
    editingId: null,
    restaurants: [],
    ownerName: "",
    ownerId: null,
    activeRestaurantId: null,
    deletedRestaurantIds: [],
    isAnnaLaura: false,
    restaurantCreationDate: "2026-11-14"
  };
  let ownerReady = Promise.resolve();
  let ownerInitializing = true;

  const RESTAURANTS_KEY = "garfoo-owner-restaurantes";

  const $ = selector => document.querySelector(selector);

  const money = value =>
    Number(value || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });

  const formatOrderNumber = order => {
    const number = String(order?.codPedido ?? order?.numero ?? "").trim();
    if (/^GF-/i.test(number)) return number.toUpperCase();
    return `GF-${number.replace(/\D/g, "").padStart(6, "0")}`;
  };

  const normalizeRestaurantName = value => String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR");

  function pedidosDoClienteParaRestaurante(restaurantId, restaurantName) {
    let pedidos = [];
    try {
      const salvos = JSON.parse(localStorage.getItem("garfooPedidosCliente") || "[]");
      pedidos = Array.isArray(salvos) ? salvos : [];
    } catch (error) {
      console.warn("Não foi possível carregar pedidos de clientes:", error);
      return [];
    }

    const idAlvo = String(restaurantId);
    const nomeAlvo = normalizeRestaurantName(restaurantName);
    const restauranteNovo = idAlvo.startsWith("novo-");
    return pedidos.slice().reverse().flatMap(pedido => {
      const itens = (pedido.itens || []).filter(item => {
        if (item.codRestaurante != null && item.codRestaurante !== "") {
          return String(item.codRestaurante) === idAlvo;
        }
        if (restauranteNovo) return false;
        return normalizeRestaurantName(item.restaurante) === nomeAlvo;
      });
      if (!itens.length) return [];

      const valorItens = itens.reduce((soma, item) =>
        soma + (Number(item.preco) || 0) * Math.max(1, Number(item.quantidade) || 1), 0);
      const data = new Date(pedido.dataHora || pedido.dataHoraPedido || "");
      const dataHora = Number.isNaN(data.getTime())
        ? "Data indisponível"
        : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(data);

      return [{
        codPedido: pedido.numero || pedido.id,
        pedidoClienteId: String(pedido.numero || pedido.id || ""),
        dataHoraPedido: dataHora,
        statusPedido: pedido.statusEntrega || pedido.statusPedido || pedido.status || "Pedido confirmado",
        valorPedido: valorItens,
        clienteNome: pedido.clienteNome || pedido.nomeCliente || "Cliente",
        itensPedido: itens.map(item => ({
          nome: item.nome || "Prato",
          quantidade: Math.max(1, Number(item.quantidade) || 1)
        }))
      }];
    });
  }

  function pedidosDoRestaurante(restaurantId, restaurantName) {
    const pedidosJson = (state.data?.pedidos || []).filter(
      order => String(order.codRestaurante) === String(restaurantId)
    ).map(order => {
      if (Array.isArray(order.itensPedido) && order.itensPedido.length) return order;
      if (String(restaurantId) !== "1" && normalizeRestaurantName(restaurantName) !== "le verre") return order;

      const itensBase = (state.data?.itensPedido || []).filter(
        item => String(item.codPedido) === String(order.codPedido)
      );
      const restaurante = state.data?.restaurantes?.find(
        item => String(item.codRestaurante) === String(restaurantId)
      );
      const nomesPratos = new Map((restaurante?.cardapio || []).map(item => [
        String(item.codItemCardapio),
        item.produto?.nomeProd || item.nome || "Prato"
      ]));
      const quantidades = new Map();
      itensBase.forEach(item => {
        const idPrato = String(item.codItemCardapio);
        const quantidade = Math.max(1, Number(item.quantItemPed) || 1);
        const atual = quantidades.get(idPrato) || 0;
        quantidades.set(idPrato, atual + quantidade);
      });
      const itensPedido = [...quantidades].map(([idPrato, quantidade]) => ({
        nome: nomesPratos.get(idPrato) || "Prato",
        quantidade
      }));

      return itensPedido.length ? { ...order, itensPedido } : order;
    });
    const pedidosCliente = pedidosDoClienteParaRestaurante(restaurantId, restaurantName);
    const idsCliente = new Set(pedidosCliente.map(order => String(order.pedidoClienteId)));
    return [
      ...pedidosCliente,
      ...pedidosJson.filter(order => !idsCliente.has(String(order.codPedido)))
    ];
  }

  const escapeHtml = value =>
    String(value ?? "").replace(/[&<>'"]/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;"
    })[char]);
  const statusPedidoExibido = status => /entregue/i.test(String(status || "")) ? "Entregue" : status;

  function save() {
    if (!state.restaurant) return false;

    if (state.addresses.length && state.addresses[0]) {
      state.restaurant.enderecoRes = state.addresses[0];
    }

    const restaurantName = String(state.restaurant.nomeRes || "").trim();
    if (!restaurantName) {
      alert("Informe o nome do restaurante antes de salvar.");
      $("#restaurant-form [name=nomeRes]")?.focus();
      return false;
    }

    const registro = { restaurant: state.restaurant, menu: state.menu, addresses: state.addresses };
    try {
      localStorage.setItem(`garfoo-owner-${state.restaurant.codRestaurante}`, JSON.stringify(registro));
      localStorage.setItem(`garfoo-public-${state.restaurant.codRestaurante}`, JSON.stringify({ id: state.restaurant.codRestaurante, restaurant: state.restaurant, menu: state.menu }));
    } catch (error) {
      console.error("Não foi possível salvar os dados do restaurante:", error);
      alert("Não foi possível salvar. Reduza o tamanho das imagens e tente novamente.");
      return false;
    }

    const existing = state.restaurants.findIndex(
      item => String(item.id) === String(state.restaurant.codRestaurante)
    );

    const summary = {
      id: state.restaurant.codRestaurante,
      ownerId: state.ownerId,
      nomeRes: restaurantName,
      linkLogoRes: state.restaurant.linkLogoRes || "./Fotos/logoFooter.png"
    };

    if (existing >= 0) state.restaurants[existing] = summary;
    else state.restaurants.push(summary);

    state.activeRestaurantId = state.restaurant.codRestaurante;
    persistRestaurantIndex();
    renderSidebarRestaurants();
    renderSidebarStore();
    return true;
  }

  function persistRestaurantIndex() {
    let current = {}; try { current = JSON.parse(localStorage.getItem(RESTAURANTS_KEY) || "{}"); } catch {}
    const activeIds = new Set(state.restaurants.map(item => String(item.id)));
    const otherOwners = (current.restaurants || []).filter(item => Number(item.ownerId) !== Number(state.ownerId) && !activeIds.has(String(item.id)));
    localStorage.setItem(RESTAURANTS_KEY, JSON.stringify({
      restaurants: [...otherOwners, ...state.restaurants],
      activeId: state.activeRestaurantId,
      deletedByOwner: { ...(current.deletedByOwner || {}), [String(state.ownerId)]: state.deletedRestaurantIds },
      deletedIds: state.deletedRestaurantIds
    }));
  }

  function getOwnerName(savedUser, ownerFromData) {
    const possibleNames = [
      savedUser?.dados?.nomeUsuario,
      savedUser?.nomeUsuario,
      savedUser?.dados?.nomeCompletoUsuario,
      savedUser?.nomeCompletoUsuario,
      savedUser?.dados?.nomeCadastro,
      savedUser?.nomeCadastro,
      savedUser?.dados?.nome,
      savedUser?.nome,
      ownerFromData?.nomeUsuario,
      ownerFromData?.nome
    ];

    const name = possibleNames.find(value =>
      typeof value === "string" && value.trim() && !value.includes("@")
    );

    return name ? name.trim() : "Proprietário";
  }

  function renderOwnerName() {
    $("#topbar-greeting-name").textContent = `Olá, ${state.ownerName}!`;
  }

  function renderSidebarStore() {
    if (!state.restaurant) return;

    $("#sidebar-name").textContent =
      state.restaurant.nomeRes || "Novo restaurante";

    $("#sidebar-logo").src =
      state.restaurant.linkLogoRes || "./Fotos/logoFooter.png";
    const logoRestaurante = state.restaurant.linkLogoRes || "./Fotos/logoFooter.png";
    const avatarTopo = $("#topbar-avatar");
    if (avatarTopo) {
      avatarTopo.src = logoRestaurante;
      avatarTopo.alt = `Logo do restaurante ${state.restaurant.nomeRes || ""}`.trim();
    }
  }

  function renderSidebarRestaurants() {
    const list = $("#sidebar-restaurant-list");
    if (!list) return;

    list.innerHTML = state.restaurants.map(restaurant => `
      <div class="sidebar-restaurant-row">
        <button type="button" class="sidebar-restaurant-option"
          data-restaurant-id="${escapeHtml(restaurant.id)}"
          aria-current="${String(restaurant.id) === String(state.activeRestaurantId)}">
          <img src="${escapeHtml(restaurant.linkLogoRes || "./Fotos/logoFooter.png")}" alt="">
          <span>${escapeHtml(restaurant.nomeRes || "Novo restaurante")}</span>
        </button>
        <button type="button" class="delete-restaurant-option"
          data-delete-restaurant="${escapeHtml(restaurant.id)}"
          aria-label="Apagar ${escapeHtml(restaurant.nomeRes || "restaurante")}" title="Apagar restaurante">
          <span aria-hidden="true">×</span>
        </button>
      </div>
    `).join("");
  }

  function deleteRestaurantById(id) {
    const restaurant = state.restaurants.find(
      item => String(item.id) === String(id)
    );

    if (!restaurant) return;

    if (state.restaurants.length <= 1) {
      alert("É necessário manter pelo menos um restaurante cadastrado.");
      return;
    }

    const confirmed = confirm(
      `Tem certeza de que deseja apagar o restaurante "${restaurant.nomeRes}"? Essa ação não poderá ser desfeita.`
    );

    if (!confirmed) return;

    state.restaurants = state.restaurants.filter(
      item => String(item.id) !== String(id)
    );

    state.deletedRestaurantIds = [
      ...new Set([...state.deletedRestaurantIds, String(id)])
    ];

    localStorage.removeItem(`garfoo-owner-${id}`);

    const wasActive = String(state.activeRestaurantId) === String(id);

    if (wasActive) {
      const nextRestaurant = state.restaurants[0];
      state.activeRestaurantId = nextRestaurant.id;
      persistRestaurantIndex();
      loadRestaurantById(nextRestaurant.id);
    } else {
      persistRestaurantIndex();
      renderSidebarRestaurants();
      renderSidebarStore();
    }
  }

  function loadRestaurantById(id) {
    const summary = state.restaurants.find(
      item => String(item.id) === String(id)
    );

    if (!summary) return;

    const stored = JSON.parse(
      localStorage.getItem(`garfoo-owner-${id}`) || "{}"
    );

    const perfilSalvo = (() => {
      try { return JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null")?.perfilProprietario || {}; }
      catch { return {}; }
    })();
    const base = state.data?.restaurantes?.find(
      item => String(item.codRestaurante) === String(id)
    ) || (String(perfilSalvo.codRestaurante) === String(id) ? perfilSalvo : {});

    state.restaurant = {
      nomeRes: "",
      telefoneRes: "",
      descricao: "",
      horarioRes: "",
      statusRes: "Ativo",
      avaliacaoRes: 0,
      linkLogoRes: "",
      codProprie: state.ownerId,
      ...base,
      ...(stored.restaurant || {}),
      codRestaurante: id
    };

    state.menu = (stored.menu || base.cardapio || []).map(normalizeItem);

    state.addresses =
      stored.addresses || [state.restaurant.enderecoRes].filter(Boolean);

    state.orders = pedidosDoRestaurante(id, state.restaurant.nomeRes);

    state.activeRestaurantId = id;

    persistRestaurantIndex();
    renderAll();
    renderSidebarRestaurants();
    renderSidebarStore();
    closeStoreDropdown();
  }

  function startNewRestaurant(opcoes = {}) {
    const usarDadosDeCadastro = opcoes === true || opcoes?.usarDadosDeCadastro === true;
    if (!localStorage.getItem(`garfoo-owner-${state.ownerId}-terms-accepted`) && !state.isAnnaLaura) {
      window.pendingOwnerCreate = true;
      window.pendingOwnerCreateUsarDadosDeCadastro = usarDadosDeCadastro;
      if (!ownerInitializing) document.querySelector("#notification-toggle")?.click();
      return;
    }

    let dadosDeCadastro = {};
    if (usarDadosDeCadastro) {
      try {
        const usuario = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null");
        const perfil = usuario?.perfilProprietario || {};
        const dadosUsuario = usuario?.dados || {};
        const temCadastroDeRestaurante = Boolean(
          perfil.nomeRes || perfil.cnpj || perfil.cnpjProprie || dadosUsuario.nomeRes || dadosUsuario.cnpj
        );
        if (temCadastroDeRestaurante) dadosDeCadastro = { ...dadosUsuario, ...perfil };
      } catch {}
    }

    const id = `novo-${state.ownerId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    state.restaurant = {
      codRestaurante: id,
      codProprie: state.ownerId,
      cnpjProprie: usarDadosDeCadastro ? (dadosDeCadastro.cnpjProprie || dadosDeCadastro.cnpj || "") : "",
      nomeRes: usarDadosDeCadastro ? (dadosDeCadastro.nomeRes || "") : "",
      telefoneRes: usarDadosDeCadastro ? (dadosDeCadastro.telefoneRes || "") : "",
      descricao: usarDadosDeCadastro ? (dadosDeCadastro.descricao || "") : "",
      horarioRes: usarDadosDeCadastro ? (dadosDeCadastro.horarioRes || "") : "",
      enderecoRes: usarDadosDeCadastro ? (dadosDeCadastro.enderecoRes || "") : "",
      statusRes: "Ativo",
      avaliacaoRes: 0,
      linkLogoRes: ""
    };

    state.menu = [];
    state.addresses = state.restaurant.enderecoRes ? [state.restaurant.enderecoRes] : [];
    state.orders = [];
    state.activeRestaurantId = id;

    state.restaurants.push({
      id,
      ownerId: state.ownerId,
      nomeRes: state.restaurant.nomeRes || "Novo restaurante",
      linkLogoRes: "./Fotos/logoFooter.png"
    });

    persistRestaurantIndex();
    renderAll();
    renderSidebarRestaurants();
    renderSidebarStore();
    closeStoreDropdown();
    if (!$("#restaurant-form")) {
      location.href = "proprietario.html";
      return;
    }

    switchView("restaurante");
    location.hash = "restaurante";
    $("#restaurant-form [name=nomeRes]")?.focus();
  }

  function closeStoreDropdown() {
    const toggle = $("#sidebar-store-toggle");
    const dropdown = $("#sidebar-store-dropdown");

    if (!toggle || !dropdown) return;

    dropdown.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  }

  function normalizeItem(item) {
    const category = item.produto?.categoria || item.categoria;

    return {
      id: item.codItemCardapio ?? item.id ?? crypto.randomUUID(),
      nome: item.produto?.nomeProd ?? item.nome ?? "Novo prato",
      descricao: item.produto?.descricaoProd ?? item.descricao ?? "",
      imagem: item.produto?.linkFotoProd ?? item.imagem ?? "",
      preco: Number(item.precoItemCardapio ?? item.preco ?? 0),
      categoria: typeof category === "object"
        ? category.nomeCategoria
        : (category || "Outros"),
      disponivel: item.disponivel !== false
    };
  }

    async function init() {
    try {
      const data = await fetch("cardapios_restaurantes.json", { cache: "no-store" })
        .then(response => {
          if (!response.ok) throw new Error("Falha ao carregar o JSON");
          return response.json();
        });

      state.data = data;

      const savedUser = JSON.parse(
        localStorage.getItem("garfooUsuarioLogado") || "null"
      );

      const loginEmail = String(savedUser?.dados?.emailUsuario || savedUser?.emailUsuario || "").trim().toLocaleLowerCase("pt-BR");
      const loginCpf = String(savedUser?.dados?.cpf || savedUser?.dados?.cpfUsuario || savedUser?.cpf || "").replace(/\D/g, "");
      const annaLaura = loginEmail === "annalaura.csilva@gmail.com" || loginCpf === "84873331170";
      state.isAnnaLaura = annaLaura;

      const restaurantId =
        new URLSearchParams(location.search).get("restaurante");

      const ownerId = annaLaura ? 137 : Number(
        savedUser?.perfilProprietario?.codProprie || savedUser?.dados?.codProprie || savedUser?.codProprie || savedUser?.id || 0
      );

      state.ownerId = ownerId;
      if (annaLaura) { localStorage.setItem(`garfoo-owner-${ownerId}-terms-accepted`, "1"); localStorage.setItem(`garfoo-owner-${ownerId}-terms-read`, "1"); localStorage.setItem(`garfoo-owner-${ownerId}-welcome-read`, "1"); }
      const inboxVersionKey = `garfoo-owner-${ownerId}-inbox-v2`;
      if (!annaLaura && !localStorage.getItem(inboxVersionKey)) {
        if (!localStorage.getItem(`garfoo-owner-${ownerId}-terms-accepted`)) {
          localStorage.removeItem(`garfoo-owner-${ownerId}-terms-read`);
          localStorage.removeItem(`garfoo-owner-${ownerId}-welcome-read`);
        }
        localStorage.setItem(inboxVersionKey, "1");
      }

      const base = annaLaura
        ? data.restaurantes.find(item => Number(item.codRestaurante) === 1)
        : data.restaurantes.find(item => String(item.codRestaurante) === String(restaurantId) && Number(item.codProprie) === ownerId);
      state.restaurantCreationDate = base?.dataCadastroRes || base?.dataCadastro || "2026-11-14";

      if (annaLaura && base) {
        savedUser.codProprie=137;
        const cnpjLeVerre = savedUser.perfilProprietario?.cnpjProprie || data.proprietarios?.find(item => Number(item.codProprie) === 137)?.cnpjProprie || "";
        savedUser.perfilProprietario={...(savedUser.perfilProprietario||{}),...base,codProprie:137,codRestaurante:1,cnpjProprie:cnpjLeVerre,cnpj:cnpjLeVerre};
        savedUser.dados={...(savedUser.dados||{}),codProprie:137,codRestaurante:1};
        localStorage.setItem("garfooUsuarioLogado",JSON.stringify(savedUser));
        window.GarfooContas?.salvarConta(savedUser);
        const seedVersion="pdf-inserts-leverre-v1";
        if(localStorage.getItem("garfoo-seed-leverre")!==seedVersion){
          const restauranteLeVerre={...base,cnpjProprie:cnpjLeVerre};
          const seeded={restaurant:restauranteLeVerre,menu:(base.cardapio||[]).map(normalizeItem),addresses:[base.enderecoRes].filter(Boolean)};
          localStorage.setItem("garfoo-owner-1",JSON.stringify(seeded));
          localStorage.setItem("garfoo-public-1",JSON.stringify({id:1,restaurant:restauranteLeVerre,menu:seeded.menu}));
          localStorage.setItem("garfoo-seed-leverre",seedVersion);
        } else {
          try {
            const salvo=JSON.parse(localStorage.getItem("garfoo-owner-1")||"{}");
            if(salvo.restaurant&&!salvo.restaurant.cnpjProprie&&cnpjLeVerre){salvo.restaurant.cnpjProprie=cnpjLeVerre;localStorage.setItem("garfoo-owner-1",JSON.stringify(salvo));}
          } catch {}
        }
      }

      const owner = data.usuarios?.find(
        user => user.codUsuario === ownerId
      );

      state.ownerName = getOwnerName(savedUser, owner);
      renderOwnerName();

      $("#topbar-avatar").src = savedUser?.perfilProprietario?.linkLogoRes || base?.linkLogoRes || savedUser?.dados?.fotoUsuario || owner?.fotoUsuario || owner?.linkFotoUsuario || "./Fotos/logoFooter.png";

      const savedIndex = JSON.parse(
        localStorage.getItem(RESTAURANTS_KEY) || "null"
      );

      const deletedForOwner=savedIndex?.deletedByOwner?.[String(ownerId)];
      state.deletedRestaurantIds=Array.isArray(deletedForOwner)?deletedForOwner.map(String):[];

      state.restaurants = Array.isArray(savedIndex?.restaurants)
        ? savedIndex.restaurants.filter(
            item => Number(item.ownerId) === ownerId && (annaLaura ? String(item.id) === "1" : String(item.id) !== "1")
          )
        : [];

      if (
        base &&
        !state.deletedRestaurantIds.includes(String(base.codRestaurante)) &&
        !state.restaurants.some(
          item => String(item.id) === String(base.codRestaurante)
        )
      ) {
        state.restaurants.unshift({
          id: base.codRestaurante,
          ownerId,
          nomeRes: base.nomeRes || "Meu restaurante",
          linkLogoRes: base.linkLogoRes || "./Fotos/logoFooter.png"
        });
      }

      const perfilRestauranteSalvo = !annaLaura ? savedUser?.perfilProprietario : null;
      const idPerfilRestaurante = perfilRestauranteSalvo?.codRestaurante;
      if (
        idPerfilRestaurante && String(idPerfilRestaurante) !== "1" &&
        !state.deletedRestaurantIds.includes(String(idPerfilRestaurante)) &&
        !state.restaurants.some(item => String(item.id) === String(idPerfilRestaurante))
      ) {
        state.restaurants.unshift({
          id: idPerfilRestaurante,
          ownerId,
          nomeRes: perfilRestauranteSalvo.nomeRes || "Novo restaurante",
          linkLogoRes: perfilRestauranteSalvo.linkLogoRes || ""
        });
      }

      const requestedId =
        !annaLaura && restaurantId &&
        state.restaurants.some(
          item => String(item.id) === String(restaurantId)
        )
          ? restaurantId
          : null;

      const preferredId = annaLaura
        ? base?.codRestaurante
        : requestedId || (state.restaurants.some(item => String(item.ownerId) === String(ownerId) && String(item.id) === String(savedIndex?.activeId)) ? savedIndex.activeId : null) || (state.restaurants.some(item => String(item.id) === String(idPerfilRestaurante)) ? idPerfilRestaurante : null) || base?.codRestaurante;

      const selectedId = state.restaurants.some(
        item => String(item.id) === String(preferredId)
      )
        ? preferredId
        : state.restaurants[0]?.id;

      const selectedExists = state.restaurants.some(
        item => String(item.id) === String(selectedId)
      );

      if (selectedExists) {
        loadRestaurantById(selectedId);
      } else if (
        base &&
        !state.deletedRestaurantIds.includes(String(base.codRestaurante))
      ) {
        state.restaurant = { ...base };

        const stored = JSON.parse(
          localStorage.getItem(
            `garfoo-owner-${base.codRestaurante}`
          ) || "{}"
        );

        state.restaurant = {
          ...state.restaurant,
          ...(stored.restaurant || {})
        };

        state.menu = (stored.menu || base.cardapio || []).map(normalizeItem);
        state.addresses =
          stored.addresses || [base.enderecoRes].filter(Boolean);

        state.orders = pedidosDoRestaurante(base.codRestaurante, state.restaurant.nomeRes);

        state.activeRestaurantId = base.codRestaurante;

        persistRestaurantIndex();
        renderAll();
        renderSidebarRestaurants();
        renderSidebarStore();
      } else {
        startNewRestaurant({ usarDadosDeCadastro: true });
      }
    } catch (error) {
      console.error(error);

      console.error("Falha ao carregar o painel do proprietário:", error);
    }
  }

  function renderAll() {
    renderSettings();
    renderRestaurant();
    renderAddresses();
    renderMenu();
    renderOrders();
    renderReports();
    renderReviews();
  }

  function renderSettings() {
    const form=$("#settings-form"); if(!form||!state.restaurant)return;
    let settings={}; try { settings=JSON.parse(localStorage.getItem("garfoo-owner-settings-"+state.restaurant.codRestaurante)||"{}"); } catch {}
    for(const [name,value] of Object.entries(settings)){const field=form.elements.namedItem(name);if(!field)continue;if(field.type==="checkbox")field.checked=Boolean(value);else field.value=value;}
  }

  function renderRestaurant() {
    const restaurant = state.restaurant;
    const form = $("#restaurant-form");

    if (!form) return;

    $("#restaurant-name").textContent =
      restaurant.nomeRes || "Seu restaurante";

    renderSidebarStore();

    const fotoRestaurante = $("#restaurant-logo");
    fotoRestaurante.src = restaurant.linkLogoRes || "./Fotos/logoFooter.png";
    fotoRestaurante.hidden = !restaurant.linkLogoRes;
    const banner=$("#banner-preview-image"); if(banner) banner.src=restaurant.linkBannerRes||"";

    $("#restaurant-rating").textContent =
      `★ ${Number(restaurant.avaliacaoRes || 0)
        .toFixed(1)
        .replace(".", ",")} · Avaliação média`;

    if (form.cnpjProprie) form.cnpjProprie.value = restaurant.cnpjProprie || restaurant.cnpj || "";
    form.nomeRes.value = restaurant.nomeRes || "";
    form.telefoneRes.value = restaurant.telefoneRes || "";
    form.descricao.value = restaurant.descricao || "";
    form.horarioRes.value = restaurant.horarioRes || "";
    form.statusRes.value = restaurant.statusRes || "Ativo";


  }

  function renderAddresses() {
    if (!$("#address-list")) return;

    $("#address-list").innerHTML = state.addresses.length
      ? state.addresses.map((address, index) => `
          <div class="address-row">
            <span>⌖</span>
            <input value="${escapeHtml(address)}" data-address="${index}">
            <button type="button" class="remove-button" data-remove-address="${index}">
              Remover
            </button>
          </div>
        `).join("")
      : '<p class="hint">Nenhum endereço cadastrado.</p>';
  }

  function salesFor(itemId) {
    return (state.data?.itensPedido || [])
      .filter(
        item => String(item.codItemCardapio) === String(itemId)
      )
      .reduce(
        (total, item) => total + Number(item.quantItemPed || 0),
        0
      );
  }

  function renderMenu() {
    if (!$("#menu-list")) return;

    const search = $("#menu-search").value.trim().toLowerCase();

    const items = state.menu.filter(item =>
      `${item.nome} ${item.descricao} ${item.categoria}`
        .toLowerCase()
        .includes(search)
    );

    $("#menu-count").textContent = `${items.length} item(ns)`;

    $("#menu-list").innerHTML = items.map(item => `
      <article class="menu-item ${item.disponivel === false ? "indisponivel" : ""}">
        <div>
          <h3>${escapeHtml(item.nome)}</h3>
          <p>${escapeHtml(item.descricao)}</p>
          <div class="menu-meta">
            <small>${escapeHtml(item.categoria)}</small>
            <span class="sales-count">${salesFor(item.id)} venda(s)</span>
          </div>
        </div>

        <label class="availability-control"><input type="checkbox" data-availability="${escapeHtml(item.id)}" ${item.disponivel === false ? "" : "checked"}> Disponível</label>
        <input
          class="price-input"
          type="number"
          min="0"
          step="0.01"
          value="${item.preco}"
          data-price="${item.id}"
        >

        <div class="item-actions">
          <button type="button" data-edit-item="${item.id}">✎</button>
          <button type="button" data-remove-item="${item.id}">⌫</button>
        </div>
      </article>
    `).join("") ||
      '<div class="panel">Nenhum item encontrado.</div>';
  }

  function renderOrders() {
    $("#pedido-badge").textContent = state.orders.filter(
      order => statusPedidoExibido(order.statusPedido) !== "Entregue"
    ).length;

    if (!$("#orders-list")) return;

    $("#orders-list").innerHTML = state.orders.length
      ? `
        <table>
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Data</th>
              <th>Cliente</th>
              <th>Pratos do restaurante</th>
              <th>Status</th>
              <th>Valor</th>
            </tr>
          </thead>
          <tbody>
            ${state.orders.map(order => `
              <tr>
                <td>${escapeHtml(formatOrderNumber(order))}</td>
                <td>${escapeHtml(order.dataHoraPedido)}</td>
                <td>${escapeHtml(order.clienteNome || "Cliente")}</td>
                <td>${(order.itensPedido || []).map(item => `${escapeHtml(item.nome)} × ${item.quantidade}`).join(", ") || "Pedido registrado"}</td>
                <td><span class="tag">${escapeHtml(statusPedidoExibido(order.statusPedido))}</span></td>
                <td>${money(order.valorPedido)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `
      : '<p class="hint">Ainda não há pedidos.</p>';
  }
    function getRestaurantReviews() {
    const reviews =
      state.data?.avaliacoesRestaurante ||
      state.data?.avaliacoesRes ||
      [];

    const ordersById = new Map(
      (state.data?.pedidos || []).map(
        order => [String(order.codPedido), order]
      )
    );

    const usersById = new Map(
      (state.data?.usuarios || []).map(
        user => [String(user.codUsuario), user]
      )
    );

    return reviews.filter(review => {
      const linkedOrder = ordersById.get(String(review.codPedido));

      const reviewRestaurantId =
        review.codRestaurante ??
        review.restaurante?.codRestaurante;

      const orderRestaurantId = linkedOrder?.codRestaurante;
      const targetId = state.restaurant?.codRestaurante;

      if (reviewRestaurantId != null) {
        return String(reviewRestaurantId) === String(targetId);
      }

      if (orderRestaurantId != null) {
        return String(orderRestaurantId) === String(targetId);
      }

      return false;
    }).map(review => {
      const user = usersById.get(String(review.codUsuario));

      const rawDate =
        review.dataAvaliacaoRes ??
        review.dataAvaRes ??
        review.dataAvaliacao;

      const rawComment =
        review.comentarioRes ??
        review.comentarioAvaRes ??
        review.comentario ??
        "";

      const date = parseReviewDate(rawDate);

      return {
        ...review,
        displayName:
          review.nomeUsuario ||
          user?.nomeUsuario ||
          user?.nome ||
          "Cliente",
        displayDate: date
          ? date.toLocaleDateString("pt-BR")
          : "Data não informada",
        parsedDate: date,
        comment: String(rawComment || "").trim(),
        rating: Math.round(Number(review.notaRes) || 0),
        hiddenByModeration: isReviewHiddenByModeration(review)
      };
    }).filter(
      review => review.rating >= 1 && review.rating <= 5
    );
  }

  function parseReviewDate(value) {
    if (!value) return null;

    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }

    const text = String(value).trim();

    const dateOnly = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (dateOnly) {
      return new Date(
        Number(dateOnly[1]),
        Number(dateOnly[2]) - 1,
        Number(dateOnly[3])
      );
    }

    const parsed = new Date(text);

    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function isReviewHiddenByModeration(review) {
    const explicitFlags = [
      review.comentarioOculto,
      review.comentarioOcultado,
      review.foiOcultado,
      review.oculto,
      review.moderacaoAutomatica,
      review.comentarioModerado,
      review.ocultadoPorModeracao,
      review.foiModerado
    ];

    if (
      explicitFlags.some(
        value => value === true || value === 1 || value === "true"
      )
    ) {
      return true;
    }

    const status = String(
      review.statusModeracao ??
      review.statusModeracaoRes ??
      review.statusComentario ??
      review.statusComentarioRes ??
      review.statusAvaliacao ??
      ""
    ).toLowerCase();

    return /ocult|bloque|removid/.test(status);
  }

  function filterReviewsByPeriod(reviews, period) {
    if (period === "all") return reviews;

    const now = new Date();

    const today = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    return reviews.filter(review => {
      if (!review.parsedDate) return false;

      const date = new Date(
        review.parsedDate.getFullYear(),
        review.parsedDate.getMonth(),
        review.parsedDate.getDate()
      );

      if (period === "today") {
        return date.getTime() === today.getTime();
      }

      if (period === "7days") {
        const start = new Date(today);
        start.setDate(start.getDate() - 6);

        return date >= start && date <= today;
      }

      if (period === "month") {
        return (
          date.getFullYear() === today.getFullYear() &&
          date.getMonth() === today.getMonth()
        );
      }

      return true;
    });
  }

  function renderReviewStars(rating) {
    const rounded = Math.max(
      0,
      Math.min(5, Math.round(Number(rating) || 0))
    );

    return "★".repeat(rounded) + "☆".repeat(5 - rounded);
  }

  function renderReviews() {
    if (!$("#reviews-list")) return;

    const allReviews = getRestaurantReviews();

    const averageFromRestaurant =
      state.restaurant?.mediaAvaliacaoRes;

    const fallbackAverage =
      state.restaurant?.avaliacaoRes;

    const computedAverage = allReviews.length
      ? allReviews.reduce(
          (sum, review) => sum + review.rating,
          0
        ) / allReviews.length
      : 0;

    const average =
      averageFromRestaurant !== undefined &&
      averageFromRestaurant !== null &&
      averageFromRestaurant !== ""
        ? Number(averageFromRestaurant)
        : (
            fallbackAverage !== undefined &&
            fallbackAverage !== null &&
            fallbackAverage !== ""
              ? Number(fallbackAverage)
              : computedAverage
          );

    const safeAverage = Number.isFinite(average)
      ? Math.max(0, Math.min(5, average))
      : 0;

    $("#reviews-average").textContent =
      safeAverage.toFixed(1).replace(".", ",");

    $("#reviews-average-stars").textContent =
      renderReviewStars(safeAverage);

    $("#reviews-average-stars").setAttribute(
      "aria-label",
      `${safeAverage.toFixed(1).replace(".", ",")} de 5 estrelas`
    );

    $("#reviews-average-caption").textContent =
      `${allReviews.length} avaliação(ões) consideradas`;

    $("#reviews-total").textContent =
      allReviews.length.toLocaleString("pt-BR");

    const distribution = [5, 4, 3, 2, 1].map(star => ({
      star,
      count: allReviews.filter(
        review => review.rating === star
      ).length
    }));

    $("#reviews-distribution").innerHTML =
      distribution.map(item => {
        const percent = allReviews.length
          ? (item.count / allReviews.length) * 100
          : 0;

        return `
          <div class="review-distribution-row">
            <span class="review-distribution-label">${item.star} ★</span>

            <div
              class="review-progress-track"
              role="progressbar"
              aria-label="${item.star} estrelas"
              aria-valuemin="0"
              aria-valuemax="${allReviews.length}"
              aria-valuenow="${item.count}"
            >
              <span style="width:${percent.toFixed(2)}%"></span>
            </div>

            <span class="review-distribution-count">${item.count}</span>
          </div>
        `;
      }).join("");

    const period = $("#reviews-period").value;
    const type = $("#reviews-type").value;

    let filtered = filterReviewsByPeriod(allReviews, period);

    if (type === "comments") {
      filtered = filtered.filter(
        review => review.comment.length > 0
      );
    }

    const recentAverage = filtered.length
      ? filtered.reduce(
          (sum, review) => sum + review.rating,
          0
        ) / filtered.length
      : null;

    $("#reviews-recent-average").textContent =
      recentAverage === null
        ? "—"
        : recentAverage.toFixed(1).replace(".", ",");

    $("#reviews-recent-caption").textContent =
      recentAverage === null
        ? "Nenhuma avaliação neste filtro"
        : `Média de ${filtered.length} avaliação(ões) filtrada(s)`;

    $("#reviews-results-count").textContent =
      `${filtered.length} ${
        filtered.length === 1
          ? "avaliação encontrada"
          : "avaliações encontradas"
      }`;

    $("#reviews-list").innerHTML = filtered.length
      ? filtered
          .sort(
            (a, b) =>
              (b.parsedDate?.getTime() || 0) -
              (a.parsedDate?.getTime() || 0)
          )
          .map(review => `
            <article class="review-item">
              <div class="review-item-top">
                <div class="review-customer">
                  <span class="review-avatar" aria-hidden="true">
                    ${escapeHtml(
                      String(review.displayName)
                        .trim()
                        .charAt(0)
                        .toUpperCase() || "C"
                    )}
                  </span>

                  <div>
                    <strong>${escapeHtml(review.displayName)}</strong>
                    <span>${escapeHtml(review.displayDate)}</span>
                  </div>
                </div>

                <span
                  class="review-item-stars"
                  aria-label="${review.rating} de 5 estrelas"
                >
                  ${renderReviewStars(review.rating)}
                </span>
              </div>

              <p class="review-comment">
                ${
                  review.comment
                    ? escapeHtml(review.comment)
                    : '<span class="review-no-comment">Avaliação sem comentário escrito</span>'
                }
              </p>

              ${
                review.hiddenByModeration
                  ? '<span class="review-moderation-badge">Comentário ocultado automaticamente por moderação</span>'
                  : ""
              }
            </article>
          `)
          .join("")
      : '<div class="reviews-empty">Nenhuma avaliação corresponde aos filtros selecionados.</div>';
  }

  function renderReports() {
    if (!$("#report-cards")) return;

    const delivered = state.orders.filter(
      order => order.statusPedido === "Entregue"
    );

    const total = delivered.reduce(
      (sum, order) => sum + Number(order.valorPedido || 0),
      0
    );

    const bestSeller = state.menu
      .map(item => ({
        name: item.nome,
        sales: salesFor(item.id)
      }))
      .sort((a, b) => b.sales - a.sales)[0]?.name || "Sem dados";

    const cards = [
      ["Pedidos entregues", delivered.length],
      ["Faturamento", money(total)],
      ["Ticket médio", money(total / (delivered.length || 1))],
      ["Item mais famoso", bestSeller]
    ];

    $("#report-cards").innerHTML = cards.map(([label, value]) => `
      <article class="report-card">
        <span>${label}</span>
        <strong>${escapeHtml(value)}</strong>
      </article>
    `).join("");

    $("#report-summary").textContent =
      `${state.restaurant.nomeRes} recebeu ${state.orders.length} pedido(s) no período carregado.`;
  }

  function switchView(view) {
    const valid = [
      "restaurante",
      "cardapio",
      "pedidos",
      "relatorios",
      "avaliacoes",
      "configuracoes",
      "ajuda"
    ];

    const target = document.body.dataset.view ||
      (valid.includes(view) ? view : "restaurante");

    document.querySelectorAll(".view").forEach(section => {
      section.classList.toggle(
        "active",
        section.id === target
      );
    });

    document.querySelectorAll(".nav-link").forEach(link => {
      link.classList.toggle(
        "active",
        link.dataset.view === target
      );
    });

    $("#save-all").hidden = [
      "pedidos",
      "relatorios",
      "avaliacoes",
      "configuracoes",
      "ajuda"
    ].includes(target);
  }

  function openDialog(item) {
    const form = $("#item-form");

    state.editingId = item?.id || null;

    $("#dialog-title").textContent =
      item ? "Editar prato" : "Novo prato";

    form.nome.value = item?.nome || "";
    form.descricao.value = item?.descricao || "";
    form.preco.value = item?.preco || "";
    form.categoria.value = item?.categoria || "";
    form.imagem.value = item?.imagem || "";

    $("#item-dialog").showModal();
  }

  const helpItems = [
    [
      "Um cliente pediu um prato que houve um imprevisto na cozinha. O que faço?",
      "Abra os detalhes do pedido no painel e clique em Cancelar Pedido. Faça isso o quanto antes para avisar o cliente imediatamente."
    ],
    [
      "Meu restaurante aparece como fechado para os clientes, como abro?",
      "Verifique se o status do restaurante está como Aberto e se o horário atual está dentro do período cadastrado."
    ],
    [
      "Onde vejo quanto meu restaurante faturou?",
      "Na tela de Relatórios você acompanha receitas diária, mensal e anual, além do total de pedidos."
    ],
    [
      "Como altero o horário de funcionamento do restaurante?",
      "Acesse Configurações e ajuste o horário de funcionamento. Fora desse período, a loja fecha automaticamente."
    ],
    [
      "Preciso fechar o restaurante mais cedo. O que faço?",
      "Na página Meu restaurante, altere o status para Pausado. A loja deixa de receber pedidos imediatamente."
    ],
    [
      "Como cadastro prato ou bebida?",
      "Acesse Cardápio, clique em Novo prato e informe nome, descrição, preço, categoria e imagem."
    ],
    [
      "Acabou um ingrediente",
      "Pause o item no cardápio para ocultá-lo temporariamente, sem apagar preço, foto ou descrição."
    ],
    [
      "Como altero preço ou descrição?",
      "No Cardápio, clique no ícone de editar do item desejado, atualize os dados e salve."
    ],
    [
      "Preciso aceitar pedidos manualmente?",
      "Não. Os pedidos entram automaticamente na fila do painel para a cozinha iniciar o preparo."
    ],
    [
      "Onde vejo observações do cliente?",
      "As observações registradas pelo cliente aparecem nos detalhes do pedido."
    ],
    [
      "Recebi um comentário ofensivo ou desrespeitoso nas avaliações. O que acontece?",
      "O Garfoo não permite comentários ofensivos. Avaliações com conteúdo impróprio são removidas da plataforma."
    ]
  ];

  function renderHelp(search = "") {
    if (!$("#help-list")) return;

    const items = helpItems.filter(([title, text]) =>
      `${title} ${text}`.toLowerCase().includes(search.toLowerCase())
    );

    $("#help-list").innerHTML = items.map(([title, text]) => `
      <details class="panel help-item">
        <summary>${title}</summary>
        <p>${text}</p>
      </details>
    `).join("") ||
      '<p class="hint">Nenhuma dúvida encontrada.</p>';
  }
    const ownerKey = () => `garfoo-owner-${state.ownerId}`;
    function formatNoticeDate(value) {
      const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
      return match ? `${match[3]}/${match[2]}/${match[1]}` : "14/11/2026";
    }
    function readNoticeLabel(tipo) {
      if (state.isAnnaLaura) return `Lida em ${formatNoticeDate(state.restaurantCreationDate)}`;
      return localStorage.getItem(`${ownerKey()}-${tipo}-read`) === "1" ? "Lida" : "Não lida";
    }
    function showNotice() {
      let dialog = document.getElementById("owner-notification-dialog");
      if (!dialog) {
        dialog = document.createElement("dialog");
        dialog.id = "owner-notification-dialog";
        dialog.className = "notification-dialog inbox-dialog";
        dialog.innerHTML = `<button type="button" class="notification-close" data-close-notice aria-label="Fechar">×</button><h2>Caixa de entrada</h2><div class="inbox-layout"><nav class="inbox-list" aria-label="Mensagens"><button type="button" class="inbox-message is-active" data-open-terms><strong>GARFOO</strong><span>Termo de compromisso</span><small data-notice-date>Não lida</small></button><button type="button" class="inbox-message" data-open-welcome><strong>GARFOO</strong><span>Boas-vindas à plataforma</span><small data-welcome-date>Não lida</small></button></nav><section class="inbox-content" aria-live="polite" hidden><h3 data-message-subject>Termo de compromisso</h3><p data-message-intro>Leia o termo completo. Para cadastrar seu primeiro restaurante, marque a confirmação e clique em Confirmar.</p><pre class="terms-content" data-terms-content>Carregando o termo…</pre><p data-welcome-message hidden>Use este painel para cadastrar e gerenciar as informações do seu restaurante no Garfoo.</p><label class="terms-accept"><input type="checkbox" data-terms-checkbox><span>Li e aceito o termo</span></label><p class="terms-error" data-terms-error role="alert" hidden>Marque a confirmação para continuar.</p><div class="dialog-actions"><button type="button" class="primary-button" data-confirm-terms disabled>Confirmar</button></div></section></div>`;
        document.body.append(dialog);
        dialog.querySelector("[data-close-notice]").onclick = () => dialog.close();
        dialog.querySelector("[data-open-terms]").onclick = () => {
          dialog.querySelector(".inbox-content").hidden = false;
          dialog.querySelector("[data-message-subject]").textContent = "Termo de compromisso";
          dialog.querySelector("[data-message-intro]").hidden = false;
          dialog.querySelector("[data-terms-content]").hidden = false;
          dialog.querySelector("[data-welcome-message]").hidden = true;
          dialog.querySelector(".terms-accept").hidden = false;
          dialog.querySelector("[data-confirm-terms]").parentElement.hidden = false;
          dialog.querySelector("[data-terms-error]").hidden = true;
          dialog.querySelector("[data-open-terms]").classList.add("is-active");
          dialog.querySelector("[data-open-welcome]").classList.remove("is-active");
          localStorage.setItem(`${ownerKey()}-terms-read`, "1");
          dialog.querySelector("[data-notice-date]").textContent = state.isAnnaLaura ? readNoticeLabel("terms") : "Lida agora";
          updateNoticeBadge();
        };
        dialog.querySelector("[data-open-welcome]").onclick = () => {
          dialog.querySelector(".inbox-content").hidden = false;
          dialog.querySelector("[data-message-subject]").textContent = "Boas-vindas à plataforma";
          dialog.querySelector("[data-message-intro]").hidden = true;
          dialog.querySelector("[data-terms-content]").hidden = true;
          dialog.querySelector("[data-welcome-message]").hidden = false;
          dialog.querySelector(".terms-accept").hidden = true;
          dialog.querySelector("[data-terms-error]").hidden = true;
          dialog.querySelector("[data-confirm-terms]").parentElement.hidden = true;
          dialog.querySelector("[data-open-welcome]").classList.add("is-active");
          dialog.querySelector("[data-open-terms]").classList.remove("is-active");
          localStorage.setItem(`${ownerKey()}-welcome-read`, "1");
          dialog.querySelector("[data-welcome-date]").textContent = state.isAnnaLaura ? readNoticeLabel("welcome") : "Lida agora";
          updateNoticeBadge();
        };
        const check = dialog.querySelector("[data-terms-checkbox]");
        const confirm = dialog.querySelector("[data-confirm-terms]");
        check.addEventListener("change", () => { confirm.disabled = !check.checked; dialog.querySelector("[data-terms-error]").hidden = true; });
        confirm.onclick = () => {
          if (!check.checked) { dialog.querySelector("[data-terms-error]").hidden = false; return; }
          localStorage.setItem(`${ownerKey()}-terms-accepted`, "1");
          localStorage.setItem(`${ownerKey()}-terms-read`, "1");
          dialog.close();
          updateNoticeBadge();
          if (window.pendingOwnerCreate) {
            const usarDadosDeCadastro = window.pendingOwnerCreateUsarDadosDeCadastro === true;
            window.pendingOwnerCreate = false;
            window.pendingOwnerCreateUsarDadosDeCadastro = false;
            startNewRestaurant({ usarDadosDeCadastro });
          }
        };
      }
      dialog.querySelector("[data-notice-date]").textContent = readNoticeLabel("terms");
      dialog.querySelector("[data-welcome-date]").textContent = readNoticeLabel("welcome");
      updateNoticeBadge();
      fetch("termos-uso-privacidade.txt", { cache: "no-store" })
        .then(resposta => resposta.ok ? resposta.text() : Promise.reject())
        .then(texto => { dialog.querySelector("[data-terms-content]").textContent = texto; })
        .catch(() => { dialog.querySelector("[data-terms-content]").textContent = "Não foi possível carregar o termo. Atualize a página e tente novamente."; });
      if (!dialog.open) {
        dialog.querySelector(".inbox-content").hidden = true;
        dialog.showModal();
        dialog.querySelector("[data-open-terms]").click();
      }
    }
    function updateNoticeBadge() {
      const badge = $("#notification-badge");
      if (!badge) return;
      const unread = Number(localStorage.getItem(`${ownerKey()}-terms-read`) !== "1") + Number(localStorage.getItem(`${ownerKey()}-welcome-read`) !== "1");
      badge.textContent = String(unread);
      badge.hidden = unread === 0;
      const termDate = document.querySelector("[data-notice-date]");
      const welcomeDate = document.querySelector("[data-welcome-date]");
      if (termDate) termDate.textContent = readNoticeLabel("terms");
      if (welcomeDate) welcomeDate.textContent = readNoticeLabel("welcome");
    }

    document.addEventListener("DOMContentLoaded", () => {
    $("#notification-toggle")?.addEventListener("click", event => { event.preventDefault(); showNotice(); });
    document.querySelectorAll(".nav-link").forEach(link => {
      link.addEventListener("click", () => {
        setTimeout(() => switchView(location.hash.slice(1)));
      });
    });

    window.addEventListener("hashchange", () => {
      switchView(location.hash.slice(1));
    });

    window.addEventListener("storage", event => {
      if (event.key !== "garfooPedidosCliente" || !state.restaurant) return;
      state.orders = pedidosDoRestaurante(state.activeRestaurantId, state.restaurant.nomeRes);
      renderOrders();
      renderReports();
    });
    window.addEventListener("garfooPedidosClienteAtualizado", () => {
      if (!state.restaurant) return;
      state.orders = pedidosDoRestaurante(state.activeRestaurantId, state.restaurant.nomeRes);
      renderOrders();
      renderReports();
    });

    $("#reviews-period")?.addEventListener("change", renderReviews);
    $("#reviews-type")?.addEventListener("change", renderReviews);

    $("#restaurant-form")?.addEventListener("input", event => {
      if (!event.target.name || !state.restaurant) return;

      state.restaurant[event.target.name] = event.target.value;

      if (event.target.name === "nomeRes") {
        renderSidebarStore();
      }
    });

    async function prepararImagem(file) {
      if (file.size <= 450 * 1024) return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
      const image=await createImageBitmap(file);
      for (const limite of [1600,1200,900]) {
        const scale=Math.min(1,limite/Math.max(image.width,image.height));
        const canvas=document.createElement("canvas");canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
        const ctx=canvas.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.78));
        if(blob&&blob.size<=450*1024)return await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
      }
      image.close?.(); throw new Error("Imagem ainda muito grande após compressão.");
    }
    async function salvarImagem(file, campo) {
      if (!file) return;
      const extensaoAceita = /\.(png|jpe?g)$/i.test(file.name || "");
      if (!/^image\/(png|jpeg)$/.test(file.type) && !extensaoAceita) { alert("Escolha um arquivo PNG ou JPG."); return; }
      if (!state.restaurant) { alert("Aguarde o carregamento dos dados do restaurante e tente novamente."); return; }
      try {
        const url=await prepararImagem(file);
        const imagemTeste=new Image();
        imagemTeste.src=url;
        if (imagemTeste.decode) await imagemTeste.decode();
        state.restaurant[campo]=url;
        if(campo==="linkLogoRes"){const img=$("#restaurant-logo");img.src=url;img.hidden=false;renderSidebarStore();}
        if(campo==="linkBannerRes"){const img=$("#banner-preview-image");if(img)img.src=url;}
        save();
      } catch(error) { console.error("Falha ao carregar imagem:",error); alert("Não foi possível carregar essa imagem. Tente um arquivo JPG/PNG menor."); }
    }
    $("#restaurant-logo-file")?.addEventListener("change", async event => {const input=event.currentTarget,file=input.files?.[0];try{await ownerReady;await salvarImagem(file,"linkLogoRes");}catch(error){console.error("Falha ao inicializar o restaurante antes do upload:",error);alert("Não foi possível carregar os dados do restaurante. Atualize a página e tente novamente.");}finally{input.value="";}});
    $("#restaurant-banner-file")?.addEventListener("change", async event => {const input=event.currentTarget,file=input.files?.[0];try{await ownerReady;await salvarImagem(file,"linkBannerRes");}catch(error){console.error("Falha ao inicializar o restaurante antes do upload:",error);alert("Não foi possível carregar os dados do restaurante. Atualize a página e tente novamente.");}finally{input.value="";}});
    $("#open-banner")?.addEventListener("click", () => {
      if(!state.restaurant?.linkBannerRes){alert("Escolha um banner antes de abri-lo.");return;}
      $("#banner-preview-image").src=state.restaurant.linkBannerRes;
      $("#banner-preview-dialog").showModal();
    });
    $("#close-banner-preview")?.addEventListener("click", () => $("#banner-preview-dialog").close());

    $("#save-all").addEventListener("click", () => {
      const saved = save();

      if (!saved) return;

      renderRestaurant();

      $("#save-all").textContent = "Alterações salvas!";

      setTimeout(() => {
        $("#save-all").textContent = "Salvar alterações";
      }, 1800);
    });

    $("#add-address")?.addEventListener("click", () => {
      state.addresses.push("");
      renderAddresses();
    });

    $("#address-list")?.addEventListener("input", event => {
      if (event.target.dataset.address !== undefined) {
        state.addresses[Number(event.target.dataset.address)] =
          event.target.value;
      }
    });

    $("#address-list")?.addEventListener("click", event => {
      const index = event.target.dataset.removeAddress;

      if (index !== undefined) {
        state.addresses.splice(Number(index), 1);
        renderAddresses();
        save();
      }
    });

    $("#menu-search")?.addEventListener("input", renderMenu);

    $("#menu-list")?.addEventListener("input", event => {
      const item = state.menu.find(
        entry => String(entry.id) === event.target.dataset.price
      );

      if (item) {
        item.preco = Number(event.target.value);
        save();
      }
    });

    $("#menu-list")?.addEventListener("change", event => {
      const id = event.target.dataset.availability;
      if (!id) return;
      const item = state.menu.find(entry => String(entry.id) === String(id));
      if (item) { item.disponivel = event.target.checked; save(); renderMenu(); }
    });

    $("#menu-list")?.addEventListener("click", event => {
      const id =
        event.target.dataset.editItem ||
        event.target.dataset.removeItem;

      if (!id) return;

      if (event.target.dataset.removeItem) {
        state.menu = state.menu.filter(
          item => String(item.id) !== id
        );

        save();
        renderMenu();
        return;
      }

      openDialog(
        state.menu.find(item => String(item.id) === id)
      );
    });

    $("#new-item")?.addEventListener("click", () => openDialog());

    $(".close-dialog")?.addEventListener("click", () => {
      $("#item-dialog").close();
    });

    $("#item-form")?.addEventListener("submit", event => {
      event.preventDefault();

      const data = new FormData(event.currentTarget);

      const item = {
        id: state.editingId || crypto.randomUUID(),
        nome: data.get("nome"),
        descricao: data.get("descricao"),
        preco: Number(data.get("preco")),
        categoria: data.get("categoria") || "Outros",
        imagem: data.get("imagem"),
        disponivel: state.menu.find(entry => String(entry.id) === String(state.editingId))?.disponivel !== false
      };

      const index = state.menu.findIndex(
        entry => String(entry.id) === String(item.id)
      );

      if (index >= 0) {
        state.menu[index] = item;
      } else {
        state.menu.unshift(item);
      }

      save();
      $("#item-dialog").close();
      renderMenu();
    });

    // SELETOR DE RESTAURANTES NO RODAPÉ DO MENU LATERAL
    const storeToggle = $("#sidebar-store-toggle");
    const storeDropdown = $("#sidebar-store-dropdown");

    storeToggle.addEventListener("click", event => {
      event.stopPropagation();

      const open = storeDropdown.hidden;

      storeDropdown.hidden = !open;
      storeToggle.setAttribute("aria-expanded", String(open));
    });

    $("#sidebar-restaurant-list").addEventListener("click", event => {
      const deleteButton = event.target.closest(
        "[data-delete-restaurant]"
      );

      if (deleteButton) {
        event.stopPropagation();

        deleteRestaurantById(
          deleteButton.dataset.deleteRestaurant
        );

        return;
      }

      const option = event.target.closest("[data-restaurant-id]");

      if (!option) return;

      loadRestaurantById(option.dataset.restaurantId);
    });

    document.addEventListener("click", event => {
      if (!event.target.closest(".sidebar-store-switcher")) {
        closeStoreDropdown();
      }
    });

    // MENU DE ALTERNÂNCIA DE MODO
    const accountToggle = $("#account-toggle");
    const accountDropdown = $("#account-dropdown");

    function closeAccountDropdown() {
      accountDropdown.hidden = true;
      accountToggle.setAttribute("aria-expanded", "false");
    }

    // Abre ou fecha ao clicar no botão
    accountToggle.addEventListener("click", event => {
      event.stopPropagation();

      const isOpen = !accountDropdown.hidden;

      accountDropdown.hidden = isOpen;
      accountToggle.setAttribute("aria-expanded", String(!isOpen));
    });

    // Fecha ao clicar fora do menu
    document.addEventListener("click", event => {
      if (!event.target.closest(".mode-menu")) {
        closeAccountDropdown();
      }
    });

    // Altera o modo da conta antes de navegar, mantendo o proprietário ao voltar ao próprio painel.
    accountDropdown.querySelectorAll("a").forEach(link => {
      link.addEventListener("click", () => {
        const destino = link.getAttribute("href") === "cliente.html" ? "cliente" : "proprietario";
        try {
          const usuario = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null");
          if (usuario) {
            usuario.perfis = [...new Set([...(usuario.perfis || []), destino])];
            usuario.modoAtivo = destino;
            localStorage.setItem("garfooUsuarioLogado", JSON.stringify(usuario));
            window.GarfooContas?.salvarConta(usuario);
          }
        } catch (erro) {
          console.error("Não foi possível atualizar o modo da conta:", erro);
        }
        closeAccountDropdown();
      });
    });

    $("#settings-form")?.addEventListener("submit", event => {
      event.preventDefault();

      const settings=Object.fromEntries(new FormData(event.currentTarget));
      event.currentTarget.querySelectorAll("input[type=checkbox]").forEach(field=>settings[field.name]=field.checked);
      localStorage.setItem(`garfoo-owner-settings-${state.restaurant.codRestaurante}`,JSON.stringify(settings));
      state.restaurant.configuracoesProprietario=settings;
      state.restaurant.deliveryAtivo=settings.deliveryAtivo !== false;
      state.restaurant.tempoPreparo=settings.tempoPreparo || "";
      state.restaurant.tempoEntrega=settings.tempoEntrega || "";
      save();

      const button = event.currentTarget.querySelector("button");

      button.textContent = "Configurações salvas!";

      setTimeout(() => {
        button.textContent = "Salvar configurações";
      }, 1800);
    });

    $("#report-error")?.addEventListener("click", () => {
      $("#support-dialog").showModal();
    });

    $(".close-support")?.addEventListener("click", () => {
      $("#support-dialog").close();
    });

    $("#support-form")?.addEventListener("submit", event => {
      event.preventDefault();

      const chamados = JSON.parse(
        localStorage.getItem("garfoo-chamados") || "[]"
      );

      chamados.push({
        ...Object.fromEntries(new FormData(event.currentTarget)),
        criadoEm: new Date().toISOString()
      });

      localStorage.setItem(
        "garfoo-chamados",
        JSON.stringify(chamados)
      );

      event.currentTarget.reset();

      setTimeout(() => {
        $("#support-dialog").close();
      }, 1800);
    });

    $("#help-search")?.addEventListener("input", event => {
      renderHelp(event.target.value);
    });

    renderHelp();

    ownerReady = init().then(() => {
      updateNoticeBadge();
      const avisoInicialKey = `garfoo-owner-${state.ownerId}-terms-alert-shown`;
      if (!state.isAnnaLaura && !localStorage.getItem(`${ownerKey()}-terms-accepted`) && !localStorage.getItem(avisoInicialKey)) {
        localStorage.setItem(avisoInicialKey, "1");
        alert("Abra as notificações e aceite o termo de compromisso para cadastrar seu restaurante.");
      }
      ownerInitializing = false;
      switchView(location.hash.slice(1));
    });
  });
})();
