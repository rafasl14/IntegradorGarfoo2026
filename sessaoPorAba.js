(function isolarSessaoDaAba() {
    const chaveSessao = "garfooUsuarioLogado";
    const prefixoPerfil = "garfooSessaoModo:";
    const prototipo = Storage.prototype;
    const getItemOriginal = prototipo.getItem;
    const setItemOriginal = prototipo.setItem;
    const removeItemOriginal = prototipo.removeItem;

    const normalizar = valor => String(valor || "").trim().toLocaleLowerCase("pt-BR");
    function modoAtivoDaConta(conta) {
        return normalizar(conta?.modoAtivo || conta?.tipo || conta?.tipoUsuario);
    }
    function contaTemModo(conta, modo) {
        const principal = normalizar(conta?.tipo || conta?.tipoUsuario);
        const perfis = [principal, ...(Array.isArray(conta?.perfis) ? conta.perfis : [])].map(normalizar);
        return modoAtivoDaConta(conta) === modo && perfis.includes(modo);
    }
    function guardarModoAtivo(conta) {
        const modo = modoAtivoDaConta(conta);
        if (["cliente", "entregador", "proprietario"].includes(modo) && contaTemModo(conta, modo)) {
            const serializado = JSON.stringify(conta);
            setItemOriginal.call(window.sessionStorage, `${prefixoPerfil}${modo}`, serializado);
            setItemOriginal.call(window.localStorage, `${prefixoPerfil}${modo}`, serializado);
        }
    }
    function sessaoAtualDaAba() {
        const local = getItemOriginal.call(window.sessionStorage, chaveSessao);
        const compartilhada = local === null ? getItemOriginal.call(window.localStorage, chaveSessao) : local;
        try { return compartilhada ? JSON.parse(compartilhada) : null; }
        catch { return null; }
    }
    function modoNecessarioDaPagina() {
        const pagina = window.location.pathname.split("/").pop().toLocaleLowerCase("pt-BR");
        const paginasCliente = new Set([
            "cliente.html", "restaurantescliente.html", "pratosprincipais.html", "bebidascliente.html",
            "comboscliente.html", "sobremesascliente.html", "carrinhocliente.html", "meuspedidoscliente.html",
            "minhacontacliente.html"
        ]);
        if (pagina.startsWith("proprietario")) return "proprietario";
        if (pagina.startsWith("entregador") && pagina !== "entregadorsemlogin.html") return "entregador";
        if (paginasCliente.has(pagina)
            || (["sobrenossemlogin.html", "restaurantesemlogin.html"].includes(pagina)
                && new URLSearchParams(window.location.search).get("menu") === "cliente")) return "cliente";
        return "";
    }
    function encontrarContaSalva(modo) {
        const idRestaurante = new URLSearchParams(window.location.search).get("restaurante");
        try {
            const contas = JSON.parse(getItemOriginal.call(window.localStorage, "garfooContasCadastradas") || "[]");
            const candidatas = (Array.isArray(contas) ? contas : []).filter(conta => {
                const principal = normalizar(conta?.tipo || conta?.tipoUsuario);
                const perfis = [principal, ...(Array.isArray(conta?.perfis) ? conta.perfis : [])].map(normalizar);
                if (!perfis.includes(modo)) return false;
                if (modo !== "proprietario" || !idRestaurante) return true;
                const restauranteId = conta?.perfilProprietario?.codRestaurante || conta?.dados?.codRestaurante;
                return !restauranteId || String(restauranteId) === String(idRestaurante);
            });
            if (candidatas.length === 1) return candidatas[0];
            if (idRestaurante) {
                const vinculada = candidatas.find(conta => String(conta?.perfilProprietario?.codRestaurante || conta?.dados?.codRestaurante || "") === String(idRestaurante));
                if (vinculada) return vinculada;
            }
        } catch {}
        return null;
    }
    function restaurarModoNecessarioDaAba() {
        const modoNecessario = modoNecessarioDaPagina();
        if (!modoNecessario) return;
        if (modoNecessario === "cliente"
            && getItemOriginal.call(window.sessionStorage, "garfooClienteNovoSemLogin") === "1") {
            setItemOriginal.call(window.sessionStorage, chaveSessao, "");
            window.dispatchEvent(new Event("garfooUsuarioLogadoPorAbaAtualizado"));
            return;
        }
        const atual = sessaoAtualDaAba();
        const modoPrincipal = normalizar(atual?.tipo || atual?.tipoUsuario);
        if (modoPrincipal === modoNecessario && atual) {
            atual.modoAtivo = modoNecessario;
            const serializado = JSON.stringify(atual);
            setItemOriginal.call(window.sessionStorage, chaveSessao, serializado);
            setItemOriginal.call(window.localStorage, chaveSessao, serializado);
            guardarModoAtivo(atual);
            window.dispatchEvent(new Event("garfooUsuarioLogadoPorAbaAtualizado"));
            return;
        }
        if (contaTemModo(atual, modoNecessario)) {
            guardarModoAtivo(atual);
            return;
        }
        const cachePerfil = getItemOriginal.call(window.localStorage, `${prefixoPerfil}${modoNecessario}`)
            || getItemOriginal.call(window.sessionStorage, `${prefixoPerfil}${modoNecessario}`);
        try {
            let contaModo = cachePerfil ? JSON.parse(cachePerfil) : encontrarContaSalva(modoNecessario);
            if (!contaModo || !contaTemModo(contaModo, modoNecessario)) {
                setItemOriginal.call(window.sessionStorage, chaveSessao, "");
                return;
            }
            contaModo.modoAtivo = modoNecessario;
            const serializado = JSON.stringify(contaModo);
            setItemOriginal.call(window.sessionStorage, chaveSessao, serializado);
            setItemOriginal.call(window.localStorage, chaveSessao, serializado);
            guardarModoAtivo(contaModo);
            window.dispatchEvent(new Event("garfooUsuarioLogadoPorAbaAtualizado"));
        } catch {}
    }

    // Lembra a conta ativa de cada modo nesta aba. Ao voltar para uma aba
    // de cliente, recupera a sessão dela se outra conta proprietária a substituiu.
    const sessaoInicial = sessaoAtualDaAba();
    guardarModoAtivo(sessaoInicial);

    prototipo.getItem = function(chave) {
        if (this === window.localStorage && String(chave) === chaveSessao) {
            const sessaoDaAba = getItemOriginal.call(window.sessionStorage, chaveSessao);
            if (sessaoDaAba !== null) return sessaoDaAba;

            const sessaoCompartilhada = getItemOriginal.call(window.localStorage, chaveSessao);
            if (sessaoCompartilhada !== null) {
                setItemOriginal.call(window.sessionStorage, chaveSessao, sessaoCompartilhada);
            }
            try { guardarModoAtivo(sessaoCompartilhada ? JSON.parse(sessaoCompartilhada) : null); } catch {}
            return sessaoCompartilhada;
        }
        return getItemOriginal.call(this, chave);
    };

    prototipo.setItem = function(chave, valor) {
        if (this === window.localStorage && String(chave) === chaveSessao) {
            const sessao = String(valor);
            const sessaoAnterior = getItemOriginal.call(window.sessionStorage, chaveSessao);
            try { guardarModoAtivo(sessaoAnterior ? JSON.parse(sessaoAnterior) : null); } catch {}
            setItemOriginal.call(window.sessionStorage, chaveSessao, sessao);
            const resultado = setItemOriginal.call(window.localStorage, chaveSessao, sessao);
            try { guardarModoAtivo(JSON.parse(sessao)); } catch {}
            return resultado;
        }
        return setItemOriginal.call(this, chave, valor);
    };

    prototipo.removeItem = function(chave) {
        if (this === window.localStorage && String(chave) === chaveSessao) {
            const atual = sessaoAtualDaAba();
            const modoAtual = modoAtivoDaConta(atual);
            removeItemOriginal.call(window.sessionStorage, chaveSessao);
            if (["cliente", "entregador", "proprietario"].includes(modoAtual)) {
                removeItemOriginal.call(window.sessionStorage, `${prefixoPerfil}${modoAtual}`);
                removeItemOriginal.call(window.localStorage, `${prefixoPerfil}${modoAtual}`);
            }
            return removeItemOriginal.call(window.localStorage, chaveSessao);
        }
        return removeItemOriginal.call(this, chave);
    };

    restaurarModoNecessarioDaAba();
    window.addEventListener("pageshow", restaurarModoNecessarioDaAba);
    window.addEventListener("popstate", restaurarModoNecessarioDaAba);
    window.addEventListener("storage", evento => {
        if (evento.key === chaveSessao) restaurarModoNecessarioDaAba();
    });
})();
