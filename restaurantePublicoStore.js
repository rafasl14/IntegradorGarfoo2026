(() => {
    function ler(chave, padrao) {
        try {
            const valor = JSON.parse(localStorage.getItem(chave) || "null");
            return valor ?? padrao;
        } catch {
            return padrao;
        }
    }

    function menuPublico(menu) {
        return (Array.isArray(menu) ? menu : []).filter(item => item.disponivel !== false).map((item, indice) => ({
            codItemCardapio: item.id ?? item.codItemCardapio ?? indice + 1,
            precoItemCardapio: Number(item.preco ?? item.precoItemCardapio ?? 0),
            disponivel: item.disponivel !== false,
            produto: {
                codProduto: item.id ?? item.codProduto ?? indice + 1,
                nomeProd: item.nome ?? item.nomeProd ?? "Prato",
                descricaoProd: item.descricao ?? item.descricaoProd ?? "",
                linkFotoProd: item.imagem ?? item.linkFotoProd ?? "",
                categoria: {
                    nomeCategoria: typeof item.categoria === "object"
                        ? item.categoria.nomeCategoria || "Outros"
                        : item.categoria || item.produto?.categoria?.nomeCategoria || "Outros"
                }
            }
        }));
    }

    function aplicar(restaurantesBase) {
        const restaurantes = Array.isArray(restaurantesBase) ? restaurantesBase.map(item => ({ ...item })) : [];
        const indice = ler("garfoo-owner-restaurantes", {});
        const excluidosPorProprietario = indice.deletedByOwner || {};
        const foiExcluido = (id, ownerId) => (excluidosPorProprietario[String(ownerId)] || []).map(String).includes(String(id));
        const porId = new Map(restaurantes.map((item, posicao) => [String(item.codRestaurante), posicao]));

        (indice.restaurants || []).forEach(resumo => {
            const id = String(resumo.id ?? "");
            if (!id || foiExcluido(id, resumo.ownerId)) return;
            const salvo = ler(`garfoo-public-${id}`, null) || ler(`garfoo-owner-${id}`, null);
            if (!salvo?.restaurant) return;
            const restaurante = {
                ...salvo.restaurant,
                codRestaurante: salvo.restaurant.codRestaurante ?? resumo.id,
                nomeRes: salvo.restaurant.nomeRes || resumo.nomeRes,
                linkLogoRes: salvo.restaurant.linkLogoRes || resumo.linkLogoRes,
                cardapio: menuPublico(salvo.menu)
            };
            const posicao = porId.get(id);
            if (posicao === undefined) {
                porId.set(id, restaurantes.length);
                restaurantes.push(restaurante);
            } else {
                restaurantes[posicao] = { ...restaurantes[posicao], ...restaurante };
            }
        });

        return restaurantes.filter(item => !foiExcluido(item.codRestaurante, item.codProprie));
    }

    window.GarfooRestaurantePublico = { aplicar };
})();
