(() => {
    if (sessionStorage.getItem("garfooClienteNovoSemLogin") !== "1") return;

    const saudacao = document.querySelector("[data-saudacao-usuario]");
    if (saudacao) saudacao.textContent = "Nome";

    const usuario = document.querySelector(".cliente-usuario");
    if (!usuario) return;

    let alternador = usuario.querySelector("[data-perfil-alternador]");
    if (!alternador) {
        alternador = document.createElement("div");
        alternador.className = "perfil-alternador";
        alternador.dataset.perfilAlternador = "";
        alternador.innerHTML = '<button class="perfil-botao" type="button" data-abrir-perfis aria-expanded="false" aria-label="Trocar modo" title="Trocar modo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10l-3-3M17 17H7l3 3M17 7l3 3-3 3M7 17l-3-3 3-3"/></svg></button><nav class="perfil-menu" data-menu-perfis hidden aria-label="Modos disponíveis"></nav>';
        usuario.append(alternador);
    }

    const botao = alternador.querySelector("[data-abrir-perfis]");
    const menu = alternador.querySelector("[data-menu-perfis]");
    if (!botao || !menu) return;

    menu.innerHTML = '<a href="' + (window.location.pathname.split("/").pop() || "cliente.html") + '" aria-current="page">Modo Cliente</a><a href="indexAdm.html" data-retornar-administrador>Modo Administrador</a>';
    alternador.hidden = false;
    botao.setAttribute("aria-label", "Trocar modo");
    botao.title = "Trocar modo";

    botao.addEventListener("click", evento => {
        evento.stopPropagation();
        menu.hidden = !menu.hidden;
        botao.setAttribute("aria-expanded", String(!menu.hidden));
    });

    document.addEventListener("click", evento => {
        if (!alternador.contains(evento.target)) {
            menu.hidden = true;
            botao.setAttribute("aria-expanded", "false");
        }
    });

    menu.querySelector("[data-retornar-administrador]")?.addEventListener("click", () => {
        sessionStorage.removeItem("garfooClienteNovoSemLogin");
        sessionStorage.removeItem("garfooRetornoAdmin");
        sessionStorage.removeItem("garfooAdministradorPerfilCliente");
        sessionStorage.removeItem("garfooUsuarioLogado");
    });
})();
