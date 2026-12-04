(() => {
    let sessao;
    try { sessao = JSON.parse(localStorage.getItem("garfooUsuarioLogado") || "null"); }
    catch { sessao = null; }
    if (!sessao) {
        window.location.replace("index.html");
        return;
    }

    const formulario = document.querySelector("[data-form-restaurante-proprietario]");
    const erro = document.querySelector("[data-erro-restaurante]");
    const campoCnpj = formulario.elements.namedItem("cnpj");
    const campoTelefone = formulario.elements.namedItem("telefoneRes");
    const campoHorario = formulario.elements.namedItem("horarioRes");
    const campoCep = formulario.elements.namedItem("cep");
    const statusCep = document.querySelector("[data-status-cep-restaurante]");
    let ultimoCepConsultado = "";
    let consultaCepAtual;
    const somenteDigitos = valor => valor.replace(/\D/g, "");
    const formatarCnpj = valor => {
        const d = somenteDigitos(valor).slice(0, 14);
        if (d.length <= 2) return d;
        if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
        if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
        if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`;
        return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
    };
    const formatarTelefone = valor => {
        const d = somenteDigitos(valor).slice(0, 11);
        if (d.length <= 2) return d ? `(${d}` : "";
        const numero = d.slice(2);
        if (d.length <= 10) return numero.length <= 4 ? `(${d.slice(0, 2)}) ${numero}` : `(${d.slice(0, 2)}) ${numero.slice(0, 4)}-${numero.slice(4)}`;
        return numero.length <= 5 ? `(${d.slice(0, 2)}) ${numero}` : `(${d.slice(0, 2)}) ${numero.slice(0, 5)}-${numero.slice(5)}`;
    };
    campoCnpj.addEventListener("input", () => campoCnpj.value = formatarCnpj(campoCnpj.value));
    campoTelefone.addEventListener("input", () => campoTelefone.value = formatarTelefone(campoTelefone.value));
    campoCep.addEventListener("input", async () => {
        const digitos = somenteDigitos(campoCep.value).slice(0, 8);
        campoCep.value = digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos;
        if (digitos.length !== 8) {
            ultimoCepConsultado = "";
            consultaCepAtual?.abort();
            statusCep.textContent = "";
            return;
        }
        if (digitos === ultimoCepConsultado) return;
        ultimoCepConsultado = digitos;
        consultaCepAtual?.abort();
        consultaCepAtual = new AbortController();
        statusCep.textContent = "Consultando CEP…";
        try {
            const resposta = await fetch(`https://viacep.com.br/ws/${digitos}/json/`, { signal: consultaCepAtual.signal });
            if (!resposta.ok) throw new Error("Não foi possível consultar este CEP.");
            const endereco = await resposta.json();
            if (endereco.erro) throw new Error("CEP não encontrado.");
            formulario.elements.namedItem("rua").value = endereco.logradouro || "";
            formulario.elements.namedItem("bairro").value = endereco.bairro || "";
            formulario.elements.namedItem("cidade").value = endereco.localidade || "";
            formulario.elements.namedItem("uf").value = endereco.uf || "";
            statusCep.textContent = "Endereço preenchido pelo CEP.";
        } catch (erroCep) {
            if (erroCep.name === "AbortError") return;
            statusCep.textContent = erroCep.message || "Não foi possível consultar o CEP.";
        }
    });
    campoHorario.addEventListener("input", () => {
        const digitos = somenteDigitos(campoHorario.value).slice(0, 8);
        let valor = digitos.slice(0, 2);
        if (digitos.length > 2) valor += `:${digitos.slice(2, 4)}`;
        if (digitos.length > 4) valor += `-${digitos.slice(4, 6)}`;
        if (digitos.length > 6) valor += `:${digitos.slice(6, 8)}`;
        campoHorario.value = valor;
    });

    formulario.addEventListener("submit", evento => {
        evento.preventDefault();
        erro.textContent = "";
        if (!formulario.reportValidity()) return;
        if (somenteDigitos(campoCnpj.value).length !== 14) {
            erro.textContent = "Informe um CNPJ com 14 dígitos.";
            campoCnpj.focus();
            return;
        }
        if (somenteDigitos(campoCep.value).length !== 8) {
            erro.textContent = "Informe um CEP com 8 dígitos.";
            campoCep.focus();
            return;
        }

        const dadosRestaurante = Object.fromEntries(new FormData(formulario).entries());
        const agora = Date.now();
        const idDaConta = Number(sessao.id || sessao.dados?.idUsuario || 0);
        const codProprie = Number.isSafeInteger(idDaConta) && idDaConta > 0 ? idDaConta : agora + Math.floor(Math.random() * 1000);
        const codRestaurante = `novo-${codProprie}-${agora}`;
        dadosRestaurante.enderecoRes = [
            dadosRestaurante.rua,
            dadosRestaurante.numero,
            dadosRestaurante.bairro,
            dadosRestaurante.cidade,
            dadosRestaurante.uf,
            dadosRestaurante.cep ? `CEP ${dadosRestaurante.cep}` : ""
        ].filter(Boolean).join(", ");
        const perfilProprietario = {
            ...dadosRestaurante,
            cnpjProprie: dadosRestaurante.cnpj,
            codProprie,
            codRestaurante,
            statusRes: "Ativo",
            avaliacaoRes: 0,
            linkLogoRes: "",
            linkBannerRes: ""
        };
        sessao.perfilProprietario = perfilProprietario;
        sessao.perfis = [...new Set([...(sessao.perfis || []), "proprietario"])];
        sessao.modoAtivo = "proprietario";
        window.GarfooContas?.salvarConta(sessao);
        localStorage.setItem("garfooUsuarioLogado", JSON.stringify(sessao));
        window.location.assign("proprietario.html");
    });
})();
