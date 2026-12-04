(function configurarConfirmacaoAutomaticaRestaurante() {
    const chavePedidos = "garfooPedidosCliente";
    const esperaConfirmacao = 10_000;

    function confirmarPedidosAguardando() {
        let pedidos = [];
        try {
            const salvos = JSON.parse(localStorage.getItem(chavePedidos) || "[]");
            pedidos = Array.isArray(salvos) ? salvos : [];
        } catch (erro) {
            console.error("Não foi possível carregar os pedidos para confirmar:", erro);
            return;
        }

        const agora = Date.now();
        let alterou = false;
        pedidos.forEach(pedido => {
            if (pedido.statusEntrega !== "Aguardando confirmação do restaurante") return;
            if (["Cancelado", "Pedido cancelado", "Entregue", "Pedido entregue"].includes(pedido.status)) return;

            const criadoEm = Date.parse(pedido.dataHora || pedido.dataHoraPedido || "");
            if (!Number.isFinite(criadoEm) || agora - criadoEm < esperaConfirmacao) return;

            pedido.statusEntrega = "Em preparo";
            pedido.statusAtualizadoEm = new Date(agora).toISOString();
            pedido.confirmacaoRestaurante = true;
            pedido.confirmadoRestauranteEm = pedido.statusAtualizadoEm;
            alterou = true;
        });

        if (!alterou) return;
        localStorage.setItem(chavePedidos, JSON.stringify(pedidos));
        window.dispatchEvent(new CustomEvent("garfooPedidosClienteAtualizado"));
    }

    confirmarPedidosAguardando();
    window.setInterval(confirmarPedidosAguardando, 1000);
    window.addEventListener("storage", evento => {
        if (evento.key === chavePedidos) confirmarPedidosAguardando();
    });
})();
