(function configurarAtalhoContaCliente() {
    const atualizarSaudacaoCliente = () => {
        try {
            const usuario = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null");
            const tipoPrincipal = String(usuario?.tipo || usuario?.tipoUsuario || "").trim().toLocaleLowerCase("pt-BR");
            const modoAtivo = String(usuario?.modoAtivo || tipoPrincipal).trim().toLocaleLowerCase("pt-BR");
            const perfis = [tipoPrincipal, ...(Array.isArray(usuario?.perfis) ? usuario.perfis : [])]
                .map(tipo => String(tipo || "").trim().toLocaleLowerCase("pt-BR"));
            const clienteAtivo = modoAtivo === "cliente" && perfis.some(tipo => ["cliente", "customer"].includes(tipo));
            const nome = clienteAtivo
                ? String(usuario?.dados?.nomeUsuario || usuario?.dados?.nomeCompleto || usuario?.nomeUsuario || "").trim()
                : "";
            const saudacao = nome ? `Olá, ${nome.split(/\s+/)[0]}!` : "Olá!";
            document.querySelectorAll("[data-saudacao-usuario]").forEach(elemento => {
                elemento.textContent = saudacao;
            });
        } catch (erro) {
            console.error("Não foi possível carregar o nome do usuário:", erro);
        }
    };
    atualizarSaudacaoCliente();
    window.addEventListener("storage", evento => {
        if (evento.key === "garfooUsuarioLogado") atualizarSaudacaoCliente();
    });
    window.addEventListener("garfooUsuarioLogadoPorAbaAtualizado", atualizarSaudacaoCliente);

    try {
        const usuario = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "{}");
        const tipoPrincipal = String(usuario?.tipo || usuario?.tipoUsuario || "").trim().toLocaleLowerCase("pt-BR");
        const modoAtivo = String(usuario?.modoAtivo || tipoPrincipal).trim().toLocaleLowerCase("pt-BR");
        const perfis = [tipoPrincipal, ...(Array.isArray(usuario?.perfis) ? usuario.perfis : [])]
            .map(tipo => String(tipo || "").trim().toLocaleLowerCase("pt-BR"));
        const foto = modoAtivo === "cliente" && perfis.some(tipo => ["cliente", "customer"].includes(tipo))
            ? usuario.dados?.fotoPerfil || usuario.fotoPerfil
            : "";
        if (foto) document.querySelectorAll(".cliente-avatar").forEach(avatar => {
            avatar.style.backgroundImage = `url("${foto.replace(/["\\\\]/g, "\\\\$&")}")`;
            avatar.style.backgroundSize = "cover";
        });
    } catch (erro) {
        console.error("Não foi possível carregar a foto de perfil:", erro);
    }
    const abrirConta = elemento => {
        elemento.setAttribute("role", "link");
        elemento.setAttribute("tabindex", "0");
        elemento.setAttribute("aria-label", "Abrir minha conta");
        elemento.style.cursor = "pointer";
        elemento.addEventListener("click", () => { window.location.href = "minhaContaCliente.html"; });
        elemento.addEventListener("keydown", evento => {
            if (evento.key === "Enter" || evento.key === " ") {
                evento.preventDefault();
                window.location.href = "minhaContaCliente.html";
            }
        });
    };

    document.querySelectorAll(".cliente-avatar, [data-saudacao-usuario]").forEach(elemento => {
        if (elemento.matches("[data-saudacao-usuario]")) elemento.style.fontWeight = "700";
        abrirConta(elemento);
    });
})();
