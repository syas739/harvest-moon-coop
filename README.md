# Harvest Moon: Back to Nature — cooperativo online (PT-BR)

Jogue *Harvest Moon: Back to Nature* (PlayStation) no PC com um amigo, cada um no seu computador e na mesma fazenda, pela rede do Radmin VPN.

Este projeto junta duas partes:

- **`engine/`**: o motor do jogo. É um fork do [HMBTN-ReFarmed](https://github.com/d4rksp4rt4n/HMBTN-ReFarmed), que é a recompilação estática do jogo para Windows/Linux. Este fork é baseado no commit `b41d39d` do ReFarmed, de 14/11/2026, com as mudanças do cooperativo descritas abaixo.
- **`launcher/`**: o inicializador em Electron. Tem a lista de servidores no estilo dos jogos antigos de LAN, a criação de servidor e a escolha entre modo offline e online.

> **Nenhum arquivo do jogo está neste repositório.** O motor é gerado a partir da **sua própria cópia** do jogo (SLUS-01115, versão americana, ou a imagem com a tradução PT-BR). Imagem do disco, BIOS, memory cards, executáveis do jogo e o código recompilado (`engine/generated/`) ficam fora daqui e estão no `.gitignore`.

## O que este fork muda no cooperativo

Comparado ao ReFarmed, este fork tem:

- **Fazendeiros independentes:** cada jogador vai aonde quiser (cidade, lojas, montanha), e os dois se reencontram quando voltam ao mesmo lugar.
- **Correção dos personagens que sumiam:** quando os jogadores estavam em lugares diferentes, a mesclagem do mundo copiava a tabela de personagens da área de uma máquina para a outra. Moradores, vendedores e animais sumiam para quem estava longe. Agora cada máquina mantém os seus personagens (`runtime/machine.c`, `world_local`).
- **Travamento da mochila em fazenda cheia:** a área de desenho 2D passou de 12000 para 24000 bytes, correção trazida do ReFarmed (commit `1cbd778`, `runtime/fixes.c`, `small_draw_room`). Antes, o jogo ficava parado para sempre em `break 400 at 800129E8`.
- **Asserções de animação** que travavam a segunda máquina agora seguem em frente, com um conjunto de animações seguro (`runtime/cpu.c`, `game_assert_recover`).
- **Resgate do convidado:** segurar `F8` (ou os dois analógicos) por 2 segundos leva o fazendeiro 2 para perto do anfitrião.
- **Devolução de itens:** um arquivo `devolver-itens.txt` na pasta de saves do anfitrião entrega itens uma vez (veja `scripts/devolver-itens.exemplo.txt`).
- **Gravação da sessão do anfitrião** (`--record`), para reproduzir bugs depois.
- **Mensagens do online em português.**
- **Lista de servidores no launcher:**
  - o anfitrião responde a uma busca UDP na porta 7846 com o nome do servidor, os jogadores (1/2 ou 2/2), há quanto tempo está aberto e a versão;
  - o convidado procura em todas as redes do PC (broadcast) e nos favoritos;
  - também dá para entrar por IP.

O protocolo de rede é lockstep (as duas máquinas rodam em passo, trocando só os botões) sobre TCP na porta 7845. Os dois PCs precisam do **mesmo build**: o código aparece no canto da lista de servidores.

## Como montar

### Motor (`engine/`)

Funciona igual ao ReFarmed. Veja `engine/README.md` e `engine/docs/TECHNICAL.md`. Em resumo:

1. Ponha a sua imagem do jogo onde o `engine/build.py` espera (`engine/disc/README.md`).
2. Rode `python engine/build.py`, com `--lang pt` para a tradução. Ele extrai os arquivos, roda `tools/recomp.py` (gera `engine/generated/`) e compila com `tools/compile.py`.

O `scripts/COMPILAR-E-GERAR-1.3.3.bat` recompila no Windows e gera um zip de atualização (`ATUALIZAR.bat` + motor + manifest) para os dois PCs. Ele usa a pasta `%HM_BASE%`, que por padrão é `%USERPROFILE%\Documents\harvest-moon`.

### Launcher (`launcher/`)

Electron 33. O `package.json` tem a configuração do electron-builder. As pastas `vendor/refarmed` (motor + `manifest.json`), `vendor/duckstation` (modo offline) e `assets` (imagem do jogo e BIOS) **não vêm no repositório**: cada um coloca os seus.

Para trocar só a interface de um pacote já montado, empacote a pasta do launcher em `resources/app.asar` com `scripts/asarpack.py`:

```
python scripts/asarpack.py launcher "Harvest Moon/resources/app.asar"
```

`scripts/INSTALAR.bat` copia o pacote para `%LOCALAPPDATA%\Programs\Harvest Moon` e cria os atalhos **Harvest Moon**, **JOGAR ONLINE** (`--online`) e **CONFIGURACOES** (`--menu`).

## Como jogar online

1. Os dois ligam o **Radmin VPN** na mesma rede.
2. **Anfitrião:** abre **JOGAR ONLINE**, vai em **Criar servidor**, escolhe um nome e cria o servidor. Na primeira vez, permita o aplicativo no firewall do Windows (redes privadas e públicas). Se não fizer isso, o servidor não aparece na lista.
3. **Convidado:** abre **JOGAR ONLINE**. O servidor aparece na aba **Internet (Radmin VPN)**. É só dar dois cliques nele, ou usar **Entrar por IP…**.
4. O progresso fica no save do anfitrião: **durmam escrevendo no diário** para salvar.

## Problemas conhecidos

- **Conexão que cai:** se a conexão cair, cada um continua sozinho. Ainda não dá para o convidado voltar à mesma partida sem reabrir os dois jogos. Antes de encerrar, o convidado deve guardar as ferramentas no baú.
- **Campos:** mudanças no campo (arar, plantar) podem só aparecer para o outro jogador depois que ele recarrega a área. Essa limitação vem do ReFarmed.
- **Sistema:** o modo com fazendeiros separados só funciona no Windows (usa fibers).

## Créditos e licenças

- Motor: [HMBTN-ReFarmed](https://github.com/d4rksp4rt4n/HMBTN-ReFarmed), de DarkSpartan e colaboradores, licença MIT (`engine/LICENSE`). Ele é fork do [HarvestMoonBTN-Recomp](https://github.com/GabrielBigardi/HarvestMoonBTN-Recomp), de Gabriel Bigardi.
- As mudanças deste fork no motor seguem a mesma licença MIT.
- Launcher: Electron (MIT). O modo offline usa o DuckStation, que não vem incluído (licença em `launcher/LICENCAS.txt`).
- *Harvest Moon: Back to Nature* © Victor Interactive Software / Marvelous / Natsume. Este projeto não tem relação com eles e não distribui nenhum arquivo do jogo.
