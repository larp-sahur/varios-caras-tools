# Vários Caras Tools

Overlay para Path of Exile 2 no Windows: preço pelo atalho, inspeção de itens, mercado, busca, valor do stash por imagem, trocas, Atlas e leitura de tela. Em inglês, com opção em português.

- `npm install` e `npm start` para rodar
- `npm test` para os testes
- `npm run dist` para gerar o instalador (Windows, ou Linux com Wine)
- Para atualizar os dados depois de um patch: clone Exiled-Exchange-2 e price-of-exile e rode `node tools/build-data.mjs <pasta-ee2> <pasta-price-of-exile>`

Onde fica cada coisa: `src/core` tem a lógica (sem Electron, testável), `src/main` as janelas, atalhos e captura, `src/ui` as telas.

## O que tem na 1.0

- **Profit Finder**: procura quedas no câmbio, diferença entre moedas, bases e itens prontos abaixo do preço, e a margem de craft. Divide o capital respeitando reserva e teto por operação. O ranking separa as oportunidades em prioridade A, B e C, com investimento, venda ideal, venda rápida, lucro e ROI. O craft usa valor esperado com as falhas contadas como perda (chances em `src/data/odds.json`, geradas por `node tools/build-odds.js`). Também aponta itens subvalorizados e nichos, guarda suas operações e copia um relatório. A visão por categoria mostra 3 bases diferentes de cada tipo e o anúncio exato para comprar. Só roda quando você aperta um botão, e a varredura do site para ao sair da aba.
- **Craft**: emulador de moedas, essências, ossos e reforja; chance por uso; simulador com etapas e rotas; inventário. Os pesos dos modificadores não são públicos: todo tier vale o mesmo, e cada peso pode ser mudado na tabela.
- **Busca**: a lista de atributos e os filtros são os do site de trade, baixados dele uma vez por dia.
- **Leitura de tela**: marque a área de cada painel uma vez, em um print da tela inteira ou no jogo ao vivo. O atalho sempre lê o mesmo ponto.
- **Ritual item por item**: cada item mostra o próprio valor; pilhas mostram também o preço por unidade. Os únicos são consultados no segundo toque do atalho (uma busca por único) ou já no primeiro, se a opção estiver ligada em Screen reading.
- **Mais barato**: modo que acha o menor preço do mesmo item sem olhar atributos; dá para deixar fixo no Ctrl+D.
- **Opções lembradas**: filtros ligados e desligados por tipo de item, tipo de anúncio e a última busca da aba Search.
- **Limite do trade**: o topo mostra quantas buscas ainda cabem no limite do site e avisa quando ele pede espera.
- **Tooltips**: passe o mouse sobre qualquer item. Alt trava a caixa e Alt de novo solta. Com Shift apertado, passe o mouse nas palavras sublinhadas para ler o que significam.
- **Ctrl+Shift+W** abre na wiki o item sob o mouse.

## Atualizações

O app instalado procura versões novas ao abrir e a cada 4 horas, e pergunta se você quer atualizar. Só baixa e instala depois que você aceita.

Para lançar: aumente `version` no `package.json` e envie para a branch `main`. O GitHub Actions testa, monta o instalador e publica a versão. Os instaladores precisam estar num repositório público (`build.publish` no `package.json`).

## De onde vêm os preços

- Moedas: Currency Exchange do jogo, resumos por hora publicados pela GGG em `web.poecdn.com/api/currency-exchange/poe2`.
- Demais itens: anúncios do `pathofexile.com/trade2`, respeitando os limites que o site informa em cada resposta.
- Estimativa instantânea: modelo local que aprende com os anúncios das suas próprias buscas. São preços pedidos, não vendas confirmadas.

## Regras

O app não lê a memória do jogo nem altera arquivos. Cada atalho ou botão envia no máximo uma ação ao jogo. Ainda assim, a GGG não garante que ferramentas externas sejam permitidas.
