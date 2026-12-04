(() => {
    let sessao = null;
    try { sessao = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null"); }
    catch { sessao = null; }

    const tipoPrincipal = window.GarfooContas?.tipoDaConta(sessao)
        || String(sessao?.tipo || sessao?.tipoUsuario || "").trim().toLocaleLowerCase("pt-BR");
    const perfis = new Set(window.GarfooContas?.perfisDaConta(sessao) || [tipoPrincipal, ...(sessao?.perfis || [])]);
    const perfilEntregador = window.GarfooContas?.perfilDeEntregador(sessao)
        || sessao?.perfilEntregador || (tipoPrincipal === "entregador" ? sessao?.dados : null);
    const bicicleta = String(perfilEntregador?.tipoVeiculo || "").trim().toLocaleLowerCase("pt-BR") === "bicicleta";
    const temCadastroEntregadorCompleto = Boolean(perfilEntregador?.tipoVeiculo
        && perfilEntregador?.anoVeiculo && perfilEntregador?.modeloVeiculo
        && (bicicleta || (perfilEntregador?.placaVeiculo && perfilEntregador?.numeroCnhEntregador)));

    if (temCadastroEntregadorCompleto) {
        if (sessao.modoAtivo !== "entregador") {
            sessao.modoAtivo = "entregador";
            localStorage.setItem("garfooUsuarioLogado", JSON.stringify(sessao));
        }
        return;
    }

    document.documentElement.style.visibility = "hidden";
    const temPerfilCliente = perfis.has("cliente") || perfis.has("customer");
    if (temPerfilCliente) {
        sessao.modoAtivo = "cliente";
        localStorage.setItem("garfooUsuarioLogado", JSON.stringify(sessao));
        window.location.replace("cliente.html");
        return;
    }
    window.location.replace(tipoPrincipal === "proprietario" ? "proprietario.html" : "index.html");
})();
