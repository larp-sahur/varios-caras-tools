# Créditos e licenças de terceiros

Os dados de itens, modificadores e textos do cliente (`src/data`) e as amostras de teste vêm de:

- **Exiled Exchange 2**, https://github.com/Kvan7/Exiled-Exchange-2, MIT, derivado do **Awakened PoE Trade**.
- **Path of Building 2**, https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2, MIT, Copyright (c) 2016 David Gowor. Modificadores, essências e bases da aba Craft (`src/data/craft.json`), e textos de palavras-chave, únicos, gemas e runas (`src/data/info.json`).
- **Motor de cálculo da aba Building** (`src/engine/pob`): código do **Path of Building 2**, https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2, licença MIT, Copyright (c) 2016 David Gowor. A licença completa está em `src/engine/pob/LICENSE.md` e a versão usada em `src/engine/pob/VERSION`. Só o cálculo é deles, com a sintaxe convertida por `tools/build-engine.py`; as telas são deste app, que não é afiliado ao projeto.
- **Aba Temple** (`src/temple`): **Temple Solver**, de HonorCodes, https://github.com/HonorCodes/a-temple-solver, licença Mozilla Public License 2.0 (texto completo em `src/temple/LICENSE`, versão usada em `src/temple/VERSION`). O código continua sob a MPL 2.0 e está disponível neste repositório e no original. Só o `index.html` foi alterado e o `vct.css` foi acrescentado, por `tools/update-temple.mjs`. A licença não cobre a arte do jogo, que é da GGG. Este app não é afiliado ao projeto.
- **LuaJIT** (`src/engine/bin`), https://luajit.org, licença MIT, Copyright (C) 2005-2023 Mike Pall. Compilado sem alterações do commit c525bcb9; licença em `src/engine/bin/LUAJIT-COPYRIGHT.txt`.
- **Árvore de passivas** (`src/data/tree`): export oficial da Grinding Gear Games, https://github.com/grindinggear/poe2-skilltree-export. Dados e arte são da GGG. Este app não é afiliado nem endossado por ela.
- **RePoE**, https://github.com/repoe-fork/poe2, licença MIT: imagens de itens novos (`src/data/art`), descrições e atributos de itens que faltavam (`src/data/info.json`) os modificadores da aba Regex (`src/data/regex.json`) e ligas, emoções, corrupções, waystones, tabuletas e relíquias da aba Craft (`src/data/craft-plus.json`), extraídos do jogo. A arte é da GGG.
- **PoE2DB**, https://poe2db.tw: imagens de itens e habilidades muito novos, que ainda não estão nas outras fontes. O app abre a imagem de lá só quando precisa mostrá-la; as imagens não são copiadas. A arte é da GGG. As combinações de runas da Expedition (`src/data/runeshapes.json`: runas, recompensa, quantidade e nível da área) são fatos do jogo consultados lá; nenhum texto do site é usado, e as descrições das runas vêm do RePoE.
- **Filtro do NeverSink** (`src/data/filter`), https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2, licença MIT, Copyright (c) 2026 NeverSink (texto em `src/data/filter/LICENSE`): regras, níveis, estilos e sons da aba Loot Filter. O aviso da licença vai junto em cada filtro salvo.
- **Price of Exile**, https://github.com/ArtemNA/price-of-exile, MIT. O método de preço do câmbio (mediana ponderada por hora) segue a ideia deste projeto.

## Texto da licença MIT desses projetos

### Exiled Exchange 2
MIT License

Copyright (c) 2020 Alexander Drozdov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

### Price of Exile
MIT License

Copyright (c) 2026 ArtemNA

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Parts of this software come from Awakened PoE Trade, MIT License,
Copyright (c) 2020 Alexander Drozdov. See THIRD_PARTY_LICENSES.md.

Outras bibliotecas: Electron (MIT), Tesseract.js e modelos do Tesseract (Apache 2.0). As licenças completas acompanham cada pacote.

Projeto pessoal, sem vínculo com a Grinding Gear Games, com o PoE Overlay ou com os projetos acima.


## Fonte

**Fontin** e **Fontin SmallCaps**, de Jos Buivenga (exljbris), https://www.exljbris.com. Embutidas em `src/ui/fonts.css` conforme a licença de fontes gratuitas do autor, que permite embutir em programas e páginas com este crédito. A fonte não pode ser vendida nem distribuída em separado: para usá-la em outro projeto, baixe do site do autor.

**Cinzel**, The Cinzel Project Authors, SIL Open Font License 1.1 (texto completo em `src/data/cinzel-OFL.txt`).
