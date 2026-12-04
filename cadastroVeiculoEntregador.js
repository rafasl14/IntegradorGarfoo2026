(() => {
    let sessao;
    try { sessao = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null"); }
    catch { sessao = null; }
    if (!sessao) {
        window.location.replace("index.html");
        return;
    }
    const tipoDaConta = window.GarfooContas?.tipoDaConta(sessao)
        || String(sessao.tipo || sessao.tipoUsuario || "").trim().toLocaleLowerCase("pt-BR");
    const perfisDaConta = new Set(window.GarfooContas?.perfisDaConta(sessao)
        || [tipoDaConta, ...(Array.isArray(sessao.perfis) ? sessao.perfis : [])]);
    const modoAtivo = String(sessao.modoAtivo || tipoDaConta).trim().toLocaleLowerCase("pt-BR");
    const perfilJaCadastrado = window.GarfooContas?.perfilDeEntregador(sessao)
        || sessao.perfilEntregador
        || (tipoDaConta === "entregador" ? sessao.dados : null);
    const tipoVeiculoNormalizado = String(perfilJaCadastrado?.tipoVeiculo || "").trim().toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const bicicleta = tipoVeiculoNormalizado.includes("bicicleta") || tipoVeiculoNormalizado.includes("bike");
    const perfilCompleto = perfil => Boolean(perfil?.tipoVeiculo && perfil.anoVeiculo && perfil.modeloVeiculo
        && (bicicleta || (perfil.placaVeiculo && perfil.numeroCnhEntregador)));
    const perfilJaPossuiDados = Boolean(perfilJaCadastrado?.tipoVeiculo || perfilJaCadastrado?.anoVeiculo || perfilJaCadastrado?.modeloVeiculo);
    if (tipoDaConta === "entregador" || perfilCompleto(perfilJaCadastrado)
        || (modoAtivo === "entregador" && perfilJaPossuiDados)) {
        if (perfilJaCadastrado) sessao.perfilEntregador ||= perfilJaCadastrado;
        sessao.modoAtivo = "entregador";
        localStorage.setItem("garfooUsuarioLogado", JSON.stringify(sessao));
        window.location.replace("entregadorComLogin.html");
        return;
    }
    const ehCliente = perfisDaConta.has("cliente") || perfisDaConta.has("customer");
    const podeCadastrarVeiculo = ehCliente && modoAtivo === "cliente";
    if (!podeCadastrarVeiculo) {
        const destino = modoAtivo === "proprietario" ? "proprietario.html"
            : modoAtivo === "administrador" || modoAtivo === "admin" ? "indexAdm.html"
                : ehCliente ? "cliente.html" : "index.html";
        window.location.replace(destino);
        return;
    }

    const formulario = document.querySelector("[data-form-veiculo-entregador]");
    const seletorVeiculo = formulario.elements.namedItem("tipoVeiculo");
    const camposMoto = document.querySelector("[data-campos-moto]");
    const avisoBicicleta = document.querySelector("[data-aviso-veiculo]");
    const erro = document.querySelector("[data-erro-veiculo]");
    const camposVeiculo = ["tipoVeiculo", "anoVeiculo", "modeloVeiculo", "placaVeiculo", "numeroCnhEntregador"];
    const dadosVeiculoAnterior = perfilJaCadastrado || sessao.perfilEntregador || {};
    camposVeiculo.forEach(nome => {
        const valor = dadosVeiculoAnterior[nome];
        const campo = formulario.elements.namedItem(nome);
        if (campo && valor) campo.value = valor;
    });

    function ajustarCampos() {
        const bicicleta = seletorVeiculo.value === "bicicleta";
        camposMoto.hidden = bicicleta;
        avisoBicicleta.hidden = !bicicleta;
        camposMoto.querySelectorAll("input").forEach(campo => {
            campo.disabled = bicicleta;
            campo.required = !bicicleta;
        });
    }
    seletorVeiculo.addEventListener("change", ajustarCampos);
    ajustarCampos();

    formulario.addEventListener("submit", evento => {
        evento.preventDefault();
        erro.textContent = "";
        if (!formulario.reportValidity()) return;

        const dadosVeiculo = Object.fromEntries(new FormData(formulario).entries());
        dadosVeiculo.placaVeiculo = String(dadosVeiculo.placaVeiculo || "").toUpperCase();
        // O perfil de entregador recém-criado recebe só os dados do veículo;
        // foto e dados de perfil do cliente não devem ser herdados.
        sessao.perfilEntregador = { ...dadosVeiculo };
        sessao.perfis = [...new Set([...(sessao.perfis || []), "cliente", "entregador"])];
        sessao.modoAtivo = "entregador";
        window.GarfooContas?.salvarConta(sessao);
        localStorage.setItem("garfooUsuarioLogado", JSON.stringify(sessao));
        window.location.assign("entregadorComLogin.html");
    });
})();
