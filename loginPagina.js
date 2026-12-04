(() => {
  const formulario = document.querySelector(".cartao form.form");
  if (!formulario) return;

  let mensagem = formulario.querySelector("[data-mensagem-login]");
  if (!mensagem) {
    mensagem = document.createElement("p");
    mensagem.className = "login-mensagem";
    mensagem.dataset.mensagemLogin = "";
    mensagem.setAttribute("role", "status");
    mensagem.setAttribute("aria-live", "polite");
    formulario.append(mensagem);
  }

  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    mensagem.textContent = "";

    const identificador = document.getElementById("usuario")?.value.trim() || "";
    const senha = document.getElementById("senha")?.value || "";
    const contas = window.GarfooContas;
    if (!contas) {
      mensagem.textContent = "Não foi possível carregar o login. Atualize a página e tente novamente.";
      return;
    }

    let conta = contas.localizarConta(identificador, senha);
    if (!conta) conta = await contas.localizarAdministrador(identificador, senha);
    if (!conta) conta = await contas.localizarUsuarioJSON(identificador, senha);

    const modoAtivo = contas.modoAtivoDaConta(conta) || contas.tipoDaConta(conta);
    let destino = contas.destinoDaConta(conta);
    const restaurante = conta?.perfilProprietario?.codRestaurante || conta?.dados?.codRestaurante;
    if (destino === "proprietario.html" && restaurante) {
      destino += `?restaurante=${encodeURIComponent(restaurante)}`;
    }

    if (!conta || !destino) {
      mensagem.textContent = "E-mail/CPF ou senha não conferem.";
      return;
    }

    conta.modoAtivo = modoAtivo;
    conta.autenticadoEm = new Date().toISOString();
    try {
      sessionStorage.removeItem("garfooClienteNovoSemLogin");
      sessionStorage.removeItem("garfooAdministradorPerfilCliente");
    } catch {}
    localStorage.setItem("garfooUsuarioLogado", JSON.stringify(conta));
    window.location.assign(destino);
  });
})();
