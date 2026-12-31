# Vários Caras Tools

Overlay para Path of Exile 2 no Windows: preço pelo atalho, inspeção de itens, mercado, busca, valor do stash por imagem, trocas, Atlas e leitura de tela. Em inglês, com opção em português.

- `npm install` e `npm start` para rodar
- `npm test` para os testes
- `npm run dist` para gerar o instalador (Windows, ou Linux com Wine)
- Para atualizar os dados depois de um patch: clone Exiled-Exchange-2 e price-of-exile e rode `node tools/build-data.mjs <pasta-ee2> <pasta-price-of-exile>`

Onde fica cada coisa: `src/core` tem a lógica (sem Electron, testável), `src/main` as janelas, atalhos e captura, `src/ui` as telas.

## O que tem na 1.0

- **Profit Finder**: só craft de itens. Mostra o que craftar, de qual base começar, custo médio contando as falhas, por quanto vende, quantos já estão à venda e o lucro. Você copia os códigos do Path of Building de streamers no poe.ninja e um botão acha os itens que eles têm em comum; sem builds, ele verifica itens comuns. As chances são estimativas. O app não consulta o poe.ninja: os dados de builds de lá são fechados para outros programas.
- **Craft**: emulador com os métodos do Craft of Exile: moedas, qualidade e encaixes, essências, ligas, emoções, catalisadores, runas, Fluxes, ossos (oculta primeiro, revela no Poço das Almas), reforja (marca primeiro, revela depois) e templo; também para pedras-guia, tabuletas e relíquias; gasto por item; chance por uso; simulador com etapas e rotas; inventário. Os pesos dos modificadores não são públicos: todo tier vale o mesmo, e cada peso pode ser mudado na tabela.
- **Busca**: a lista de atributos e os filtros são os do site de trade, baixados dele uma vez por dia. Nos resultados, clicar numa linha do item ordena o que está carregado por ela (e um botão busca o maior de todos no site, gastando uma busca), Ctrl+clique põe a linha na busca, e “Compare” monta até 5 itens lado a lado com o que o personagem selecionado em Characters veste, e calcula o que muda nele (dano, vida, resistências).
- **Leitura de tela**: marque a área de cada painel uma vez, em um print da tela inteira ou no jogo ao vivo. O atalho sempre lê o mesmo ponto.
- **Currency rates**: preços do câmbio do jogo e um conversor: digite uma quantidade de uma currency e veja quanto vale em outra, nos dois sentidos (por exemplo, quantos chaos valem 1 divine).
- **Base Finder** (sub-aba do Profit Finder), com Boots, Helmets e Armor, cada uma separada em Str, Dex, Int, Str/Dex, Str/Int e Dex/Int. Acha as bases mágicas mais baratas: botas com 35% de velocidade e nível de item 82; elmos e peitorais com a defesa principal do tipo em tier 1 ou 2 (fixa ou em %) e nível de item 82; todas com resistência tier 1 ou 2. Mostra os prefixos, sufixos e bases mais procurados, o que está subindo e quanto custa, em média, craftar uma peça que vende. Dá para escolher o tipo de anúncio (compra imediata, pessoalmente ou qualquer).
- **Stash value**: abra um print ou use o atalho. Acerte a grade uma vez e clique em “Lock position”: o app passa a ler sempre aquele ponto, uma posição para cada tipo de aba (inventário, stash, quad, especial). Se as linhas não baterem com as casas, escolha a resolução do jogo antes de capturar.
- **Avisos de item novo**: em Market search, monte a busca e clique em “Notify me”. O app repete a busca (de 30 segundos a 15 minutos, à sua escolha) e avisa quando aparece um anúncio que ainda não tinha visto. Só roda para as buscas que você ligou, gasta uma busca por consulta e deixa algumas livres para você.
- **Characters**: importe um personagem do poe.ninja (copie o “Import Code for Path of Building” e clique em “Import copied code”; para vir com o nome, copie também o endereço da página, antes ou depois, e clique de novo) e veja equipamento, gemas, árvore de passivas com zoom e números. De cada item dá para ir direto para uma busca parecida. A estrela favorita o personagem e o deixa no topo da lista. Em Equipment, aponte para um item e aperte Ctrl+D para a mesma consulta de preço do jogo; “Estimate all” faz isso com todas as peças, na busca rápida ou na ampla (uma busca por item em cada), e soma as runas. Em “Main skill”, escolha a habilidade principal da build: o nome, os números de ataque e a comparação de itens da busca passam a usar ela (dá para trocar também na barra da comparação). Para atualizar um personagem, copie o código novo e clique em “update” nele: o nome e a favorita continuam. Em “All characters”, o botão “Compare” põe dois personagens lado a lado: números, equipamento, habilidades e as duas árvores em uma só.
- **Personagem principal e comparação** (Ctrl+Alt+G): em Characters, “Set as main character” marca o seu personagem (com um só importado, é ele). No jogo, passe o mouse num equipamento, no baú, no inventário ou num anúncio do mercado, e aperte o atalho: o popup mostra o item ao lado do que o personagem veste e o que mudaria nos números dele. Também vale para o anúncio sob o mouse na Market search. Não gasta buscas do trade.
- **Ritual value**: aperte o atalho com a janela do Ritual aberta; o app lê e abre uma aba com o valor de cada item, de onde veio o preço e o total. Os únicos são consultados na hora (uma busca por item diferente). Itens adiados e com encaixes também são lidos, e o que não for reconhecido aparece como tal, para você digitar o nome. Nada aparece por cima do jogo. O valor é sempre o da versão comum do item, nunca o da runeforged (a arte é igual; o Stash value faz o mesmo). O preço dos únicos pode vir dos anúncios mais baratos ou dos últimos 10 vendidos (anúncios que o app viu e que saíram do site, porque o site não publica vendas).
- **Preço pelo atalho**: Ctrl+D no item já busca e mostra o valor, sem outro clique. Gasta uma busca por item; dá para desligar em Settings.
- **Base de craft**: botão na consulta de itens mágicos e raros com prefixo ou sufixo livre (não corrompidos). Busca a mesma base e nível, os modificadores que valem manter e pelo menos as mesmas vagas.
- **Vagas abertas**: na consulta de itens mágicos e raros, os prefixos e sufixos livres aparecem como filtros, desligados até você marcar.
- **Mais barato**: modo que acha o menor preço do mesmo item sem olhar atributos; dá para deixar fixo no Ctrl+D.
- **Regex** (Ctrl+Alt+F): monta o texto da busca do jogo (Ctrl+F no baú e nos vendedores) para pedras-guia, tabuletas, relíquias e equipamentos, em inglês ou português, até 250 caracteres. Nas tabuletas, escolher o tipo mostra só os modificadores que ele pode ter. **Usar no jogo** abre a busca e cola o texto; também dá para copiar e salvar. A lista (`src/data/regex.json`) vem do RePoE: depois de um patch, `python3 tools/build-regex.py <clone de repoe-fork/poe2>`.
- **Loot Filter**: monta o filtro de itens do jogo sobre a base do NeverSink (`src/data/filter`, gerada por `node tools/update-filter.js`): 7 níveis, 10 estilos, aparência e lista de itens de cada regra, visão geral, temas (regras com a mesma aparência mudam juntas), “My build” (esconde tipos de equipamento), regras próprias, simulador, vários filtros e importação de `.filter`. “Save to game” grava em `Documentos/My Games/Path of Exile 2`; no jogo, escolha em Opções, Jogo, Filtro de itens. Sem ligação com o site FilterBlade.
- **Temple Builder**: o Temple Solver, de HonorCodes (em inglês), dentro do app e sem internet. Informe o tabuleiro, as cartas e os medalhões, ou aperte Ctrl+Alt+T com o Temple Console aberto (também dá para colar um print), e ele mostra o que colocar em cada turno. Para atualizar: `node tools/update-temple.mjs <clone>`.
- **Expedition Guide**: para onde cada rumor leva, o que o mapa tem e a nota dele, mais dicas. Vem da Expedition Cheatsheet, de Jestra1220, e fica em `src/ui/guide.js`; não se atualiza sozinho. Tem ainda um guia curto da mecânica e a aba Vestígios: o que cada combinação de runas dá e quanto vale, pela média das 3 últimas horas do câmbio. As combinações ficam em `src/data/runeshapes.json` (`tools/build-runeshapes.py`) e também são a lista com que o Value Scanner reconhece as recompensas da Expedition.
- **Tela inicial**: o app abre nela, para escolher a aba. Atalhos, avisos, log do jogo e preços do Path of Exile 2 só começam depois que a aba dele é aberta, e ficam ligados até sair do app.
- **Compartilhar tela** (aba principal, no topo, ao lado de Path of Exile 2): escolha uma vez o seu código, que não muda, depois a janela, e aprove quem assiste (até 8 pessoas, até 1080p a 60 FPS, com o som só da janela compartilhada, se você quiser, e um chat com sons de mensagem nova, de entrada e de saída, que dá para silenciar). Dá para assistir a até 4 pessoas ao mesmo tempo, cada uma em sua janela, também enquanto compartilha, e salvar os códigos com uma etiqueta para conectar com um clique. A lista mostra em tempo real quem está transmitindo; nos ajustes do app (a engrenagem no topo) dá para não aparecer. Sem conta: só pede a senha do grupo, uma vez. O servidor de conexão fica em `server/` (Cloudflare Workers); o vídeo vai direto entre os computadores. Lá também, um medidor mostra o uso do TURN no mês.
- **Pessoas online**: o topo mostra quantas pessoas estão com o app aberto. Para isso o app mantém uma conexão com o servidor, sem enviar nome, código ou dados do jogo. Dá para desligar nos ajustes do app (a engrenagem no topo).
- **Opções lembradas**: filtros ligados e desligados por tipo de item, tipo de anúncio e a última busca da aba Market search.
- **Limite do trade**: o topo mostra quantas buscas ainda cabem no limite do site e avisa quando ele pede espera.
- **Tooltips**: passe o mouse sobre qualquer item. Alt trava a caixa e Alt de novo solta. Com Shift apertado, passe o mouse nas palavras sublinhadas para ler o que significam.
- **Ctrl+Shift+W** abre na wiki o item sob o mouse.

## Atualizações

O app instalado procura versões novas ao abrir e a cada 4 horas, e pergunta se você quer atualizar. Só baixa e instala depois que você aceita. A pergunta mostra o que mudou, e a lista completa fica nos ajustes do app (a engrenagem no topo). Ao lançar uma versão, escreva as mudanças no topo de `src/data/changelog.json` (inglês e português): o mesmo texto vai para a release no GitHub.

Para lançar: aumente `version` no `package.json` (o número mostrado é um a menos na frente: `2.0.0` aparece como 1.0, porque o atualizador só aceita números que crescem) e envie para a branch `main`. O GitHub Actions testa, monta o instalador e publica a versão. Os instaladores precisam estar num repositório público (`build.publish` no `package.json`).

## De onde vêm os preços

- Moedas: Currency Exchange do jogo, resumos por hora publicados pela GGG em `web.poecdn.com/api/currency-exchange/poe2`.
- Demais itens: anúncios do `pathofexile.com/trade2`, respeitando os limites que o site informa em cada resposta.
- Estimativa instantânea: modelo local que aprende com os anúncios das suas próprias buscas. São preços pedidos, não vendas confirmadas.

## Regras

O app não lê a memória do jogo nem altera os arquivos dele; só grava o filtro de itens quando você clica em “Save to game”. Cada atalho ou botão envia no máximo uma ação ao jogo. Ainda assim, a GGG não garante que ferramentas externas sejam permitidas.

## Aba Building

O cálculo roda num processo à parte (`src/engine/host.lua`, com os pedidos em `src/engine/api.lua`), usando o código do Path of Building 2 em `src/engine/pob`. Para atualizar depois de um patch: atualize o clone do PathOfBuilding-PoE2 e rode `python3 tools/build-engine.py <PathOfBuilding-PoE2>` e `python3 tools/build-info.py` dentro de `app/`. No Linux, para desenvolver, instale o `luajit`.
