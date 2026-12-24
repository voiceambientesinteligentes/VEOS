# Instalação do painel no Home Assistant

Faça backup do HA. Extraia www/voice-casa/v2 sob /config/www/voice-casa/v2 no host do imóvel. Na administração de painéis, habilite modo avançado no perfil, abra Recursos e cadastre /local/voice-casa/v2/voice-casa.js como módulo JavaScript. Reinicie o HA se a pasta www foi criada pela primeira vez.

Crie um painel exclusivo para este imóvel. No editor de configuração bruta desse painel, cole o conteúdo de dashboard.yaml e salve. O arquivo contém JSON válido como YAML. O HA fornece login, estados e serviços ao cartão. Abra com a conta de morador e teste cada comando. Para voltar, restaure a configuração anterior desse painel. O pacote contém somente a apresentação e o mapeamento de entidades. Pareie equipamentos conforme o protocolo da modalidade antes de validar.

Para Alexa nativa sem entidades no HA, o controle do morador é o aplicativo Alexa. A geração do kit HA exige entidades locais. Para satélite de voz já compatível e preparado, configure o pipeline Assist do HA, associe o satélite e exponha somente os dispositivos autorizados. A opção de IA é configurada no pipeline do imóvel. Teste uma frase por ambiente e registre dependências de internet.

No Windows com a pasta config do host já montada, o instalador incluído também pode copiar os recursos. Execute o PowerShell na pasta extraída: ./instalar-recursos.ps1 -ConfigHA CAMINHO_DA_PASTA_CONFIG. Ele verifica a pasta, ignora arquivos idênticos e interrompe se encontrar uma versão divergente. Depois registre o recurso e o painel pela interface do HA conforme acima.
