# Protocolos de instalação residencial VOICE

Proposta v0.1 para revisão pelo Claude no VOS. Objetivo da primeira visita: demonstrar controle individual e coletivo de dez luzes e controle por voz em português. O técnico registra o resultado real de cada teste na ordem de serviço (OS).

## Antes de sair para a visita

Peça foto da etiqueta do Echo e das luzes, quantidade por modelo, planta ou lista dos ambientes, nomes que o cliente usa e informação sobre pareamentos existentes. Confirme quais luzes usam Zigbee. Separe host Home Assistant, coordenador identificado, extensão USB, cabo de rede e fonte. Prepare a interface Assist em um celular como reserva. Teste o kit com uma luz do mesmo modelo e as mesmas frases da apresentação. Se a instalação já atende moradores, combine a janela de intervenção e faça backup antes de migrar dispositivos.

## Ficha editável por imóvel

| Campo | Preenchimento pelo técnico |
|---|---|
| OS, responsável, data e versão do protocolo | |
| Ambientes, escopo e equipamentos já em uso | |
| Host HA, endereço reservado, rede do técnico e rede dos dispositivos | |
| Coordenador, chipset, versão, identificador USB persistente ou endereço e porta TCP do adaptador | |
| Integração proprietária da porta serial | Zigbee2MQTT ou ZHA, uma por coordenador |
| Canal Zigbee, redes Wi-Fi próximas e posição física da antena | |
| Broker MQTT, porta efetiva, TLS e referência da credencial | Apenas para Zigbee2MQTT |
| Modelo exato do satélite, versão e transporte de voz | |
| Backup, responsável pela guarda e procedimento de recuperação | |

Mapa inicial de conectividade. Anote a porta efetiva ao lado de cada serviço usado. Na LAN, o navegador chega ao HA normalmente em TCP 8123. Zigbee2MQTT e a integração MQTT do HA chegam ao broker normalmente em TCP 1883 ou 8883 com TLS. Para um satélite ESPHome, HA chega ao dispositivo normalmente em TCP 6053. Em Wyoming, registre host, função e porta anunciada por cada serviço. USB usa caminho de dispositivo. Zigbee usa canal de rádio. Restrinja os acessos aos pares necessários na LAN.

## ZB-01 · Instalar o coordenador e cadastrar as luzes

1. Para a demonstração, prefira coordenador dedicado e Zigbee2MQTT se o kit já estiver validado com ele. Em residência com ZHA funcionando, preserve a integração existente. Confira modelo e compatibilidade antes de selecionar o adaptador. O material histórico em C:\mqtt inclui firmware TI e o log de setembro registra Ember. Identifique a unidade física.
2. Posicione a antena longe do host e de interferências, confirme acesso à porta e verifique que o coordenador inicia. Em Zigbee2MQTT, confirme conexão ao broker e descoberta dos dispositivos no HA. Use credenciais próprias da instalação.
3. Fixe etiquetas L01 a L10. Comece por uma luz. Abra o pareamento por tempo limitado, siga o procedimento do fabricante, aguarde a identificação, feche o pareamento e acione a luz observando qual ponto respondeu. Só restaure uma luz já vinculada após autorizar sua migração.
4. Repita por ponto. Na OS use uma linha por luz com etiqueta, ambiente, modelo, endereço IEEE, entidade HA, nome falado, resultado de ligar/desligar e observação. Exemplo de nome: “Luz da bancada”. Use nomes distintos e forme o grupo “Luzes da apresentação” só com as entidades conferidas.
5. Se uma luz falhar, teste junto ao coordenador e verifique alimentação, modo de pareamento e alcance na posição final. Se todas falharem, verifique primeiro coordenador, integração e broker. Preserve a rede existente durante o diagnóstico.

## VOZ-01 · Echo e Assist

O echo-dot-assist é candidato para um piloto em bancada com satélite previamente preparado. Confira o código de modelo e firmware na matriz do projeto. O autor relata testes em poucas unidades, possibilidade de inutilizar o aparelho e suporte parcial no Echo 4 L4S3RE. Reserve o rádio integrado desse modelo para avaliação posterior. Para uma unidade trazida no dia, use Assist pelo celular se a compatibilidade ou a preparação estiver pendente. [Matriz e limitações do projeto](https://github.com/Gamer92000/echo-dot-assist)

No HA, configure Assist em português com reconhecimento de fala, agente de conversação e síntese de voz. Associe o satélite à mesma configuração e exponha apenas as entidades previstas. Use o agente doméstico local no piloto. Claude ou OpenAI podem ser avaliados depois como agentes no HA, com credencial por instalação, consentimento para envio ao provedor e teste de custo e latência. O fluxo local dispensa cadastrar cada instalação com o telefone da VOICE na Amazon. Recursos comerciais e rotinas Alexa precisam de levantamento individual.

## DEMO-01 · Aceite no showroom

| Teste | Evidência para concluir |
|---|---|
| Acionar L01 a L10 individualmente no painel | Dez pontos físicos corretos ligam e desligam |
| Dizer “Ligue a luz da bancada” | Apenas o ponto nomeado responde |
| Dizer “Apague as luzes da apresentação” | Todos os dez pontos apagam e os demais ambientes conservam o estado |
| Desconectar a internet mantendo a LAN, em janela combinada | Registrar resultado da voz local e do painel. Restabelecer internet |
| Reiniciar o host e repetir um comando | Entidades, nomes e grupo continuam disponíveis |

Registre se a voz foi testada pelo Echo ou pelo celular. Se o Echo falhar, demonstre a iluminação com o painel e Assist pelo celular e mantenha o teste do Echo pendente. Salve backup final e registre a localização na OS.

## TV-01 e AR-01 · Extensões por modelo

| Equipamento | Preparação e teste |
|---|---|
| Televisão | Identifique marca e modelo. Priorize integração local compatível. Autorize o pareamento na tela. Teste ligar a partir de standby, desligar, volume e entrada. Registre quais ações e estados o aparelho confirma. |
| Ar-condicionado | Identifique unidade e controle. Use integração compatível ou emissor IR com visada. Teste ligar, modo frio, temperatura combinada e desligar. Verifique fisicamente a resposta. Em IR sem retorno, identifique o estado mostrado no painel como estimado. |
| Outro dispositivo | Registre modelo, transporte, ação desejada e critério observável. Se faltar procedimento, abra solicitação pelo fluxo abaixo. |

## Revisão e solicitações pelo VOS

Ao revisar, localizar primeiro o cadastro editável de protocolos e o fluxo existente de solicitação por e-mail a Cláudio. Conferir o destinatário na configuração do VOS. Os identificadores acima são sugestões de catálogo. Cada OS deve guardar a versão aplicada e suas particularidades. Uma alteração local pode virar proposta de nova versão após teste.

Quando faltar cobertura, vincular à OS uma solicitação por modelo e função. Reutilizar solicitação aberta equivalente. Modelo de assunto: “[Protocolo VOS] OS <referência> · <modelo> · <função>”. Corpo: ambiente, resultado esperado, protocolo e versão tentados, resultado observado, evidência sem credenciais e teste que comprovará a solução. Registrar envio ou falha e permitir nova tentativa. Cláudio devolve a proposta editável. O técnico valida no equipamento, registra o resultado e vincula a versão aprovada à OS. Se o fluxo ainda não estiver implementado, apontar a lacuna para decisão do Claude antes de criar outro canal.

## KIT-01 · Do cadastro do cliente à entrega local

1. **Cadastro no VOS.** Proposta para o Claude avaliar: ao abrir o projeto de automação de um cliente, oferecer “Preparar instalação” e criar uma ficha por imóvel vinculada à OS. Sugerir os protocolos conforme os equipamentos. Guardar responsável, ambientes, identificação do kit, versões e situação: planejada, em bancada, pronta para visita, instalada, aceita. Se o cliente tiver dois imóveis, cada um recebe ficha, host e backup próprios.
2. **Bancada.** Preparar um host que ficará no imóvel com Home Assistant e uma configuração-base limpa. Atribuir credenciais e rede Zigbee exclusivas à instalação. Conectar o coordenador definitivo. Se as luzes estiverem disponíveis, pareá-las com ele, etiquetar cada unidade, montar grupos e testar voz. Registrar o que depende de equipamento do cliente. Não replicar backup de outra residência, chaves Zigbee, tokens ou dispositivos pareados.
3. **Voz.** Registrar modelo do Echo e marcar o caminho escolhido: satélite echo-dot-assist previamente preparado e validado, ou Assist pelo celular. Associar o satélite ao HA deste kit e testar em português. O projeto echo-dot-assist roda no Echo compatível. A seleção do agente de conversa fica no HA. Registrar se reconhecimento, conversa e síntese funcionam localmente ou dependem de internet.
4. **Visita.** Levar o mesmo host, coordenador e dispositivos etiquetados. Conectar o host à rede do imóvel, localizar seu endereço e registrar a reserva DHCP. Configurar o Wi-Fi definitivo do satélite, validar comunicação com o host e conferir cada ponto na posição final. Para luzes fornecidas no imóvel, executar ZB-01 no local. Dispositivos antes pareados ao kit seguem com o mesmo coordenador e rede. Testar novamente alcance, grupo e voz.
5. **Entrega e manutenção.** Criar acesso do cliente ao HA local, abrir o painel pelo celular na rede do imóvel e executar DEMO-01. Salvar backup exclusivo e referência de guarda na OS. Registrar versões aplicadas, pendências e aceite. Uma revisão do protocolo no VOS orienta futuras visitas. Para aplicá-la a uma casa já entregue, abrir intervenção vinculada ao imóvel, fazer backup, aplicar, testar e registrar a nova versão. Acesso remoto, se contratado, exige configuração e autorização próprias.

## Entrega ao Cláudio · Decisão por imóvel e pasta do cliente

Na pasta do cliente no VOS, vincular esta ficha ao projeto e ao imóvel. Revisar primeiro o que o sistema já oferece. Os campos e ações abaixo são proposta para decisão de implementação. Manter o catálogo de protocolos editável e registrar na ficha a versão que o técnico efetivamente aplicou.

| Modalidade na ficha | Quando selecionar | Entrega ao cliente |
|---|---|---|
| Alexa nativa | Cliente quer manter a experiência Alexa e o conjunto de luzes/hub tem integração compatível | Conta Amazon do titular, dispositivos descobertos, grupos e rotinas testados |
| Home Assistant local | Cliente quer automação sob controle local ou integrar equipamentos de fabricantes diferentes | Host e coordenador dedicados ao imóvel, painel e comandos locais testados |
| Voz no projeto local | Acessório opcional da modalidade local | Assist no celular ou Echo compatível já preparado com echo-dot-assist. Registrar a opção realmente demonstrada |

### AMZ-01 · Alexa nativa

1. Levantar modelo exato do Echo, protocolo das luzes e existência de hub. Se o Echo tiver coordenador Zigbee compatível com as luzes, planejar pareamento direto. Se as luzes dependerem de uma ponte, confirmar qual ponte, aplicativo e integração Alexa o fabricante oferece. Se a luz já estiver numa rede, identificar o coordenador atual antes de planejar mudanças.
2. Usar a conta Amazon do cliente. Se precisar criar conta, orientar o titular a fazê-lo com e-mail e meios de recuperação próprios. O titular informa qualquer código no fluxo oficial. No VOS registrar apenas titular responsável e situação da vinculação. Evitar o telefone compartilhado da VOICE. O cliente mantém senhas, códigos e acesso de recuperação.
3. Antes da visita, preparar na ficha os nomes das dez luzes, cômodos, grupos, frases e rotinas desejadas. Com o titular presente ou participando, habilitar a integração do fabricante no aplicativo Alexa e autorizar a conta correspondente, quando aplicável. [Fluxo oficial de vinculação de contas](https://developer.amazon.com/en-US/docs/alexa/account-linking/how-users-experience-account-linking.html)
4. Com o equipamento disponível, configurar o Echo e a ponte, parear cada luz com o coordenador escolhido e executar a descoberta na Alexa. Confirmar cada ponto físico antes de montar grupos e rotinas. Se o kit chegar já pareado da bancada, conectar à rede definitiva e repetir os testes. Registrar testes dependentes de internet como tais.
5. Aplicar os testes individuais e coletivos de DEMO-01, adaptando o teste de reinício ao Echo ou ponte. Registrar quem administra a conta e pedir ao cliente que execute uma rotina pelo próprio aplicativo.

### Pendrive e passagem de serviço

Na modalidade local, preferir entregar o host definitivo já configurado na bancada. O pendrive é opcional para transportar material de instalação ou uma cópia de recuperação específica do imóvel. Para restaurar em outro host, conferir compatibilidade, disponibilidade da chave de recuperação quando aplicável e vínculo com o coordenador, depois validar em bancada. Proteger cópias que contenham credenciais, guardar a chave separadamente e registrar na ficha a data e o responsável pela cópia. Na modalidade Alexa nativa, o técnico segue o roteiro no aplicativo do titular. O VOS guarda o roteiro e o resultado da instalação.

**Critério para a revisão do Cláudio:** abrindo uma única pasta de imóvel, o técnico deve conseguir identificar modalidade, coordenador escolhido, lista de materiais, tarefas da bancada, passos que exigem o cliente, testes pendentes, backup e solicitação de protocolo em aberto. Na demonstração com aparelhos fornecidos pela VOICE, escolher a modalidade depois de conferir etiquetas e disponibilidade da conta. Tratar os protocolos deste arquivo como propostas até o primeiro aceite em equipamento real.
